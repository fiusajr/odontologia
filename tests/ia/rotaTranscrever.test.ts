import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Acesso } from '@/lib/auth/currentClinic'
import { acessoFalso } from '../acessoFalso'

let acessoAtual: Acesso
const transcribe = vi.fn()
const recordUsage = vi.fn()
const obterIa = vi.fn()

vi.mock('@/lib/auth/currentClinic', () => ({ getAcesso: async () => acessoAtual }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/ia/repo', () => ({
  createAiDeps: () => ({}),
  recordUsage: (...a: unknown[]) => recordUsage(...a),
}))
vi.mock('@/lib/ia/conexao', () => ({ obterIa: (...a: unknown[]) => obterIa(...a) }))

import { POST } from '@/app/api/ia/transcrever/route'

function req() {
  const form = new FormData()
  form.set('audio', new File([new Uint8Array(100)], 'a.webm', { type: 'audio/webm' }))
  form.set('seconds', '5')
  return new Request('http://x', { method: 'POST', body: form }) as never
}

beforeEach(() => {
  acessoAtual = acessoFalso()
  transcribe.mockReset().mockResolvedValue('texto ditado')
  recordUsage.mockReset().mockResolvedValue(undefined)
  obterIa.mockReset().mockResolvedValue({ ok: true, model: 'm', fonte: 'plataforma', client: { transcribe } })
})

describe('/api/ia/transcrever', () => {
  it('franquia esgotada → 409 com motivo, sem registrar uso', async () => {
    obterIa.mockResolvedValue({ ok: false, motivo: 'franquia_esgotada' })
    const r = await POST(req())
    expect(r.status).toBe(409)
    expect((await r.json()).motivo).toBe('franquia_esgotada')
    expect(transcribe).not.toHaveBeenCalled()
    expect(recordUsage).not.toHaveBeenCalled()
  })
  it('fonte plataforma → uso registrado com a fonte', async () => {
    const r = await POST(req())
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ texto: 'texto ditado' })
    expect(obterIa).toHaveBeenCalledWith(expect.any(String), expect.anything(), 'consultorio')
    expect(recordUsage).toHaveBeenCalledWith(expect.anything(), expect.any(String), expect.any(String),
      expect.objectContaining({ fonte: 'plataforma', kind: 'transcricao', ok: true }))
  })
})
