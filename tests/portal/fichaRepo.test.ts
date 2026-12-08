import { describe, it, expect } from 'vitest'
import { createFichaDeps } from '@/lib/portal/ficha/repo'
import { fakeAdmin } from '../fakeSupabase'

describe('createFichaDeps.cadastro', () => {
  it('endereço antigo vem com as 7 chaves em texto (número vira texto)', async () => {
    const linha = {
      name: 'Maria', cpf: null, birthdate: null, whatsapp: null, phone: '5511988887777', email: null,
      address: { street: 'Rua A', number: 12, zip: '1310100' },
      insurance_plan_id: null, insurance_card: null, insurance_card_valid_until: null,
    }
    const { admin } = fakeAdmin(() => ({ data: linha, error: null }))
    const c = await createFichaDeps(admin).cadastro('cli-1', 'pac-1')
    expect(c.address).toEqual({ street: 'Rua A', number: '12', complement: '', neighborhood: '', city: '', state: '', zip: '1310100' })
    expect(c.phone).toBe('5511988887777')
  })
  it('sem endereço: null', async () => {
    const { admin } = fakeAdmin(() => ({ data: { name: 'Maria', address: null }, error: null }))
    expect((await createFichaDeps(admin).cadastro('cli-1', 'pac-1')).address).toBeNull()
  })
})
