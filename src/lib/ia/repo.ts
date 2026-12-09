import type { SupabaseClient } from '@supabase/supabase-js'
import type { AiTier } from '@/types'
import type { AiDeps } from './conexao'
import { makeAiClient, type AiClientOptions } from './openai'
import type { UsageRow } from './uso'
import { fetchAllPages } from '@/lib/payments/repo'
import { enviarEmail } from '@/lib/email/resend'
import type { AvisosDeps } from './avisos'
import { cotacaoDolar, type ConsumoModelo } from './franquia'
import { verificarAvisosFranquia } from './avisos'

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

export async function lerFranquiaCentavos(admin: SupabaseClient, clinicId: string): Promise<number> {
  const { data, error } = await admin
    .from('clinics')
    .select('plans(ai_allowance_cents)')
    .eq('id', clinicId)
    .maybeSingle()
  check(error)
  const plano = (data as unknown as { plans: { ai_allowance_cents: number | null } | null } | null)?.plans
  return Number(plano?.ai_allowance_cents ?? 0)
}

export async function lerConsumoPlataforma(admin: SupabaseClient, clinicId: string, desdeIso: string): Promise<ConsumoModelo[]> {
  const { data, error } = await admin.rpc('ia_consumo_plataforma', { p_clinic_id: clinicId, p_desde: desdeIso })
  check(error)
  return ((data ?? []) as { model: string; audio_seconds: number | string; input_tokens: number | string; output_tokens: number | string }[]).map(
    (l) => ({
      model: l.model,
      audio_seconds: Number(l.audio_seconds),
      input_tokens: Number(l.input_tokens),
      output_tokens: Number(l.output_tokens),
    }),
  )
}

/** `opts` muda timeout/novas tentativas do cliente (o caminho do WhatsApp usa `WA_AI_OPTIONS`). */
export function createAiDeps(admin: SupabaseClient, opts?: AiClientOptions): AiDeps {
  return {
    async getStored(clinicId) {
      const { data, error } = await admin
        .from('ai_connections')
        .select('api_key, api_key_last4, model_tier, voice_commands')
        .eq('clinic_id', clinicId)
        .maybeSingle()
      check(error)
      return data ? (data as { api_key: string | null; api_key_last4: string | null; model_tier: AiTier; voice_commands: boolean }) : null
    },
    async save(row) {
      const { error } = await admin.from('ai_connections').upsert(row, { onConflict: 'clinic_id' })
      check(error)
    },
    async remove(clinicId) {
      // Só zera a chave: a linha guarda também a preferência do comando de voz.
      const { error } = await admin.from('ai_connections').update({ api_key: null, api_key_last4: null }).eq('clinic_id', clinicId)
      check(error)
    },
    async setVoice(clinicId, ativo) {
      const { error } = await admin.from('ai_connections').upsert({ clinic_id: clinicId, voice_commands: ativo }, { onConflict: 'clinic_id' })
      check(error)
    },
    async listUsage(clinicId, fromIso) {
      return fetchAllPages<UsageRow>(async (from, to) => {
        const { data, error } = await admin
          .from('ai_usage')
          .select('kind, model, audio_seconds, input_tokens, output_tokens, ok, fonte')
          .eq('clinic_id', clinicId)
          .gte('created_at', fromIso)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true })
          .range(from, to)
        check(error)
        return (data ?? []) as UsageRow[]
      })
    },
    franquiaCentavos: clinicId => lerFranquiaCentavos(admin, clinicId),
    consumoPlataforma: (clinicId, desdeIso) => lerConsumoPlataforma(admin, clinicId, desdeIso),
    platformKey: process.env.OPENAI_API_KEY_PLATAFORMA || null,
    cotacao: cotacaoDolar(),
    makeClient: apiKey => makeAiClient(apiKey, undefined, opts),
  }
}

/** Registra o uso; falha só gera log, nunca derruba a rota. */
export async function recordUsage(
  admin: SupabaseClient,
  clinicId: string,
  userId: string | null,
  row: UsageRow,
): Promise<void> {
  try {
    const { error } = await admin
      .from('ai_usage')
      .insert({ clinic_id: clinicId, user_id: userId, ...row })
    if (error) {
      console.error('[ia/uso] falha ao registrar uso:', error.message)
      return
    }
    // verificarAvisosFranquia nunca lança; o try externo cobre a montagem das dependências.
    if (row.fonte === 'plataforma') await verificarAvisosFranquia(clinicId, createAvisosDeps(admin), new Date())
  } catch (e) {
    console.error('[ia/uso] falha ao registrar uso:', (e as Error).message)
  }
}

/** Dependências do aviso de marcos da franquia (e-mail ao Dono). */
export function createAvisosDeps(admin: SupabaseClient): AvisosDeps {
  return {
    cotacao: cotacaoDolar(),
    appUrl: (process.env.APP_URL ?? '').replace(/\/+$/, ''),
    emailAtivo: !!process.env.RESEND_API_KEY,
    franquiaCentavos: (clinicId) => lerFranquiaCentavos(admin, clinicId),
    consumo: (clinicId, desdeIso) => lerConsumoPlataforma(admin, clinicId, desdeIso),
    async reservarAviso(clinicId, mes, marco) {
      const { data, error } = await admin
        .from('ai_quota_notices')
        .upsert({ clinic_id: clinicId, month: mes, milestone: marco }, { onConflict: 'clinic_id,month,milestone', ignoreDuplicates: true })
        .select()
      check(error)
      return (data ?? []).length > 0
    },
    async liberarAviso(clinicId, mes, marco) {
      const { error } = await admin
        .from('ai_quota_notices')
        .delete()
        .eq('clinic_id', clinicId)
        .eq('month', mes)
        .eq('milestone', marco)
      check(error)
    },
    async destinatarios(clinicId) {
      const { data: clinica, error: e1 } = await admin.from('clinics').select('name').eq('id', clinicId).maybeSingle()
      check(e1)
      const { data, error } = await admin
        .from('clinic_users')
        // Duas FKs ligam clinic_users a clinic_roles: nomear a de role_id.
        .select('user_id, clinic_roles!clinic_users_role_id_fkey(is_owner)')
        .eq('clinic_id', clinicId)
        .eq('active', true)
      check(error)
      const donos = ((data ?? []) as unknown as { user_id: string; clinic_roles: { is_owner: boolean } | null }[]).filter(
        (u) => u.clinic_roles?.is_owner === true,
      )
      const emails: string[] = []
      for (const d of donos) {
        const r = await admin.auth.admin.getUserById(d.user_id)
        const email = r.data?.user?.email
        if (email) emails.push(email)
      }
      return { clinica: (clinica as { name: string } | null)?.name ?? '', emails }
    },
    enviar: (msg) => enviarEmail(msg),
  }
}
