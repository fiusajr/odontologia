// Lado do navegador do aviso de bloqueio: chamada da rota, resumo e regras de exibição.
import type { Appointment, Patient } from '@/types'
import { normalizePhone } from '@/lib/messaging/phone'
import { formatHora } from '@/lib/messaging/time'
import { TZDate } from '@date-fns/tz'
import { format } from 'date-fns'
import { ESPERA_ENTRE_ENVIOS_MS, type ResultadoAviso } from './aviso-bloqueio'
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

/** Ids por pedido: com as pausas entre envios, cada pedido termina bem antes do corte de 100 s do proxy. */
export const LOTE_AVISO_CLIENTE = 5
/** Motivo dos que ficaram sem envio porque um lote anterior falhou ("Tentar de novo" cobre). */
export const MOTIVO_INTERROMPIDO = 'Envio interrompido'
/** Envio em andamento (409): espera e tenta o mesmo lote de novo, até este número de vezes. */
const TENTATIVAS_OCUPADO = 3
const ESPERA_OCUPADO_MS = 5000
const ERRO_GENERICO = 'Não foi possível enviar os avisos.'

export type ProgressoAviso = { feitos: number; total: number; aviso: string | null }

const dormir = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Avisa pela rota em lotes pequenos, um depois do outro, com pausa entre eles.
 * Um lote que falha encerra o envio: os resultados anteriores ficam e o resto volta como MOTIVO_INTERROMPIDO,
 * com a mensagem do erro em `erro`.
 */
export async function avisar(
  bloqueioId: string,
  consultaIds: string[],
  modelo: string,
  opcoes: { aoProgredir?: (p: ProgressoAviso) => void; esperar?: (ms: number) => Promise<void> } = {},
): Promise<{ resultados: ResultadoAviso[]; erro: string | null }> {
  const { aoProgredir = () => {}, esperar = dormir } = opcoes
  const total = consultaIds.length
  const out: ResultadoAviso[] = []
  let feitos = 0
  aoProgredir({ feitos, total, aviso: null })
  for (const [i, lote] of lotes(consultaIds, LOTE_AVISO_CLIENTE).entries()) {
    if (i > 0) {
      const { min, max } = ESPERA_ENTRE_ENVIOS_MS
      await esperar(min + Math.random() * (max - min))
    }
    let r = await avisarLote(bloqueioId, lote, modelo)
    for (let t = 0; r.ocupado && t < TENTATIVAS_OCUPADO; t++) {
      aoProgredir({ feitos, total, aviso: r.erro })
      await esperar(ESPERA_OCUPADO_MS)
      r = await avisarLote(bloqueioId, lote, modelo)
    }
    if (r.erro !== null) {
      const restantes = consultaIds.slice(feitos).map((id): ResultadoAviso => ({ id, ok: false, motivo: MOTIVO_INTERROMPIDO }))
      return { resultados: [...out, ...restantes], erro: r.erro }
    }
    out.push(...r.resultados)
    feitos += lote.length
    aoProgredir({ feitos, total, aviso: null })
  }
  return { resultados: out, erro: null }
}

async function avisarLote(
  bloqueioId: string,
  consultaIds: string[],
  modelo: string,
): Promise<{ resultados: ResultadoAviso[]; erro: null; ocupado?: false } | { erro: string; ocupado: boolean }> {
  try {
    const res = await fetch(`/api/agenda/bloqueios/${bloqueioId}/avisar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consultaIds, modelo }),
    })
    const json = (await res.json().catch(() => null)) as { resultados?: ResultadoAviso[]; error?: string } | null
    if (res.ok && Array.isArray(json?.resultados)) return { resultados: json.resultados, erro: null }
    return { erro: typeof json?.error === 'string' && json.error ? json.error : ERRO_GENERICO, ocupado: res.status === 409 }
  } catch (e) {
    console.error('[agenda] erro de rede ao avisar pacientes:', e)
    return { erro: ERRO_GENERICO, ocupado: false }
  }
}

/** Já avisada por algum bloqueio (de qualquer um): não recebe outra mensagem. */
export function jaAvisado(apt: Pick<Appointment, 'block_id' | 'block_notified_at'>): boolean {
  return !!apt.block_notified_at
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

export const AVISO_WHATSAPP_DESCONECTADO =
  'WhatsApp desconectado: os pacientes não serão avisados agora. Você pode avisar depois em "Avisar pacientes pendentes".'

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
