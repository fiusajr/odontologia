import { describe, it, expect, vi, afterEach } from 'vitest'
import { cuidadosAte, pedirCuidados, resultadoNaTela, textoDoEnviado } from '@/lib/portal/cuidados/cliente'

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

describe('resultadoNaTela', () => {
  it('enviado', () => {
    expect(resultadoNaTela({ resultado: 'enviado' })).toEqual({ texto: 'Cuidados enviados.', erro: false, copiavel: null })
  })
  it('salvo sem WhatsApp oferece copiar o link', () => {
    expect(resultadoNaTela({ resultado: 'salvo_sem_whatsapp', aviso: 'A', link: 'L' })).toEqual({
      texto: 'A', erro: false, copiavel: { rotulo: 'Copiar link', texto: 'L' },
    })
  })
  it('sem acesso oferece copiar o texto dos cuidados', () => {
    expect(resultadoNaTela({ resultado: 'sem_acesso', titulo: 'T', corpo: 'C' })).toEqual({
      texto: 'Paciente sem acesso ao portal.', erro: false, copiavel: { rotulo: 'Copiar texto dos cuidados', texto: 'T\n\nC' },
    })
  })
  it('erro', () => {
    expect(resultadoNaTela({ error: 'falhou' })).toEqual({ texto: 'falhou', erro: true, copiavel: null })
  })
})

describe('textoDoEnviado (aviso do modo automático)', () => {
  const base = { patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }
  it('enviado', () => {
    expect(textoDoEnviado({ ...base, resultado: 'enviado' })).toBe('Cuidados de Extração enviados para Maria.')
  })
  it('salvo sem WhatsApp usa o aviso', () => {
    expect(textoDoEnviado({ ...base, resultado: 'salvo_sem_whatsapp', aviso: 'Cuidados salvos no portal, mas o WhatsApp não foi enviado.', link: 'L' }))
      .toBe('Cuidados salvos no portal, mas o WhatsApp não foi enviado.')
  })
  it('sem acesso', () => {
    expect(textoDoEnviado({ ...base, resultado: 'sem_acesso', titulo: 'Extração', corpo: 'C' }))
      .toBe('Maria não tem acesso ao portal; cuidados não enviados.')
  })
})

describe('cuidadosAte (espera curta pela resposta)', () => {
  afterEach(() => vi.useRealTimers())
  const corpo = { modo: 'aviso' as const, sugestoes: [] }
  it('resposta dentro do prazo', async () => {
    expect(await cuidadosAte(Promise.resolve(corpo), 3000)).toBe(corpo)
  })
  it('prazo esgotado devolve null', async () => {
    vi.useFakeTimers()
    const nunca = new Promise<typeof corpo>(() => {})
    const r = cuidadosAte(nunca, 3000)
    await vi.advanceTimersByTimeAsync(3000)
    expect(await r).toBeNull()
  })
  it('sem pedido devolve null', async () => {
    expect(await cuidadosAte(null, 3000)).toBeNull()
  })
})
