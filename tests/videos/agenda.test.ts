import { describe, expect, test } from 'vitest'
import { proximoDiaDeAtendimento, horariosLivres, linhaOferta, mesmaSemana, proximaSemanaUtil, escolherRemarcacao, ultimaAtendida } from '../../scripts/videos/agenda.mjs'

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

describe('proximaSemanaUtil', () => {
  test('de segunda a sexta da semana seguinte', () => {
    expect(proximaSemanaUtil('2026-12-12')).toEqual({ de: '2026-12-14', ate: '2026-12-18' }) // sábado
    expect(proximaSemanaUtil('2026-12-14')).toEqual({ de: '2026-12-21', ate: '2026-12-25' }) // segunda
    expect(proximaSemanaUtil('2026-12-13')).toEqual({ de: '2026-12-14', ate: '2026-12-18' }) // domingo
  })
})

describe('escolherRemarcacao', () => {
  // Como o banco devolve: UTC. 14h de São Paulo = 17h UTC.
  const consulta = (paciente: string, dia: string, horaUtc: number, status = 'scheduled') =>
    ({ paciente, status, start: `${dia}T${horaUtc}:00:00+00:00`, end: `${dia}T${horaUtc + 1}:00:00+00:00` })

  test('remarca a primeira agendada, cancela a seguinte e acha um horário livre noutro dia da mesma semana', () => {
    const r = escolherRemarcacao('2026-12-12', [
      consulta('Beto', '2026-12-14', 11, 'confirmed'),
      consulta('Maria', '2026-12-14', 17),
      consulta('Carlos', '2026-12-15', 12),
      consulta('Roberto', '2026-12-15', 17),
    ])
    expect(r).toEqual({
      remarcar: { paciente: 'Maria', dia: '2026-12-14' }, cancelar: { paciente: 'Carlos', dia: '2026-12-15' },
      destino: { dia: '2026-12-15', hora: '15:00' },
    })
  })

  test('não usa as consultas de hoje e passa para a semana seguinte se faltar par', () => {
    const r = escolherRemarcacao('2026-12-10', [
      consulta('Hoje', '2026-12-10', 17), consulta('Sozinha', '2026-12-11', 17),
      consulta('Ana', '2026-12-14', 17), consulta('Bia', '2026-12-14', 18),
    ])
    expect(r.remarcar).toEqual({ paciente: 'Ana', dia: '2026-12-14' })
    expect(r.cancelar).toEqual({ paciente: 'Bia', dia: '2026-12-14' })
    expect(r.destino).toEqual({ dia: '2026-12-15', hora: '14:00' })
  })

  test('para quando não há par de consultas agendadas', () => {
    expect(() => escolherRemarcacao('2026-12-12', [])).toThrow('consultas agendadas')
  })
})

describe('ultimaAtendida', () => {
  const c = (paciente: string, dia: string, status = 'completed') => ({ paciente, status, start: `${dia}T17:00:00+00:00` })
  const lista = [c('Ana', '2026-12-10'), c('Maria', '2026-12-11'), c('Domingo', '2026-12-06'), c('Futura', '2026-12-14', 'scheduled')]
  test('a mais recente já atendida, sem os pacientes de fora', () => {
    expect(ultimaAtendida('2026-12-12', lista, ['Maria'])).toEqual({ paciente: 'Ana', dia: '2026-12-10' })
  })
  test('em atendimento também vale, e domingo não aparece na agenda', () => {
    expect(ultimaAtendida('2026-12-12', [c('Leo', '2026-12-12', 'in_progress')], [])).toEqual({ paciente: 'Leo', dia: '2026-12-12' })
    expect(() => ultimaAtendida('2026-12-12', [c('Domingo', '2026-12-06')], [])).toThrow('consulta já atendida')
  })
})
