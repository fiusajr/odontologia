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

describe('createFichaDeps.ultimaAnamnese', () => {
  it('traz source e unchanged_from (para o "Nada mudou" repetido)', async () => {
    const linha = { id: 'a1', template_id: 't1', answers: { q1: 'Sim' }, notes: null, created_at: '2026-12-08T12:00:00Z', source: 'paciente', unchanged_from: 'a0' }
    const { admin, queries } = fakeAdmin(() => ({ data: [linha], error: null }))
    const u = await createFichaDeps(admin).ultimaAnamnese('cli-1', 'pac-1')
    expect(u).toEqual(linha)
    const select = queries[0].calls.find((c) => c[0] === 'select')?.[1] as string
    expect(select.split(',').map((x) => x.trim())).toEqual(expect.arrayContaining(['source', 'unchanged_from']))
  })
})
