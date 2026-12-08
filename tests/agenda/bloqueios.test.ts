import { describe, it, expect } from 'vitest'
import {
  periodoDoBloqueio, sobrepoe, vale, consultasAfetadas, bloqueioNoHorario,
  bloqueiosVisiveis, ocupadosDosBloqueios, rotuloBloqueio, MOTIVOS_BLOQUEIO,
  type Bloqueio, type FormBloqueio,
} from '@/lib/agenda/bloqueios'

const tz = 'America/Sao_Paulo'
const form = (o: Partial<FormBloqueio> = {}): FormBloqueio => ({
  professionalId: null, de: '2027-01-12', ate: '2027-01-26', diaTodo: true, horaInicio: '08:00', horaFim: '12:00', ...o,
})
const bloq = (o: Partial<Bloqueio> = {}): Bloqueio => ({
  id: 'b1', clinic_id: 'c1', professional_id: null,
  start_time: '2027-01-12T11:00:00.000Z', end_time: '2027-01-12T15:00:00.000Z',
  all_day: false, reason: 'ferias', notes: null, ...o,
})

describe('periodoDoBloqueio', () => {
  it('dia todo vai de 00:00 do primeiro dia até 00:00 do dia seguinte ao último', () => {
    expect(periodoDoBloqueio(form(), tz)).toEqual({ start: '2027-01-12T03:00:00.000Z', end: '2027-01-27T03:00:00.000Z' })
  })
  it('com horas', () => {
    expect(periodoDoBloqueio(form({ diaTodo: false, ate: '2027-01-12' }), tz)).toEqual({
      start: '2027-01-12T11:00:00.000Z', end: '2027-01-12T15:00:00.000Z',
    })
  })
  it('data final anterior', () => {
    expect(periodoDoBloqueio(form({ ate: '2027-01-11' }), tz)).toEqual({ erro: 'A data final é anterior à inicial.' })
  })
  it('hora final não depois da inicial no mesmo dia', () => {
    expect(periodoDoBloqueio(form({ diaTodo: false, ate: '2027-01-12', horaFim: '08:00' }), tz))
      .toEqual({ erro: 'O horário final precisa ser depois do inicial.' })
  })
})

describe('sobrepoe e vale', () => {
  it('estrito', () => {
    const a = { start_time: '2027-01-12T10:00:00Z', end_time: '2027-01-12T11:00:00Z' }
    expect(sobrepoe(a, { start_time: '2027-01-12T11:00:00Z', end_time: '2027-01-12T12:00:00Z' })).toBe(false)
    expect(sobrepoe(a, { start_time: '2027-01-12T10:30:00Z', end_time: '2027-01-12T12:00:00Z' })).toBe(true)
  })
  it('vale', () => {
    expect(vale({ professional_id: null }, 'p1')).toBe(true)
    expect(vale({ professional_id: 'p1' }, 'p1')).toBe(true)
    expect(vale({ professional_id: 'p2' }, 'p1')).toBe(false)
  })
})

describe('consultasAfetadas', () => {
  const agora = new Date('2027-01-01T00:00:00Z')
  const b = { professional_id: null, start_time: '2027-01-12T11:00:00.000Z', end_time: '2027-01-12T15:00:00.000Z' }
  const apt = (o: object) => ({
    start_time: '2027-01-12T12:00:00.000Z', end_time: '2027-01-12T12:30:00.000Z', status: 'scheduled', professional_id: 'p1', ...o,
  }) as never
  it('inclui scheduled e confirmed futuras', () => {
    const r = consultasAfetadas([apt({}), apt({ status: 'confirmed' })], b, agora)
    expect(r).toHaveLength(2)
  })
  it('exclui canceladas, faltas, passadas e a que termina no início', () => {
    const r = consultasAfetadas([
      apt({ status: 'cancelled' }), apt({ status: 'no_show' }),
      apt({ start_time: '2026-12-01T12:00:00.000Z', end_time: '2027-01-12T12:00:00.000Z' }),
      apt({ start_time: '2027-01-12T10:30:00.000Z', end_time: '2027-01-12T11:00:00.000Z' }),
    ], b, new Date('2027-01-12T11:30:00Z'))
    expect(r).toHaveLength(0)
    expect(consultasAfetadas([apt({ start_time: '2027-01-12T10:30:00.000Z', end_time: '2027-01-12T11:00:00.000Z' })], b, agora)).toHaveLength(0)
  })
  it('todos vs profissional', () => {
    const apts = [apt({ professional_id: 'p1' }), apt({ professional_id: 'p2' })]
    expect(consultasAfetadas(apts, b, agora)).toHaveLength(2)
    expect(consultasAfetadas(apts, { ...b, professional_id: 'p1' }, agora)).toHaveLength(1)
  })
})

describe('bloqueioNoHorario', () => {
  const s = new Date('2027-01-12T12:00:00Z')
  const e = new Date('2027-01-12T13:00:00Z')
  it('acha bloqueio de todos com qualquer profissional', () => {
    expect(bloqueioNoHorario([bloq()], 'p1', s, e)?.id).toBe('b1')
  })
  it('sem filtro acha qualquer um', () => {
    expect(bloqueioNoHorario([bloq({ professional_id: 'p9' })], null, s, e)?.id).toBe('b1')
    expect(bloqueioNoHorario([bloq({ professional_id: 'p9' })], 'p1', s, e)).toBeNull()
  })
  it('null quando só encosta', () => {
    expect(bloqueioNoHorario([bloq()], 'p1', new Date('2027-01-12T15:00:00Z'), new Date('2027-01-12T16:00:00Z'))).toBeNull()
  })
})

describe('bloqueiosVisiveis / ocupados / rótulo', () => {
  const bs = [bloq({ id: 'a', professional_id: 'p1' }), bloq({ id: 'b', professional_id: 'p2' }), bloq({ id: 'c' })]
  it('visíveis', () => {
    expect(bloqueiosVisiveis(bs, 'p1').map((x) => x.id)).toEqual(['a', 'c'])
    expect(bloqueiosVisiveis(bs, null)).toHaveLength(3)
  })
  it('ocupados', () => {
    expect(ocupadosDosBloqueios([bloq()], ['p1', 'p2'])).toEqual([
      { professional_id: 'p1', start: bloq().start_time, end: bloq().end_time },
      { professional_id: 'p2', start: bloq().start_time, end: bloq().end_time },
    ])
    expect(ocupadosDosBloqueios([bloq({ professional_id: 'p1' })], ['p1', 'p2'])).toHaveLength(1)
  })
  it('rótulo', () => {
    expect(MOTIVOS_BLOQUEIO.ferias).toBe('Férias')
    expect(rotuloBloqueio(bloq(), () => 'x')).toBe('Férias · Clínica')
    expect(rotuloBloqueio(bloq({ professional_id: 'p1' }), () => 'Dra. Anne')).toBe('Férias · Dra. Anne')
  })
})
