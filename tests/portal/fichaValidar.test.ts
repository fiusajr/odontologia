import { describe, it, expect } from 'vitest'
import { lerEnvioFicha } from '@/lib/portal/ficha/validar'
import type { AnamnesisQuestion } from '@/types'

const T = '11111111-1111-4111-8111-111111111111'
const R = '22222222-2222-4222-8222-222222222222'
const PLANO = '33333333-3333-4333-8333-333333333333'
const perguntas: AnamnesisQuestion[] = [
  { id: 'q1', text: 'Alergia?', type: 'yesno' },
  { id: 'q2', text: 'Fuma?', type: 'options', options: ['Nunca', 'Às vezes'] },
  { id: 'q3', text: 'Obs', type: 'text' },
]
const busca = (id: string) => (id === T ? perguntas : null)

function corpo(over: { dados?: Record<string, unknown>; ficha?: Record<string, unknown> } = {}) {
  return {
    dados: {
      phone: '(11) 98888-7777',
      email: 'a@b.com',
      address: { street: 'Rua A', number: '10', complement: '', neighborhood: 'Centro', city: 'SP', state: 'sp', zip: '01310-100' },
      insurance_plan_id: PLANO,
      insurance_card: '123',
      insurance_card_valid_until: '2027-01-31',
      ...over.dados,
    },
    ficha: { template_id: T, answers: { q1: 'Sim', q3: ' ok ' }, nada_mudou: false, revisada_id: null, ...over.ficha },
  }
}
const ler = (b: unknown) => lerEnvioFicha(b, busca)

describe('lerEnvioFicha', () => {
  it('aceita corpo válido e normaliza', () => {
    expect(ler(corpo())).toEqual({
      dados: {
        phone: '11988887777',
        email: 'a@b.com',
        address: { street: 'Rua A', number: '10', complement: '', neighborhood: 'Centro', city: 'SP', state: 'SP', zip: '01310100' },
        insurance_plan_id: PLANO,
        insurance_card: '123',
        insurance_card_valid_until: '2027-01-31',
      },
      ficha: { template_id: T, answers: { q1: 'Sim', q3: 'ok' }, nada_mudou: false, revisada_id: null },
    })
  })
  it('rejeita corpo que não é objeto', () => {
    expect(ler(null)).toBeNull()
    expect(ler('x')).toBeNull()
    expect(ler({})).toBeNull()
  })
  it('telefone', () => {
    expect(ler(corpo({ dados: { phone: '119888877' } }))).toBeNull()
    expect(ler(corpo({ dados: { phone: '' } }))?.dados.phone).toBeNull()
    expect(ler(corpo({ dados: { phone: 5 } }))).toBeNull()
  })
  it('e-mail', () => {
    expect(ler(corpo({ dados: { email: 'sem-arroba' } }))).toBeNull()
    expect(ler(corpo({ dados: { email: '' } }))?.dados.email).toBeNull()
  })
  it('endereço todo vazio vira null', () => {
    const vazio = { street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zip: '' }
    expect(ler(corpo({ dados: { address: vazio } }))?.dados.address).toBeNull()
    expect(ler(corpo({ dados: { address: null } }))?.dados.address).toBeNull()
  })
  it('endereço inválido', () => {
    expect(ler(corpo({ dados: { address: { street: 'x'.repeat(121) } } }))).toBeNull()
    expect(ler(corpo({ dados: { address: { state: 'SPP' } } }))).toBeNull()
    expect(ler(corpo({ dados: { address: { zip: '123' } } }))).toBeNull()
  })
  it('validade e carteirinha', () => {
    expect(ler(corpo({ dados: { insurance_card_valid_until: '2026-02-30' } }))).toBeNull()
    expect(ler(corpo({ dados: { insurance_card: 'x'.repeat(31) } }))).toBeNull()
    expect(ler(corpo({ dados: { insurance_card_valid_until: '' } }))?.dados.insurance_card_valid_until).toBeNull()
  })
  it('Particular zera carteirinha e validade', () => {
    const r = ler(corpo({ dados: { insurance_plan_id: null } }))
    expect(r?.dados.insurance_plan_id).toBeNull()
    expect(r?.dados.insurance_card).toBeNull()
    expect(r?.dados.insurance_card_valid_until).toBeNull()
  })
  it('convênio com id inválido', () => {
    expect(ler(corpo({ dados: { insurance_plan_id: 'abc' } }))).toBeNull()
  })
  it('respostas inválidas', () => {
    expect(ler(corpo({ ficha: { answers: { q2: 'Sempre' } } }))).toBeNull()
    expect(ler(corpo({ ficha: { answers: { q1: 'Talvez' } } }))).toBeNull()
    expect(ler(corpo({ ficha: { answers: { naoExiste: 'Sim' } } }))).toBeNull()
    expect(ler(corpo({ ficha: { answers: { q3: 'x'.repeat(1001) } } }))).toBeNull()
    expect(ler(corpo({ ficha: { answers: { q3: 'x'.repeat(1000) } } }))).not.toBeNull()
    expect(ler(corpo({ ficha: { answers: { q1: true } } }))).toBeNull()
  })
  it('respostas vazias são descartadas', () => {
    expect(ler(corpo({ ficha: { answers: { q1: '', q3: '  ' } } }))?.ficha.answers).toEqual({})
  })
  it('chaves extras são ignoradas', () => {
    const b = corpo({ dados: { name: 'Fulano', cpf: '1' } })
    const r = ler({ ...b, extra: 1 })
    expect(r).not.toBeNull()
    expect(Object.keys(r!.dados).sort()).toEqual(
      ['address', 'email', 'insurance_card', 'insurance_card_valid_until', 'insurance_plan_id', 'phone'])
  })
  it('modelo desconhecido', () => {
    expect(ler(corpo({ ficha: { template_id: '44444444-4444-4444-8444-444444444444' } }))).toBeNull()
    expect(ler(corpo({ ficha: { template_id: 'x' } }))).toBeNull()
  })
  it('nada_mudou e revisada_id', () => {
    expect(ler(corpo({ ficha: { nada_mudou: true, revisada_id: R } }))?.ficha)
      .toMatchObject({ nada_mudou: true, revisada_id: R })
    expect(ler(corpo({ ficha: { nada_mudou: true, revisada_id: null } }))).toBeNull()
    expect(ler(corpo({ ficha: { nada_mudou: 'true' } }))).toBeNull()
    expect(ler(corpo({ ficha: { revisada_id: 'x' } }))).toBeNull()
    expect(ler(corpo({ ficha: { revisada_id: undefined } }))?.ficha.revisada_id).toBeNull()
  })
})
