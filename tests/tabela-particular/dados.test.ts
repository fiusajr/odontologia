import { describe, it, expect, vi } from 'vitest'
import { fakeAdmin } from '../fakeSupabase'
import {
  carregarTabela,
  buscarProcedimentosParticulares,
  criarProcedimento,
  atualizarProcedimento,
} from '@/lib/tabela-particular/dados'
import { padraoSemAcento } from '@/lib/busca/texto'
import type { ProcedimentoParticular } from '@/lib/tabela-particular/tipos'

const item: ProcedimentoParticular = { id: '1', clinic_id: 'c1', name: 'Limpeza', category: null, value: null, active: true }

describe('carregarTabela', () => {
  it('traz todos da clínica, inclusive inativos', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: [item], error: null }))
    expect(await carregarTabela(admin, 'c1')).toEqual([item])
    expect(queries[0].table).toBe('private_procedures')
    expect(queries[0].calls).toContainEqual(['eq', 'clinic_id', 'c1'])
    expect(queries[0].calls.some((c) => c[0] === 'eq' && c[1] === 'active')).toBe(false)
  })
  it('lança em erro', async () => {
    const { admin } = fakeAdmin(() => ({ data: null, error: { message: 'x' } }))
    await expect(carregarTabela(admin, 'c1')).rejects.toBeTruthy()
  })
})

describe('buscarProcedimentosParticulares', () => {
  it('limpa o termo, filtra ativos, ordena e limita', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: [item], error: null }))
    const r = await buscarProcedimentosParticulares(admin, 'c1', 'li,m(p)%e*z_a\\')
    expect(r).toEqual([item])
    const calls = queries[0].calls
    expect(calls).toContainEqual(['eq', 'clinic_id', 'c1'])
    expect(calls).toContainEqual(['eq', 'active', true])
    expect(calls).toContainEqual(['filter', 'name', 'imatch', padraoSemAcento('limpeza')])
    expect(calls).toContainEqual(['order', 'name'])
    expect(calls).toContainEqual(['limit', 20])
  })
  it('acha com ou sem acento: "extracao" acha "Extração"', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: [], error: null }))
    await buscarProcedimentosParticulares(admin, 'c1', 'extracao')
    const filtro = queries[0].calls.find((c) => c[0] === 'filter')
    expect(filtro?.slice(1, 3)).toEqual(['name', 'imatch'])
    const re = new RegExp(String(filtro?.[3]), 'i')
    expect(re.test('Extração simples')).toBe(true)
    expect(re.test('Restauração')).toBe(false)
  })
})

describe('criarProcedimento', () => {
  it('nome em branco não chama o banco', async () => {
    const { admin, queries } = fakeAdmin()
    expect(await criarProcedimento(admin, 'c1', { name: '  ', category: null, value: null })).toEqual({
      ok: false,
      erro: 'Informe o nome do procedimento.',
    })
    expect(queries).toHaveLength(0)
  })
  it('valor negativo não chama o banco', async () => {
    const { admin, queries } = fakeAdmin()
    expect(await criarProcedimento(admin, 'c1', { name: 'A', category: null, value: -1 })).toEqual({
      ok: false,
      erro: 'O valor não pode ser negativo.',
    })
    expect(queries).toHaveLength(0)
  })
  it('insere com nome aparado e devolve o item', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: item, error: null }))
    const r = await criarProcedimento(admin, 'c1', { name: ' Limpeza ', category: 'Clínico geral', value: 100 })
    expect(r).toEqual({ ok: true, item })
    expect(queries[0].calls[0]).toEqual([
      'insert',
      { clinic_id: 'c1', name: 'Limpeza', category: 'Clínico geral', value: 100 },
    ])
  })
  it('23505 vira mensagem de duplicado', async () => {
    const { admin } = fakeAdmin(() => ({ data: null, error: { code: '23505', message: 'dup' } }))
    expect(await criarProcedimento(admin, 'c1', { name: 'A', category: null, value: null })).toEqual({
      ok: false,
      erro: 'Já existe um procedimento com esse nome.',
    })
  })
  it('outro erro vira mensagem genérica', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { admin } = fakeAdmin(() => ({ data: null, error: { code: '500', message: 'boom' } }))
    expect(await criarProcedimento(admin, 'c1', { name: 'A', category: null, value: null })).toEqual({
      ok: false,
      erro: 'Não foi possível salvar o procedimento. Tente de novo.',
    })
    spy.mockRestore()
  })
})

describe('atualizarProcedimento', () => {
  it('valor negativo não chama o banco', async () => {
    const { admin, queries } = fakeAdmin()
    expect(await atualizarProcedimento(admin, '1', { value: -5 })).toEqual({ ok: false, erro: 'O valor não pode ser negativo.' })
    expect(queries).toHaveLength(0)
  })
  it('nome em branco não chama o banco', async () => {
    const { admin, queries } = fakeAdmin()
    expect(await atualizarProcedimento(admin, '1', { name: ' ' })).toEqual({ ok: false, erro: 'Informe o nome do procedimento.' })
    expect(queries).toHaveLength(0)
  })
  it('atualiza com nome aparado pelo id', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: null, error: null }))
    expect(await atualizarProcedimento(admin, '1', { name: ' Novo ', active: false })).toEqual({ ok: true })
    expect(queries[0].calls).toContainEqual(['update', { name: 'Novo', active: false }])
    expect(queries[0].calls).toContainEqual(['eq', 'id', '1'])
  })
  it('23505 vira duplicado', async () => {
    const { admin } = fakeAdmin(() => ({ data: null, error: { code: '23505', message: 'dup' } }))
    expect(await atualizarProcedimento(admin, '1', { name: 'X' })).toEqual({
      ok: false,
      erro: 'Já existe um procedimento com esse nome.',
    })
  })
})
