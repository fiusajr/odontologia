import { describe, it, expect } from 'vitest'
import { valorFaltandoDaTabela } from '@/lib/tabela-particular/regras'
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
