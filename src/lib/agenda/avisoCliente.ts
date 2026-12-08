// Lado do navegador do aviso de bloqueio: chamada da rota, resumo e regras de exibição.
import type { Appointment, Patient } from '@/types'
import { normalizePhone } from '@/lib/messaging/phone'
import { formatHora } from '@/lib/messaging/time'
import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import { MAX_CONSULTAS_AVISO, type ResultadoAviso } from './aviso-bloqueio'
import { waMe } from '@/lib/portal/whatsapp'
import { MOTIVOS_BLOQUEIO, type Bloqueio } from './bloqueios'

/** "6 avisados", "6 avisados, 1 falhou" ou "Nenhum aviso enviado". "ja_avisado" não conta como falha. */
export function resumoAviso(rs: ResultadoAviso[]): string {
  const avisados = rs.filter((r) => r.ok).length
  const falhas = rs.filter((r) => !r.ok && r.motivo !== 'ja_avisado').length
  const inicio = avisados === 0 ? 'Nenhum aviso enviado' : `${avisados} ${avisados === 1 ? 'avisado' : 'avisados'}`
  if (falhas === 0) return inicio
  return `${inicio}, ${falhas} ${falhas === 1 ? 'falhou' : 'falharam'}`
}

/** Ids que falharam de verdade (os já avisados ficam de fora do "Tentar de novo"). */
export function idsComFalha(rs: ResultadoAviso[]): string[] {
  return rs.filter((r) => !r.ok && r.motivo !== 'ja_avisado').map((r) => r.id)
}

/** Resultado de um novo envio por cima do anterior, mantendo a ordem original. */
export function mesclarResultados(antes: ResultadoAviso[], novos: ResultadoAviso[]): ResultadoAviso[] {
  const porId = new Map(novos.map((r) => [r.id, r]))
  return antes.map((r) => porId.get(r.id) ?? r)
}

/** Pedaços de até `n` itens, na ordem. */
export function lotes<T>(xs: T[], n: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n))
  return out
}

/**
 * Avisa pela rota, em lotes de MAX_CONSULTAS_AVISO (o limite dela), um depois do outro.
 * Erro da rota (ou de rede) vira exceção com a mensagem a mostrar; os lotes anteriores já foram carimbados.
 */
export async function avisar(bloqueioId: string, consultaIds: string[], modelo: string): Promise<ResultadoAviso[]> {
  const out: ResultadoAviso[] = []
  for (const lote of lotes(consultaIds, MAX_CONSULTAS_AVISO)) out.push(...(await avisarLote(bloqueioId, lote, modelo)))
  return out
}

async function avisarLote(bloqueioId: string, consultaIds: string[], modelo: string): Promise<ResultadoAviso[]> {
  const res = await fetch(`/api/agenda/bloqueios/${bloqueioId}/avisar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ consultaIds, modelo }),
  })
  const json = (await res.json().catch(() => null)) as { resultados?: ResultadoAviso[]; error?: string } | null
  if (!res.ok || !Array.isArray(json?.resultados)) {
    throw new Error(typeof json?.error === 'string' && json.error ? json.error : 'Não foi possível enviar os avisos.')
  }
  return json.resultados
}

/** Mesmo critério do envio manual: opt-out primeiro; depois um celular válido no WhatsApp ou no telefone. */
export function podeReceber(
  p: Pick<Patient, 'whatsapp' | 'phone' | 'whatsapp_opt_out'>,
): { ok: true } | { ok: false; motivo: 'sem WhatsApp' | 'recusou mensagens' } {
  if (p.whatsapp_opt_out) return { ok: false, motivo: 'recusou mensagens' }
  if (!(normalizePhone(p.whatsapp) ?? normalizePhone(p.phone))) return { ok: false, motivo: 'sem WhatsApp' }
  return { ok: true }
}

/** Selo "Avisado: aguardando remarcação": carimbada e ainda à espera (agendada ou confirmada). */
export function seloAvisado(apt: Pick<Appointment, 'status' | 'block_notified_at'>): boolean {
  return !!apt.block_notified_at && (apt.status === 'scheduled' || apt.status === 'confirmed')
}

/** "13/01 09:00" no fuso da clínica. */
export function quandoConsulta(iso: string, tz: string): string {
  const d = new Date(iso)
  return `${format(new TZDate(d.getTime(), tz), 'dd/MM')} ${formatHora(d, tz)}`
}

export const SELO_AVISADO = 'Avisado: aguardando remarcação'

/** Aviso da Nova consulta: "A agenda de Dra. X está bloqueada neste horário: Férias" ou "A clínica está bloqueada…". */
export function textoAlertaBloqueio(b: Pick<Bloqueio, 'professional_id' | 'reason'>, nomeProfissional: string): string {
  const quem = b.professional_id === null ? 'A clínica' : `A agenda de ${nomeProfissional}`
  return `${quem} está bloqueada neste horário: ${MOTIVOS_BLOQUEIO[b.reason]}`
}

/** Link "ligar" com código do país: celular pelo normalizePhone; fixo com 10–12 dígitos (55 só quando falta). */
export function linkTelefone(raw: string | null | undefined): string | null {
  const numero = normalizePhone(raw) ?? waMe(raw)?.replace('https://wa.me/', '')
  return numero ? `tel:+${numero}` : null
}
