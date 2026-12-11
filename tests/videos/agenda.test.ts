import { describe, expect, test } from 'vitest'
import { proximoDiaDeAtendimento, horariosLivres, linhaOferta, mesmaSemana } from '../../scripts/videos/agenda.mjs'

const semana = { 1: [['08:00', '12:00']], 6: [['08:00', '10:00']] } // seg e sáb

describe('proximoDiaDeAtendimento', () => {
  test('pula o dia de hoje e os dias sem horário', () => {
    // 2026-12-11 é sexta; sábado (12) tem horário
    expect(proximoDiaDeAtendimento('2026-12-11', semana)).toBe('2026-12-12')
  })
  test('passa para a semana seguinte quando preciso', () => {
    expect(proximoDiaDeAtendimento('2026-12-12', semana)).toBe('2026-12-14')
  })
})

describe('horariosLivres', () => {
  test('oferece horários dentro da faixa, sem conflito, de hora em hora', () => {
    const r = horariosLivres({
      dia: '2026-12-14', faixas: [['08:00', '12:00']], duracao: 30, quantos: 3,
      ocupados: [{ start: '2026-12-14T09:00:00-03:00', end: '2026-12-14T10:00:00-03:00' }],
    })
    expect(r).toEqual([
      { start: '2026-12-14T08:00:00-03:00', end: '2026-12-14T08:30:00-03:00' },
      { start: '2026-12-14T10:00:00-03:00', end: '2026-12-14T10:30:00-03:00' },
      { start: '2026-12-14T11:00:00-03:00', end: '2026-12-14T11:30:00-03:00' },
    ])
  })
  test('não ultrapassa o fim da faixa', () => {
    const r = horariosLivres({ dia: '2026-12-12', faixas: [['08:00', '09:00']], duracao: 30, quantos: 3, ocupados: [] })
    expect(r.map((h) => h.start)).toEqual(['2026-12-12T08:00:00-03:00'])
  })
})

describe('linhaOferta', () => {
  test('mesmo formato do agente', () => {
    expect(linhaOferta(1, '2026-12-12T08:00:00-03:00', 'Dra. Ana Beatriz Costa')).toBe('1) sáb 12/12 às 8h com Dra. Ana Beatriz Costa')
    expect(linhaOferta(2, '2026-12-14T10:30:00-03:00', 'Dr. X')).toBe('2) seg 14/12 às 10h30 com Dr. X')
  })
})

describe('mesmaSemana', () => {
  test('a agenda começa na segunda', () => {
    expect(mesmaSemana('2026-12-11', '2026-12-12')).toBe(true)
    expect(mesmaSemana('2026-12-11', '2026-12-14')).toBe(false)
  })
})
