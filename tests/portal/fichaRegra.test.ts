import { describe, it, expect } from 'vitest'
import {
  situacaoFicha, escolherModelo, respostasLevadas, normalizarRespostas, respostasIguais,
} from '@/lib/portal/ficha/regra'
import type { AnamnesisQuestion } from '@/types'

const SP = 'America/Sao_Paulo'
const d = (s: string) => new Date(s)

describe('situacaoFicha', () => {
  it('sem ficha é nova', () => {
    expect(situacaoFicha(null, d('2026-12-08T12:00:00Z'), SP)).toBe('nova')
  })
  it('exatamente 6 meses ainda está em dia', () => {
    expect(situacaoFicha('2026-06-08T12:00:00Z', d('2026-12-08T12:00:00Z'), SP)).toBe('em_dia')
  })
  it('no dia seguinte é revisar', () => {
    expect(situacaoFicha('2026-06-08T12:00:00Z', d('2026-12-09T12:00:00Z'), SP)).toBe('revisar')
  })
  it('criada em 31/05, o dia é limitado ao fim do mês', () => {
    expect(situacaoFicha('2026-05-31T12:00:00Z', d('2026-11-30T12:00:00Z'), SP)).toBe('em_dia')
    expect(situacaoFicha('2026-05-31T12:00:00Z', d('2026-12-01T12:00:00Z'), SP)).toBe('revisar')
  })
  it('usa a data local da clínica, não a UTC', () => {
    expect(situacaoFicha('2026-06-08T02:00:00Z', d('2026-12-08T01:00:00Z'), SP)).toBe('em_dia')
  })
  it('virada de ano', () => {
    expect(situacaoFicha('2026-08-31T12:00:00Z', d('2027-02-28T12:00:00Z'), SP)).toBe('em_dia')
    expect(situacaoFicha('2026-08-31T12:00:00Z', d('2027-03-01T12:00:00Z'), SP)).toBe('revisar')
  })
})

describe('escolherModelo', () => {
  const m = (id: string, created_at: string, is_default?: boolean) => ({ id, created_at, is_default })
  const lista = [m('b', '2026-02-01'), m('a', '2026-01-01'), m('c', '2026-03-01', true)]
  it('o preferido existente vence', () => {
    expect(escolherModelo(lista, 'b')?.id).toBe('b')
  })
  it('preferido inexistente cai no padrão', () => {
    expect(escolherModelo(lista, 'zzz')?.id).toBe('c')
    expect(escolherModelo(lista, null)?.id).toBe('c')
  })
  it('sem padrão, o mais antigo', () => {
    expect(escolherModelo([m('b', '2026-02-01'), m('a', '2026-01-01')])?.id).toBe('a')
  })
  it('lista vazia dá null', () => {
    expect(escolherModelo([])).toBeNull()
  })
})

describe('respostasLevadas', () => {
  const perguntas: AnamnesisQuestion[] = [
    { id: 'q1', text: 'Alergia?', type: 'yesno' },
    { id: 'q2', text: 'Fuma?', type: 'options', options: ['Nunca', 'Às vezes'] },
    { id: 'q3', text: 'Obs', type: 'text' },
    { id: 'q4', text: 'Nova', type: 'yesno' },
  ]
  it('mantém só o que ainda vale e normaliza', () => {
    const r = respostasLevadas({
      q1: 'Sim', q2: 'Sempre', q3: '  oi  ', qApagada: 'Sim',
    }, perguntas)
    expect(r).toEqual({ q1: 'Sim', q3: 'oi' })
    expect(r.q4).toBeUndefined()
  })
  it('opção existente continua e yesno inválido some', () => {
    expect(respostasLevadas({ q1: 'Talvez', q2: 'Nunca' }, perguntas)).toEqual({ q2: 'Nunca' })
  })
})

describe('normalizarRespostas e respostasIguais', () => {
  it('apara e remove vazios', () => {
    expect(normalizarRespostas({ a: ' Sim ', b: '  ' })).toEqual({ a: 'Sim' })
  })
  it('vazio equivale a ausente', () => {
    expect(respostasIguais({ a: 'Sim', b: '' }, { a: ' Sim ' })).toBe(true)
  })
  it('valores diferentes', () => {
    expect(respostasIguais({ a: 'Sim' }, { a: 'Não' })).toBe(false)
  })
})
