import { describe, expect, it, vi } from 'vitest'
import { enviarEmail } from '@/lib/email/resend'

const msg = { para: ['a@b.com'], assunto: 'Oi', texto: 'Corpo' }

describe('enviarEmail', () => {
  it('sem RESEND_API_KEY não envia', async () => {
    const f = vi.fn()
    expect(await enviarEmail(msg, { fetch: f as unknown as typeof fetch, env: {} })).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  it('sem destinatários não envia', async () => {
    const f = vi.fn()
    expect(await enviarEmail({ ...msg, para: [] }, { fetch: f as unknown as typeof fetch, env: { RESEND_API_KEY: 'k' } })).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  it('com chave e resposta 200 envia ao Resend', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    expect(await enviarEmail(msg, { fetch: f as unknown as typeof fetch, env: { RESEND_API_KEY: 'k' } })).toBe(true)
    const [url, init] = f.mock.calls[0]
    expect(url).toBe('https://api.resend.com/emails')
    expect(init.headers.Authorization).toBe('Bearer k')
    expect(JSON.parse(init.body)).toEqual({
      from: 'Sistema Dental <avisos@sistemadental.com.br>',
      to: ['a@b.com'],
      subject: 'Oi',
      text: 'Corpo',
    })
  })

  it('usa EMAIL_REMETENTE quando definido', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    await enviarEmail(msg, { fetch: f as unknown as typeof fetch, env: { RESEND_API_KEY: 'k', EMAIL_REMETENTE: 'X <x@y.com>' } })
    expect(JSON.parse(f.mock.calls[0][1].body).from).toBe('X <x@y.com>')
  })

  it('resposta 500 devolve false', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = vi.fn().mockResolvedValue({ ok: false, status: 500 })
    expect(await enviarEmail(msg, { fetch: f as unknown as typeof fetch, env: { RESEND_API_KEY: 'k' } })).toBe(false)
  })

  it('fetch lançando devolve false', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = vi.fn().mockRejectedValue(new Error('rede'))
    expect(await enviarEmail(msg, { fetch: f as unknown as typeof fetch, env: { RESEND_API_KEY: 'k' } })).toBe(false)
  })
})
