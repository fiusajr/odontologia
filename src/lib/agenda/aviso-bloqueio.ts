// Aviso aos pacientes com consulta dentro de um bloqueio da agenda.
// Sem dependências de servidor: a Task 8 importa TEXTO_AVISO_BLOQUEIO e ResultadoAviso no cliente.
import type { AppointmentStatus } from '@/types'
import type { TemplateContext } from '@/lib/messaging/types'
import { buildContext, renderTemplate } from '@/lib/messaging/templates'
import { MAX_MANUAL_LENGTH } from '@/lib/messaging/manual'
import { isUuid } from '@/lib/ia/uuid'
import { consultasAfetadas, type Bloqueio } from './bloqueios'

export const TEXTO_AVISO_BLOQUEIO =
  'Olá, {paciente}! Sua consulta de {data} às {hora} com {profissional} precisará ser remarcada, pois não haverá atendimento nesse horário.\n' +
  'Escolha um novo horário pelo portal: {portal}'

export const TEXTO_SEM_PORTAL = 'Responda esta mensagem para combinarmos um novo horário.'

export const MAX_CONSULTAS_AVISO = 200

export type ResultadoAviso =
  | { id: string; ok: true }
  | { id: string; ok: false; motivo: 'nao_encontrada' | 'fora_do_bloqueio' | 'ja_avisado' | string }

export type ConsultaAviso = {
  id: string
  patient_id: string
  professional_id: string
  start_time: string
  end_time: string
  status: AppointmentStatus
  block_id: string | null
  block_notified_at: string | null
  patient: { name: string; birthdate: string | null }
  professional_name: string | null
}

export interface DepsAviso {
  consultas(clinicId: string, ids: string[]): Promise<ConsultaAviso[]>
  portalLigado(clinicId: string): Promise<boolean>
  linkPortal(clinicId: string, patientId: string): Promise<string>
  clinica(clinicId: string): Promise<{ name: string; timezone: string }>
  enviar(clinicId: string, patientId: string, body: string): Promise<{ status: number; body: unknown }>
  carimbar(clinicId: string, bloqueioId: string, consultaId: string, agora: Date): Promise<void>
}

/** Renderiza o modelo; sem link do portal, a linha do {portal} vira o convite para responder. */
export function textoAviso(modelo: string, ctx: TemplateContext): string {
  const texto = renderTemplate(modelo, ctx)
  return modelo.includes('{portal}') && !ctx.portal ? `${texto}\n${TEXTO_SEM_PORTAL}` : texto
}

export function validarCorpoAviso(
  json: unknown,
): { ok: true; consultaIds: string[]; modelo: string } | { ok: false; error: string } {
  const o = json && typeof json === 'object' ? (json as { consultaIds?: unknown; modelo?: unknown }) : {}
  const ids = o.consultaIds
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_CONSULTAS_AVISO || !ids.every(isUuid)) {
    return { ok: false, error: 'Consultas inválidas.' }
  }
  if (typeof o.modelo !== 'string' || !o.modelo.trim()) return { ok: false, error: 'Texto vazio' }
  if (o.modelo.length > MAX_MANUAL_LENGTH) return { ok: false, error: 'Texto muito longo' }
  return { ok: true, consultaIds: ids, modelo: o.modelo }
}

function erroDoEnvio(body: unknown): string {
  const e = body && typeof body === 'object' ? (body as { error?: unknown }).error : undefined
  return typeof e === 'string' && e ? e : 'Falha ao enviar pelo WhatsApp'
}

/** Envia o aviso, uma consulta por vez (o limite diário é contado a cada envio). */
export async function avisarAfetados(
  input: { clinicId: string; bloqueio: Bloqueio; consultaIds: string[]; modelo: string; agora: Date },
  deps: DepsAviso,
): Promise<ResultadoAviso[]> {
  const { clinicId, bloqueio, modelo, agora } = input
  const ids = [...new Set(input.consultaIds)]
  const porId = new Map((await deps.consultas(clinicId, ids)).map((c) => [c.id, c]))
  const usaPortal = modelo.includes('{portal}')
  let contexto: { portal: boolean; clinica: { name: string; timezone: string } } | null = null

  const out: ResultadoAviso[] = []
  for (const id of ids) {
    const c = porId.get(id)
    if (!c) {
      out.push({ id, ok: false, motivo: 'nao_encontrada' })
      continue
    }
    if (consultasAfetadas([c], bloqueio, agora).length === 0) {
      out.push({ id, ok: false, motivo: 'fora_do_bloqueio' })
      continue
    }
    if (c.block_id === bloqueio.id && c.block_notified_at) {
      out.push({ id, ok: false, motivo: 'ja_avisado' })
      continue
    }

    contexto ??= {
      portal: usaPortal && (await deps.portalLigado(clinicId)),
      clinica: await deps.clinica(clinicId),
    }
    const portal = contexto.portal && c.patient.birthdate ? await deps.linkPortal(clinicId, c.patient_id) : undefined
    const ctx = buildContext({
      patient: {
        id: c.patient_id, name: c.patient.name, birthdate: c.patient.birthdate,
        phone: null, whatsapp: null, whatsapp_opt_out: false,
      },
      clinicName: contexto.clinica.name,
      tz: contexto.clinica.timezone,
      appointment: {
        id: c.id, patient_id: c.patient_id, professional_name: c.professional_name,
        start_time: c.start_time, status: c.status,
      },
      portal,
    })

    const res = await deps.enviar(clinicId, c.patient_id, textoAviso(modelo, ctx))
    if (res.status !== 200) {
      out.push({ id, ok: false, motivo: erroDoEnvio(res.body) })
      continue
    }
    await deps.carimbar(clinicId, bloqueio.id, id, agora)
    out.push({ id, ok: true })
  }
  return out
}
