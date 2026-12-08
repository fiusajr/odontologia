import { describe, it, expect, vi, afterEach } from 'vitest'
import { pedirCuidados } from '@/lib/portal/cuidados/cliente'

afterEach(() => vi.unstubAllGlobals())

describe('pedirCuidados', () => {
  it('lista vazia não chama o fetch', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await pedirCuidados([])).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
  it('403 devolve null', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: 'x' }) }))
    expect(await pedirCuidados(['a'])).toBeNull()
  })
  it('erro de rede devolve null', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('rede')))
    expect(await pedirCuidados(['a'])).toBeNull()
  })
  it('200 devolve o corpo', async () => {
    const corpo = { modo: 'aviso', sugestoes: [] }
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => corpo })
    vi.stubGlobal('fetch', f)
    expect(await pedirCuidados(['a'])).toEqual(corpo)
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ treatment_ids: ['a'] })
  })
})
