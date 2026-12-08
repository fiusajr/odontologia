import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAll } from '@/lib/messaging/cycleData'
import type { ConsultaConcluida } from './regras'

/** dedupe_keys por .in() (vão na URL do PostgREST). */
const IN_CHUNK = 200

export type ConsultaParaAvaliar = ConsultaConcluida & { professional_name: string | null }

export type PedidoLido = { patient_id: string; created_at: string; answered_at: string | null; dedupe_key: string }

export type NovaAvaliacao = {
  clinic_id: string
  patient_id: string
  appointment_id: string
  appointment_date: string
  professional_id: string | null
  dedupe_key: string
  token: string
  expires_at: string
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

/** Endereço da página de avaliação: PUBLIC_APP_URL (ex.: túnel no teste local) ou APP_URL. */
export function avaliacaoUrl(token: string): string {
  const base = process.env.PUBLIC_APP_URL || process.env.APP_URL || ''
  return `${base.replace(/\/+$/, '')}/a/${token}`
}

/** Consultas 'completed' da clínica com start_time em [inicio, fim). */
export async function consultasConcluidas(
  admin: SupabaseClient,
  clinicId: string,
  inicio: Date,
  fim: Date,
): Promise<ConsultaParaAvaliar[]> {
  const rows = await fetchAll<ConsultaConcluida & { professionals: { name: string | null } | { name: string | null }[] | null }>(
    (a, b) =>
      admin
        .from('appointments')
        .select('id, patient_id, professional_id, start_time, professionals(name)')
        .eq('clinic_id', clinicId)
        .eq('status', 'completed')
        .gte('start_time', inicio.toISOString())
        .lt('start_time', fim.toISOString())
        .order('start_time')
        .order('id')
        .range(a, b),
  )
  return rows.map(({ professionals, ...c }) => {
    const p = Array.isArray(professionals) ? professionals[0] : professionals
    return { ...c, professional_name: p?.name ?? null }
  })
}

/** Pedidos de avaliação da clínica criados desde `desde`. */
export async function pedidosDesde(admin: SupabaseClient, clinicId: string, desde: Date): Promise<PedidoLido[]> {
  return fetchAll<PedidoLido>((a, b) =>
    admin
      .from('appointment_reviews')
      .select('patient_id, created_at, answered_at, dedupe_key')
      .eq('clinic_id', clinicId)
      .gte('created_at', desde.toISOString())
      .order('id')
      .range(a, b),
  )
}

/** dedupe_key -> status da mensagem (só das chaves que têm mensagem), em lotes de 200. */
export async function statusDasMensagens(
  admin: SupabaseClient,
  clinicId: string,
  keys: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const unicas = [...new Set(keys)]
  for (let i = 0; i < unicas.length; i += IN_CHUNK) {
    const { data, error } = await admin
      .from('messages')
      .select('dedupe_key, status')
      .eq('clinic_id', clinicId)
      .in('dedupe_key', unicas.slice(i, i + IN_CHUNK))
    check(error)
    for (const r of (data ?? []) as { dedupe_key: string; status: string }[]) map.set(r.dedupe_key, r.status)
  }
  return map
}

/**
 * Cria a avaliação. Devolve o id, ou null se a dedupe_key já existe na clínica (23505).
 * Outros erros são lançados.
 */
export async function inserirAvaliacao(admin: SupabaseClient, linha: NovaAvaliacao): Promise<string | null> {
  const { data, error } = await admin.from('appointment_reviews').insert(linha).select('id').single()
  if (error) {
    if ((error as { code?: string }).code === '23505') return null
    throw new Error(error.message)
  }
  return (data as { id: string }).id
}

/** Apaga uma avaliação recém-criada (quando a mensagem não entrou na fila). */
export async function apagarAvaliacao(admin: SupabaseClient, clinicId: string, id: string): Promise<void> {
  const { error } = await admin.from('appointment_reviews').delete().eq('id', id).eq('clinic_id', clinicId)
  check(error)
}
