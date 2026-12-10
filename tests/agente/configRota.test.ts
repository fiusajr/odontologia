import { describe, it, expect, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ obterIa: vi.fn() }))
vi.mock('@/lib/ia/conexao', () => ({ obterIa: mocks.obterIa }))
vi.mock('@/lib/ia/repo', () => ({ createAiDeps: () => ({}) }))
vi.mock('@/lib/ia/rotas', () => ({
  withClinic: async (_n: string, _o: unknown, fn: (c: unknown) => Promise<{ status: number; body: unknown }>) => {
    const q = (data: unknown) => {
      const r: Record<string, unknown> = { data, error: null }
      const chain: unknown = new Proxy(r, { get: (t, k) => (k === 'then' ? (res: (v: unknown) => void) => res(t) : k in t ? t[k as string] : () => chain) })
      return chain
    }
    const admin = {
      from: (t: string) => q(t === 'clinics' ? { name: 'C', address: null, phone: null, agent_config: null } : t === 'whatsapp_connections' ? { status: 'connected' } : []),
    }
    return fn({ clinicId: 'k1', admin })
  },
}))

import { GET, PUT } from '@/app/api/agente/config/route'

describe('GET /api/agente/config iaConectada', () => {
  it('true quando a franquia acabou (IA existe, só pausada)', async () => {
    mocks.obterIa.mockResolvedValue({ ok: false, motivo: 'franquia_esgotada' })
    const r = await GET() as unknown as { body: { iaConectada: boolean } } | Response
    const body = r instanceof Response ? await r.json() : r.body
    expect(body.iaConectada).toBe(true)
    expect(mocks.obterIa).toHaveBeenCalledWith('k1', {}, 'whatsapp')
  })
  it('false quando não há IA', async () => {
    mocks.obterIa.mockResolvedValue({ ok: false, motivo: 'sem_ia' })
    const r = await GET() as unknown as { body: { iaConectada: boolean } } | Response
    const body = r instanceof Response ? await r.json() : r.body
    expect(body.iaConectada).toBe(false)
  })
})

describe('PUT /api/agente/config ao ligar', () => {
  const ligar = () => new Request('http://x', { method: 'PUT', body: JSON.stringify({ enabled: true }) }) as never
  it('sem IA → 409 explicando que a IA pode ser a do plano ou a chave própria', async () => {
    mocks.obterIa.mockResolvedValue({ ok: false, motivo: 'sem_ia' })
    const r = await PUT(ligar()) as unknown as { status: number; body: { error: string } }
    expect(r.status).toBe(409)
    expect(r.body.error).toBe('Para ligar, conecte o WhatsApp e tenha a IA disponível (incluída no plano ou com chave própria).')
  })
})
