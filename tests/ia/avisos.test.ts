import { describe, expect, it, vi } from 'vitest'
import { textoAviso, verificarAvisosFranquia, type AvisosDeps } from '@/lib/ia/avisos'
import { mesDe } from '@/lib/ia/franquia'
import { monthStartIso } from '@/lib/ia/uso'

const now = new Date('2026-12-09T15:00:00Z')

// Com cotação 6 e gpt-6.1-terra (US$ 1/M de entrada), 1 centavo = 1_000_000/600 tokens.
function consumoDe(centavos: number) {
  return [{ model: 'gpt-6.1-terra', audio_seconds: 0, input_tokens: Math.round((centavos * 1_000_000) / 600), output_tokens: 0 }]
}

function deps(usado: number, extra: Partial<AvisosDeps> = {}): AvisosDeps {
  return {
    franquiaCentavos: vi.fn().mockResolvedValue(3000),
    consumo: vi.fn().mockResolvedValue(consumoDe(usado)),
    reservarAviso: vi.fn().mockResolvedValue(true),
    liberarAviso: vi.fn().mockResolvedValue(undefined),
    destinatarios: vi.fn().mockResolvedValue({ clinica: 'Clínica X', emails: ['dono@x.com'] }),
    enviar: vi.fn().mockResolvedValue(true),
    cotacao: 6,
    appUrl: 'https://app',
    emailAtivo: true,
    ...extra,
  }
}

describe('verificarAvisosFranquia', () => {
  it('usado 2400: reserva só o 80 e envia um e-mail', async () => {
    const d = deps(2400)
    await verificarAvisosFranquia('c1', d, now)
    expect(d.reservarAviso).toHaveBeenCalledTimes(1)
    expect(d.reservarAviso).toHaveBeenCalledWith('c1', mesDe(now), 80)
    expect(d.enviar).toHaveBeenCalledTimes(1)
    expect(vi.mocked(d.enviar).mock.calls[0][0].assunto).toBe(textoAviso(80, 'Clínica X', 'https://app').assunto)
  })

  it('usado 3300: 80 já enviado, envia só 100 e 110', async () => {
    const d = deps(3300, { reservarAviso: vi.fn(async (_c, _m, marco) => marco !== 80) })
    await verificarAvisosFranquia('c1', d, now)
    expect(d.reservarAviso).toHaveBeenCalledTimes(3)
    const assuntos = vi.mocked(d.enviar).mock.calls.map((c) => c[0].assunto)
    expect(assuntos).toEqual([textoAviso(100, 'Clínica X', 'https://app').assunto, textoAviso(110, 'Clínica X', 'https://app').assunto])
  })

  it('reserva sempre negada: nunca envia', async () => {
    const d = deps(3300, { reservarAviso: vi.fn().mockResolvedValue(false) })
    await verificarAvisosFranquia('c1', d, now)
    expect(d.enviar).not.toHaveBeenCalled()
  })

  it('envio falho libera o aviso', async () => {
    const d = deps(2400, { enviar: vi.fn().mockResolvedValue(false) })
    await verificarAvisosFranquia('c1', d, now)
    expect(d.liberarAviso).toHaveBeenCalledWith('c1', mesDe(now), 80)
  })

  it('franquia 0: não consulta consumo nem reserva', async () => {
    const d = deps(2400, { franquiaCentavos: vi.fn().mockResolvedValue(0) })
    await verificarAvisosFranquia('c1', d, now)
    expect(d.consumo).not.toHaveBeenCalled()
    expect(d.reservarAviso).not.toHaveBeenCalled()
  })

  it('consumo lançando não propaga', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps(2400, { consumo: vi.fn().mockRejectedValue(new Error('x')) })
    await expect(verificarAvisosFranquia('c1', d, now)).resolves.toBeUndefined()
  })

  it('sem e-mails do Dono: não envia, loga sem dado pessoal e mantém a reserva', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const d = deps(2400, { destinatarios: vi.fn().mockResolvedValue({ clinica: 'Clínica X', emails: [] }) })
    await verificarAvisosFranquia('c1', d, now)
    expect(d.enviar).not.toHaveBeenCalled()
    expect(d.liberarAviso).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith('[ia/avisos] clínica sem e-mail do Dono; aviso de 80% não enviado')
    warn.mockRestore()
  })

  it('destinatários lançando: libera a reserva', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps(2400, { destinatarios: vi.fn().mockRejectedValue(new Error('x')) })
    await verificarAvisosFranquia('c1', d, now)
    expect(d.liberarAviso).toHaveBeenCalledWith('c1', mesDe(now), 80)
  })

  it('e-mail desligado: não lê nada nem reserva, e avisa no log uma vez só', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const d = deps(3300, { emailAtivo: false })
    await verificarAvisosFranquia('c1', d, now)
    await verificarAvisosFranquia('c1', d, now)
    expect(d.franquiaCentavos).not.toHaveBeenCalled()
    expect(d.reservarAviso).not.toHaveBeenCalled()
    expect(d.enviar).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledWith('[ia/avisos] RESEND_API_KEY ausente: avisos da franquia por e-mail desligados')
    warn.mockRestore()
  })

  it('consumo recebe o início do mês', async () => {
    const d = deps(2400)
    await verificarAvisosFranquia('c1', d, now)
    expect(d.consumo).toHaveBeenCalledWith('c1', monthStartIso(now))
  })
})

describe('textoAviso', () => {
  it('110 cita a clínica e o link das mensagens', () => {
    const t = textoAviso(110, 'Clínica X', 'https://app')
    expect(t.texto).toContain('https://app/mensagens')
    expect(t.texto).toContain('Clínica X')
  })
})
