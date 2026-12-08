import type { SupabaseClient } from '@supabase/supabase-js'
import { garantirLinkPortal } from '@/lib/portal/links'
import { normalizePortalConfig } from '@/lib/portal/config'
import { normalizeMessagingConfig } from '@/lib/messaging/config'
import { sendManual } from '@/lib/messaging/manual'
import { createManualDeps } from '@/lib/messaging/manualDeps'
import type { GuiaCuidado } from './regras'
import type { CuidadosDeps, GuiasDeps } from './envio'

const COLUNAS_GUIA = 'id, titulo, palavras_chave, exclusoes, corpo, ativo'

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

/** Postgres unique_violation: (clinic_id, lower(titulo)) já existe. */
function duplicado(error: { code?: string } | null): boolean {
  return error?.code === '23505'
}

export function createCuidadosDeps(admin: SupabaseClient): CuidadosDeps {
  return {
    async tratamentosConcluidos(clinicId, ids) {
      const { data, error } = await admin
        .from('treatments')
        .select('id, patient_id, procedure')
        .eq('clinic_id', clinicId)
        .eq('status', 'completed')
        .in('id', ids)
      check(error)
      return (data ?? []) as { id: string; patient_id: string; procedure: string }[]
    },
    async guiasAtivos(clinicId) {
      const { data, error } = await admin
        .from('care_guides')
        .select(COLUNAS_GUIA)
        .eq('clinic_id', clinicId)
        .eq('ativo', true)
        .order('titulo')
      check(error)
      return (data ?? []) as GuiaCuidado[]
    },
    async guia(clinicId, id) {
      const { data, error } = await admin
        .from('care_guides')
        .select(COLUNAS_GUIA)
        .eq('clinic_id', clinicId)
        .eq('id', id)
        .maybeSingle()
      check(error)
      return (data as GuiaCuidado | null) ?? null
    },
    async jaEnviados(clinicId, guideId, treatmentIds) {
      const { data, error } = await admin
        .from('patient_care_guides')
        .select('treatment_ids')
        .eq('clinic_id', clinicId)
        .eq('guide_id', guideId)
        .overlaps('treatment_ids', treatmentIds)
      check(error)
      const cobertos = new Set<string>()
      for (const row of (data ?? []) as { treatment_ids: string[] }[]) {
        for (const id of row.treatment_ids) if (treatmentIds.includes(id)) cobertos.add(id)
      }
      return cobertos
    },
    async paciente(clinicId, id) {
      const { data, error } = await admin
        .from('patients')
        .select('id, name, birthdate')
        .eq('clinic_id', clinicId)
        .eq('id', id)
        .maybeSingle()
      check(error)
      return (data as { id: string; name: string; birthdate: string | null } | null) ?? null
    },
    async portalAtivo(clinicId) {
      const [cli, plano, modelo] = await Promise.all([
        admin.from('clinics').select('name, portal_config, messaging_config').eq('id', clinicId).single(),
        admin.rpc('modulo_no_plano', { p_clinic: clinicId, p_modulo: 'portal_paciente' }),
        admin.from('message_settings').select('enabled, template').eq('clinic_id', clinicId).eq('type', 'care').maybeSingle(),
      ])
      check(cli.error); check(plano.error); check(modelo.error)
      const c = cli.data as { name: string; portal_config: unknown; messaging_config: unknown }
      const config = normalizePortalConfig(c.portal_config)
      const m = modelo.data as { enabled: boolean; template: string | null } | null
      return {
        ligado: config.enabled && plano.data === true,
        automatico: config.cuidados_automatico,
        clinicaNome: c.name,
        tz: normalizeMessagingConfig(c.messaging_config).timezone,
        modeloCare: m ? { enabled: m.enabled, template: m.template ?? '' } : null,
      }
    },
    async gravarEnvio(row) {
      const { error } = await admin.from('patient_care_guides').insert(row)
      check(error)
    },
    async garantirLink(clinicId, patientId) {
      return (await garantirLinkPortal(admin, clinicId, patientId)).url
    },
    async mandarWhatsApp(clinicId, patientId, body) {
      const r = await sendManual({ clinicId, patient_id: patientId, body, kind: 'care' }, createManualDeps(admin))
      if (r.status === 200) return { ok: true }
      return { ok: false, error: 'error' in r.body ? r.body.error : 'Falha ao enviar pelo WhatsApp' }
    },
  }
}

/** Todos os guias da clínica, ativos e inativos, por título. */
export async function listarGuias(admin: SupabaseClient, clinicId: string): Promise<GuiaCuidado[]> {
  const { data, error } = await admin
    .from('care_guides')
    .select(COLUNAS_GUIA)
    .eq('clinic_id', clinicId)
    .order('titulo')
  check(error)
  return (data ?? []) as GuiaCuidado[]
}

/** Só id e título dos guias ativos da clínica, por título (lista do envio manual). */
export async function listarGuiasAtivos(admin: SupabaseClient, clinicId: string): Promise<{ id: string; titulo: string }[]> {
  const { data, error } = await admin
    .from('care_guides')
    .select('id, titulo')
    .eq('clinic_id', clinicId)
    .eq('ativo', true)
    .order('titulo')
  check(error)
  return (data ?? []) as { id: string; titulo: string }[]
}

export function createGuiasDeps(admin: SupabaseClient): GuiasDeps {
  return {
    async inserirGuia(clinicId, guia) {
      const { data, error } = await admin
        .from('care_guides')
        .insert({ ...guia, clinic_id: clinicId })
        .select(COLUNAS_GUIA)
        .single()
      if (duplicado(error)) return 'duplicado'
      check(error)
      return data as GuiaCuidado
    },
    async atualizarGuia(clinicId, id, guia) {
      const { data, error } = await admin
        .from('care_guides')
        .update({ ...guia, updated_at: new Date().toISOString() })
        .eq('clinic_id', clinicId)
        .eq('id', id)
        .select(COLUNAS_GUIA)
        .maybeSingle()
      if (duplicado(error)) return 'duplicado'
      check(error)
      return (data as GuiaCuidado | null) ?? null
    },
  }
}
