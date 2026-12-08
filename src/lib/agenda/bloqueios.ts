import type { Appointment } from '@/types'
import type { Ocupado } from '@/lib/agente/agendamento/horarios'
import { zonedDateTime } from '@/lib/messaging/time'

export type MotivoBloqueio = 'ferias' | 'ausencia' | 'evento' | 'outro'

export const MOTIVOS_BLOQUEIO: Record<MotivoBloqueio, string> = {
  ferias: 'Férias',
  ausencia: 'Ausência',
  evento: 'Evento',
  outro: 'Outro',
}

export type Bloqueio = {
  id: string
  clinic_id: string
  professional_id: string | null
  start_time: string
  end_time: string
  all_day: boolean
  reason: MotivoBloqueio
  notes: string | null
}

export type FormBloqueio = {
  professionalId: string | null
  de: string
  ate: string
  diaTodo: boolean
  horaInicio: string
  horaFim: string
}

/** Dia seguinte em calendário (aritmética em UTC sobre a data civil). */
function diaSeguinte(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)
}

export function periodoDoBloqueio(
  f: FormBloqueio,
  tz: string,
): { start: string; end: string } | { erro: string } {
  if (f.ate < f.de) return { erro: 'A data final é anterior à inicial.' }
  if (f.diaTodo) {
    return {
      start: zonedDateTime(f.de, '00:00', tz).toISOString(),
      end: zonedDateTime(diaSeguinte(f.ate), '00:00', tz).toISOString(),
    }
  }
  if (f.de === f.ate && f.horaFim <= f.horaInicio) {
    return { erro: 'O horário final precisa ser depois do inicial.' }
  }
  return {
    start: zonedDateTime(f.de, f.horaInicio, tz).toISOString(),
    end: zonedDateTime(f.ate, f.horaFim, tz).toISOString(),
  }
}

type Intervalo = { start_time: string; end_time: string }

export function sobrepoe(a: Intervalo, b: Intervalo): boolean {
  return (
    new Date(a.start_time).getTime() < new Date(b.end_time).getTime() &&
    new Date(a.end_time).getTime() > new Date(b.start_time).getTime()
  )
}

export function vale(b: Pick<Bloqueio, 'professional_id'>, professionalId: string): boolean {
  return b.professional_id === null || b.professional_id === professionalId
}

export function consultasAfetadas<
  T extends Pick<Appointment, 'start_time' | 'end_time' | 'status' | 'professional_id'>,
>(apts: T[], b: Pick<Bloqueio, 'professional_id' | 'start_time' | 'end_time'>, agora: Date): T[] {
  return apts.filter(
    (a) =>
      a.status !== 'cancelled' &&
      a.status !== 'no_show' &&
      new Date(a.start_time).getTime() > agora.getTime() &&
      vale(b, a.professional_id) &&
      sobrepoe(a, b),
  )
}

export function bloqueioNoHorario(
  bs: Bloqueio[],
  professionalId: string | null,
  start: Date,
  end: Date,
): Bloqueio | null {
  const alvo = { start_time: start.toISOString(), end_time: end.toISOString() }
  return (
    bs.find((b) => (professionalId === null || vale(b, professionalId)) && sobrepoe(b, alvo)) ?? null
  )
}

export function bloqueiosVisiveis(bs: Bloqueio[], professionalId: string | null): Bloqueio[] {
  return professionalId === null ? bs : bs.filter((b) => vale(b, professionalId))
}

export function ocupadosDosBloqueios(
  bs: Pick<Bloqueio, 'professional_id' | 'start_time' | 'end_time'>[],
  profissionalIds: string[],
): Ocupado[] {
  const out: Ocupado[] = []
  for (const b of bs) {
    for (const id of profissionalIds) {
      if (vale(b, id)) out.push({ professional_id: id, start: b.start_time, end: b.end_time })
    }
  }
  return out
}

export function rotuloBloqueio(b: Bloqueio, nomeProfissional: (id: string) => string): string {
  const quem = b.professional_id === null ? 'Clínica' : nomeProfissional(b.professional_id)
  return `${MOTIVOS_BLOQUEIO[b.reason]} · ${quem}`
}
