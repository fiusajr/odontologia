import { describe, it, expect } from 'vitest'
import { montarCorpoEnvio } from '@/lib/portal/ficha/cliente'

const T = '11111111-1111-4111-8111-111111111111'
const P = '22222222-2222-4222-8222-222222222222'
const R = '33333333-3333-4333-8333-333333333333'

const base = {
  dados: {
    phone: '(11) 91234-5678', email: 'a@b.co',
    address: { street: 'Rua A', number: '1', complement: '', neighborhood: '', city: 'SP', state: 'SP', zip: '01000-000' },
    insurance_plan_id: P, insurance_card: '123', insurance_card_valid_until: '2027-01-01',
  },
  templateId: T,
  respostas: { q1: 'Sim' },
  nadaMudou: false,
  revisadaId: null as string | null,
}

describe('montarCorpoEnvio', () => {
  it('Particular zera convênio, carteirinha e validade', () => {
    const c = montarCorpoEnvio({ ...base, dados: { ...base.dados, insurance_plan_id: null } })
    expect(c.dados.insurance_plan_id).toBeNull()
    expect(c.dados.insurance_card).toBeNull()
    expect(c.dados.insurance_card_valid_until).toBeNull()
  })
  it('nadaMudou mantém as respostas recebidas', () => {
    const c = montarCorpoEnvio({ ...base, nadaMudou: true, revisadaId: R })
    expect(c.ficha).toEqual({ template_id: T, answers: { q1: 'Sim' }, nada_mudou: true, revisada_id: R })
  })
  it('campos vazios viram null', () => {
    const c = montarCorpoEnvio({ ...base, dados: { ...base.dados, phone: ' ', email: '', insurance_card: '', insurance_card_valid_until: '' } })
    expect(c.dados.phone).toBeNull()
    expect(c.dados.email).toBeNull()
    expect(c.dados.insurance_card).toBeNull()
    expect(c.dados.insurance_card_valid_until).toBeNull()
  })
  it('endereço todo vazio vira null', () => {
    const vazio = { street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zip: '' }
    const c = montarCorpoEnvio({ ...base, dados: { ...base.dados, address: vazio } })
    expect(c.dados.address).toBeNull()
  })
})
