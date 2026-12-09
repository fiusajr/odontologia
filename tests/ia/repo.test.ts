import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeAdmin } from '../fakeSupabase'

const estado = vi.hoisted(() => ({ falhar: false }))
const verificar = vi.hoisted(() => vi.fn())
vi.mock('@/lib/ia/avisos', () => ({
  verificarAvisosFranquia: async (...args: unknown[]) => {
    verificar(...args)
    if (estado.falhar) throw new Error('boom')
  },
}))

import { createAiDeps, recordUsage } from '@/lib/ia/repo'

const row = { kind: 'evolucao' as const, model: 'm', audio_seconds: null, input_tokens: 1, output_tokens: 1, ok: true }

beforeEach(() => {
  verificar.mockReset()
  estado.falhar = false
})

describe('createAiDeps.remove', () => {
  it('zera só a chave (update), sem apagar a linha da preferência de voz', async () => {
    const { admin, queries } = fakeAdmin()
    await createAiDeps(admin).remove('c1')
    const calls = queries[0].calls.map((c) => c[0])
    expect(queries[0].table).toBe('ai_connections')
    expect(calls).not.toContain('delete')
    expect(queries[0].calls[0]).toEqual(['update', { api_key: null, api_key_last4: null }])
    expect(queries[0].calls).toContainEqual(['eq', 'clinic_id', 'c1'])
  })
})

describe('recordUsage', () => {
  it("grava fonte 'propria' por padrão e não verifica avisos", async () => {
    const { admin, queries } = fakeAdmin()
    await recordUsage(admin, 'c1', 'u1', row)
    expect(queries[0].calls[0]).toEqual(['insert', expect.objectContaining({ clinic_id: 'c1', fonte: 'propria' })])
    expect(verificar).not.toHaveBeenCalled()
  })
  it("fonte 'plataforma' grava e verifica avisos depois do insert", async () => {
    const { admin, queries } = fakeAdmin()
    await recordUsage(admin, 'c1', 'u1', { ...row, fonte: 'plataforma' })
    expect(queries[0].calls[0]).toEqual(['insert', expect.objectContaining({ fonte: 'plataforma' })])
    expect(verificar).toHaveBeenCalledWith('c1', expect.anything(), expect.any(Date))
  })
  it('falha nos avisos não propaga', async () => {
    estado.falhar = true
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { admin } = fakeAdmin()
    await expect(recordUsage(admin, 'c1', null, { ...row, fonte: 'plataforma' })).resolves.toBeUndefined()
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })
})
