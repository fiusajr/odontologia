import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, it, expect } from 'vitest'
import { ProximasDespesas } from '@/components/financeiro/ProximasDespesas'
import type { Expense } from '@/types'

const despesa = (extra: Partial<Expense>): Expense => ({
  id: '1', clinic_id: 'c', description: 'Aluguel da sala', amount: 3500, category: 'rent', deduction_group: null,
  due_date: '2026-12-05', status: 'pending', created_at: '', updated_at: '', ...extra,
} as Expense)
const render = (despesas: Expense[]) => renderToStaticMarkup(createElement(ProximasDespesas, { despesas }))

describe('ProximasDespesas', () => {
  const fuso = process.env.TZ
  beforeAll(() => { process.env.TZ = 'America/Sao_Paulo' })
  afterAll(() => { if (fuso === undefined) delete process.env.TZ; else process.env.TZ = fuso })

  it('mostra o vencimento no dia certo no horário do Brasil', () => {
    expect(render([despesa({})])).toContain('Vence 05/12/2026')
  })
  it('sem vencimento, mostra um traço', () => {
    expect(render([despesa({ due_date: undefined })])).toContain('Vence —')
  })
  it('só mostra o que falta pagar; sem nada, o cartão some', () => {
    expect(render([despesa({ status: 'paid' })])).toBe('')
  })
})
