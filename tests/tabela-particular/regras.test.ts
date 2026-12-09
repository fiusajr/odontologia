import { describe, it, expect } from 'vitest'
import { valorFaltandoDaTabela, validarItensOrcamento } from '@/lib/tabela-particular/regras'
import type { ProcedimentoParticular } from '@/lib/tabela-particular/tipos'

const base = { id: '1', clinic_id: 'c', name: 'Limpeza', category: null, active: true }
const semValor: ProcedimentoParticular = { ...base, value: null }
const comValor: ProcedimentoParticular = { ...base, value: 150 }

describe('valorFaltandoDaTabela', () => {
  it('texto livre nunca falta', () => expect(valorFaltandoDaTabela(null, '')).toBe(false))
  it('sem valor e vazio falta', () => expect(valorFaltandoDaTabela(semValor, '')).toBe(true))
  it('espaços contam como vazio', () => expect(valorFaltandoDaTabela(semValor, '  ')).toBe(true))
  it('zero digitado vale', () => expect(valorFaltandoDaTabela(semValor, '0')).toBe(false))
  it('com valor na tabela não falta', () => expect(valorFaltandoDaTabela(comValor, '')).toBe(false))
})

describe('validarItensOrcamento', () => {
  const it_ = (procedure: string, unit_price: string) => ({ procedure, unit_price })
  it('item totalmente vazio é ignorado', () =>
    expect(validarItensOrcamento([it_('Canal', '800'), it_('', '')])).toEqual({ ok: true, indicesValidos: [0] }))
  it('procedimento sem preço bloqueia', () =>
    expect(validarItensOrcamento([it_('Canal', ''), it_('Limpeza', '100')])).toEqual({ ok: false, erro: 'Informe o valor do procedimento 1.' }))
  it('preço não numérico ou zero bloqueia', () => {
    expect(validarItensOrcamento([it_('Canal', 'abc')])).toEqual({ ok: false, erro: 'Informe o valor do procedimento 1.' })
    expect(validarItensOrcamento([it_('Limpeza', '100'), it_('Canal', '0')])).toEqual({ ok: false, erro: 'Informe o valor do procedimento 2.' })
  })
  it('preço sem nome bloqueia', () =>
    expect(validarItensOrcamento([it_('', '50')])).toEqual({ ok: false, erro: 'Informe o nome do procedimento 1.' }))
  it('nenhum válido', () =>
    expect(validarItensOrcamento([it_('', ''), it_(' ', ' ')])).toEqual({ ok: false, erro: 'Adicione ao menos um procedimento com valor.' }))
  it('devolve o primeiro erro', () =>
    expect(validarItensOrcamento([it_('A', ''), it_('', '5')])).toEqual({ ok: false, erro: 'Informe o valor do procedimento 1.' }))
})
