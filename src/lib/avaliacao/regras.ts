import { todayYmd, zonedDateTime } from '@/lib/messaging/time'

export const NOTA_BAIXA_MAX = 3
export const DIAS_VALIDADE = 7
export const MESES_INTERVALO = 3
export const DIAS_JANELA = 3
export const COMENTARIO_MAX = 2000
export const GOOGLE_URL_MAX = 500

export type ConsultaConcluida = { id: string; patient_id: string; professional_id: string | null; start_time: string }
export type PedidoAnterior = { patient_id: string; created_at: string; answered_at: string | null; enviada: boolean }
export type Candidato = {
  appointmentId: string
  patientId: string
  professionalId: string | null
  dia: string // AAAA-MM-DD local
  dedupeKey: string
}

/** Soma dias a uma data AAAA-MM-DD (aritmética em UTC, sem efeito de fuso). */
function addDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10)
}

/** Do início do dia local de 3 dias atrás até o início do dia local de hoje (exclusivo). */
export function janelaConsultas(agora: Date, tz: string): { inicio: Date; fim: Date } {
  const hoje = todayYmd(agora, tz)
  return {
    inicio: zonedDateTime(addDaysYmd(hoje, -DIAS_JANELA), '00:00', tz),
    fim: zonedDateTime(hoje, '00:00', tz),
  }
}

/**
 * Quem recebe o pedido de avaliação. "Últimos 3 meses" = agora menos 3 meses
 * de calendário, por subtração de mês em UTC (setUTCMonth); o fuso não importa
 * numa janela de meses.
 */
export function escolherCandidatos(
  consultas: ConsultaConcluida[],
  anteriores: PedidoAnterior[],
  agora: Date,
  tz: string,
): Candidato[] {
  const { inicio, fim } = janelaConsultas(agora, tz)
  const corte = new Date(agora.getTime())
  corte.setUTCMonth(corte.getUTCMonth() - MESES_INTERVALO)

  const bloqueados = new Set<string>()
  for (const a of anteriores) {
    if (!(a.enviada === true || a.answered_at !== null)) continue
    const quando = new Date(a.answered_at ?? a.created_at).getTime()
    const criado = new Date(a.created_at).getTime()
    if (Math.max(quando, criado) >= corte.getTime()) bloqueados.add(a.patient_id)
  }

  // primeira consulta por (paciente, dia local)
  const porDia = new Map<string, { c: ConsultaConcluida; dia: string }>()
  for (const c of consultas) {
    const t = new Date(c.start_time)
    if (t < inicio || t >= fim) continue
    const dia = todayYmd(t, tz)
    const k = `${c.patient_id}|${dia}`
    const atual = porDia.get(k)
    if (!atual || t < new Date(atual.c.start_time)) porDia.set(k, { c, dia })
  }

  // por paciente, só o dia mais recente
  const porPaciente = new Map<string, { c: ConsultaConcluida; dia: string }>()
  for (const item of porDia.values()) {
    if (bloqueados.has(item.c.patient_id)) continue
    const atual = porPaciente.get(item.c.patient_id)
    if (!atual || item.dia > atual.dia) porPaciente.set(item.c.patient_id, item)
  }

  return [...porPaciente.values()]
    .map(({ c, dia }) => ({
      appointmentId: c.id,
      patientId: c.patient_id,
      professionalId: c.professional_id,
      dia,
      dedupeKey: `review:${c.patient_id}:${dia}`,
    }))
    .sort((a, b) => (a.dia === b.dia ? a.patientId.localeCompare(b.patientId) : a.dia < b.dia ? 1 : -1))
}

export function notaBaixa(n: number): boolean {
  return n <= NOTA_BAIXA_MAX
}

export function googleUrlValida(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > GOOGLE_URL_MAX || !v.startsWith('https://')) return false
  try {
    return new URL(v).hostname !== ''
  } catch {
    return false
  }
}

export function modeloValido(t: string): boolean {
  return t.includes('{avaliacao}')
}

export type LinhaResumo = {
  rating: number | null
  enviada: boolean
  google_clicked_at: string | null
  resolved_at: string | null
}

export function resumo(linhas: LinhaResumo[]): {
  media: number | null
  respostas: number
  taxa: number | null
  google: number
  paraRetornar: number
} {
  const notas = linhas.filter((l) => l.rating != null).map((l) => l.rating as number)
  const base = linhas.filter((l) => l.enviada || l.rating != null).length
  return {
    media: notas.length ? Math.round((notas.reduce((s, n) => s + n, 0) / notas.length) * 10) / 10 : null,
    respostas: notas.length,
    taxa: base > 0 ? notas.length / base : null,
    google: linhas.filter((l) => l.google_clicked_at != null).length,
    paraRetornar: linhas.filter((l) => l.rating != null && notaBaixa(l.rating) && l.rating >= 1 && !l.resolved_at).length,
  }
}
