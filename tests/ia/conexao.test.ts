import { describe, it, expect, vi } from 'vitest'
import { saveAiConnection, obterIa, getAiView, setVozComando, type AiDeps } from '@/lib/ia/conexao'
import { PRICES_USD, TEXT_MODELS } from '@/lib/ia/modelos'
import { AiError } from '@/lib/ia/erros'
import type { AiClient } from '@/lib/ia/openai'

const SECRET = 'sk-test-SEGREDO-abcd'

function makeDeps(over: Partial<AiDeps> = {}, stored: Awaited<ReturnType<AiDeps['getStored']>> = null) {
  const client = { transcribe: vi.fn(), organize: vi.fn(), testKey: vi.fn().mockResolvedValue(undefined) } as unknown as AiClient
  const deps: AiDeps = {
    getStored: vi.fn().mockResolvedValue(stored),
    save: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    setVoice: vi.fn().mockResolvedValue(undefined),
    listUsage: vi.fn().mockResolvedValue([]),
    makeClient: vi.fn().mockReturnValue(client),
    franquiaCentavos: vi.fn().mockResolvedValue(3000),
    consumoPlataforma: vi.fn().mockResolvedValue([]),
    platformKey: 'sk-plat',
    cotacao: 6,
    ...over,
  }
  return { deps, client }
}

describe('saveAiConnection', () => {
  it('chave inválida não grava', async () => {
    const { deps, client } = makeDeps()
    ;(client.testKey as ReturnType<typeof vi.fn>).mockRejectedValue(new AiError('invalid_key'))
    const r = await saveAiConnection('c1', { apiKey: SECRET }, deps)
    expect(r).toEqual({ ok: false, status: 422, error: 'Chave inválida' })
    expect(deps.save).not.toHaveBeenCalled()
  })

  it('outro erro vira a resposta da chave própria', async () => {
    const { deps, client } = makeDeps()
    ;(client.testKey as ReturnType<typeof vi.fn>).mockRejectedValue(new AiError('rate_limited'))
    const r = await saveAiConnection('c1', { apiKey: SECRET }, deps)
    expect(r).toMatchObject({ ok: false, status: 429 })
    expect(deps.save).not.toHaveBeenCalled()
  })

  it('chave válida grava os 4 últimos', async () => {
    const { deps } = makeDeps()
    const r = await saveAiConnection('c1', { apiKey: `  ${SECRET}  `, modelTier: 'caprichado' }, deps)
    expect(r).toEqual({ ok: true })
    expect(deps.save).toHaveBeenCalledWith(expect.objectContaining({
      clinic_id: 'c1', api_key: SECRET, api_key_last4: 'abcd', model_tier: 'caprichado',
    }))
  })

  it('troca só de modelo sem conexão → 422', async () => {
    const { deps } = makeDeps()
    const r = await saveAiConnection('c1', { modelTier: 'caprichado' }, deps)
    expect(r).toEqual({ ok: false, status: 422, error: 'Informe a chave da OpenAI' })
    expect(deps.save).not.toHaveBeenCalled()
  })

  it('troca só de modelo com conexão mantém a chave e não testa', async () => {
    const { deps } = makeDeps({}, { api_key: SECRET, api_key_last4: 'abcd', model_tier: 'economico', voice_commands: false })
    const r = await saveAiConnection('c1', { apiKey: '  ', modelTier: 'caprichado' }, deps)
    expect(r).toEqual({ ok: true })
    expect(deps.makeClient).not.toHaveBeenCalled()
    expect(deps.save).toHaveBeenCalledWith(expect.objectContaining({ api_key: SECRET, api_key_last4: 'abcd', model_tier: 'caprichado' }))
  })

  it('modelo inválido → 422', async () => {
    const { deps } = makeDeps()
    const r = await saveAiConnection('c1', { apiKey: SECRET, modelTier: 'turbo' }, deps)
    expect(r).toEqual({ ok: false, status: 422, error: 'Modelo inválido' })
    expect(deps.save).not.toHaveBeenCalled()
  })
})

describe('getAiView', () => {
  it('não expõe a chave', async () => {
    const { deps } = makeDeps({}, { api_key: SECRET, api_key_last4: 'abcd', model_tier: 'economico', voice_commands: true })
    const view = await getAiView('c1', deps, new Date('2026-11-15T12:00:00Z'))
    expect(JSON.stringify(view)).not.toContain(SECRET)
    expect(view).toMatchObject({ conectado: true, last4: 'abcd', modelTier: 'economico', vozComando: true })
    expect(deps.listUsage).toHaveBeenCalledWith('c1', '2026-11-01T03:00:00.000Z')
  })
  it('custo estimado: só as linhas da chave própria; sem chave própria, zero', async () => {
    const linha = { kind: 'evolucao' as const, model: 'gpt-6-luna', audio_seconds: null, input_tokens: 1_000_000, output_tokens: 0, ok: true }
    const rows = [{ ...linha, fonte: 'propria' as const }, { ...linha, fonte: 'plataforma' as const }]
    const propria = makeDeps({ listUsage: vi.fn().mockResolvedValue(rows) }, { api_key: SECRET, api_key_last4: 'abcd', model_tier: 'economico', voice_commands: false })
    const v1 = await getAiView('c1', propria.deps, AGORA)
    expect(v1.usoMes.estimatedUsd).toBeCloseTo(0.1)
    expect(v1.usoMes.evolucoes).toBe(2)
    const plataforma = makeDeps({ listUsage: vi.fn().mockResolvedValue(rows) }, SEM_CHAVE)
    const v2 = await getAiView('c1', plataforma.deps, AGORA)
    expect(v2.usoMes.estimatedUsd).toBe(0)
    expect(v2.usoMes.evolucoes).toBe(2)
  })
  it('sem conexão e sem franquia', async () => {
    const { deps } = makeDeps({ franquiaCentavos: vi.fn().mockResolvedValue(0) })
    const view = await getAiView('c1', deps, new Date())
    expect(view).toMatchObject({ conectado: false, last4: null, modelTier: 'economico', vozComando: false })
  })
})

describe('setVozComando', () => {
  const conectado = { api_key: SECRET, api_key_last4: 'abcd', model_tier: 'economico' as const, voice_commands: false }
  it('valor não booleano → 422', async () => {
    const { deps } = makeDeps({}, conectado)
    expect(await setVozComando('c1', 'sim', deps)).toEqual({ ok: false, status: 422, error: 'Valor inválido' })
    expect(deps.setVoice).not.toHaveBeenCalled()
  })
  it('ligar sem conexão → 409', async () => {
    const { deps } = makeDeps({ franquiaCentavos: vi.fn().mockResolvedValue(0) })
    expect(await setVozComando('c1', true, deps)).toEqual({
      ok: false, status: 409, error: 'Conecte a IA antes de ativar o comando de voz',
    })
    expect(deps.setVoice).not.toHaveBeenCalled()
  })
  it('ligar com conexão grava', async () => {
    const { deps } = makeDeps({}, conectado)
    expect(await setVozComando('c1', true, deps)).toEqual({ ok: true })
    expect(deps.setVoice).toHaveBeenCalledWith('c1', true)
  })
  it('desligar sem conexão é no-op ok', async () => {
    const { deps } = makeDeps()
    expect(await setVozComando('c1', false, deps)).toEqual({ ok: true })
    expect(deps.setVoice).not.toHaveBeenCalled()
  })
})

// consumo sintético: transcrição pura. US$/min * 6 * 100 centavos por minuto -> ajusta os segundos ao alvo
function consumoDe(centavos: number) {
  const porMinuto = PRICES_USD.transcribePerMinute * 6 * 100
  return [{ model: 'whisper', audio_seconds: (centavos / porMinuto) * 60, input_tokens: 0, output_tokens: 0 }]
}
const SEM_CHAVE = { api_key: null, api_key_last4: null, model_tier: 'caprichado' as const, voice_commands: true }
const AGORA = new Date('2026-11-15T12:00:00Z')

describe('obterIa', () => {
  it('chave própria: fonte propria, modelo do tier, sem consultar franquia', async () => {
    const { deps, client } = makeDeps({}, { api_key: SECRET, api_key_last4: 'abcd', model_tier: 'caprichado', voice_commands: false })
    const r = await obterIa('c1', deps, 'consultorio', AGORA)
    expect(r).toEqual({ ok: true, client, model: TEXT_MODELS.caprichado, fonte: 'propria' })
    expect(deps.makeClient).toHaveBeenCalledWith(SECRET)
    expect(deps.consumoPlataforma).not.toHaveBeenCalled()
  })
  it('linha sem chave (só voz) usa a plataforma', async () => {
    const { deps } = makeDeps({}, SEM_CHAVE)
    const r = await obterIa('c1', deps, 'consultorio', AGORA)
    expect(r).toMatchObject({ ok: true, fonte: 'plataforma', model: TEXT_MODELS.economico })
    expect(deps.makeClient).toHaveBeenCalledWith('sk-plat')
  })
  it('sem plataforma → sem_ia', async () => {
    const { deps } = makeDeps({ platformKey: null })
    expect(await obterIa('c1', deps, 'consultorio', AGORA)).toEqual({ ok: false, motivo: 'sem_ia' })
  })
  it('franquia 0 → sem_ia', async () => {
    const { deps } = makeDeps({ franquiaCentavos: vi.fn().mockResolvedValue(0) })
    expect(await obterIa('c1', deps, 'consultorio', AGORA)).toEqual({ ok: false, motivo: 'sem_ia' })
  })
  it('consumo 2999 → plataforma economico', async () => {
    const { deps } = makeDeps({ consumoPlataforma: vi.fn().mockResolvedValue(consumoDe(2999)) })
    const r = await obterIa('c1', deps, 'consultorio', AGORA)
    expect(r).toMatchObject({ ok: true, fonte: 'plataforma', model: TEXT_MODELS.economico })
    expect(deps.makeClient).toHaveBeenCalledWith('sk-plat')
  })
  it('consumo 3000: consultório esgotado, whatsapp segue; 3300 whatsapp esgotado', async () => {
    const { deps } = makeDeps({ consumoPlataforma: vi.fn().mockResolvedValue(consumoDe(3000)) })
    expect(await obterIa('c1', deps, 'consultorio', AGORA)).toEqual({ ok: false, motivo: 'franquia_esgotada' })
    expect(await obterIa('c1', deps, 'whatsapp', AGORA)).toMatchObject({ ok: true, fonte: 'plataforma' })
    const { deps: d2 } = makeDeps({ consumoPlataforma: vi.fn().mockResolvedValue(consumoDe(3300)) })
    expect(await obterIa('c1', d2, 'whatsapp', AGORA)).toEqual({ ok: false, motivo: 'franquia_esgotada' })
  })
  it('consulta o consumo desde o início do mês', async () => {
    const { deps } = makeDeps()
    await obterIa('c1', deps, 'consultorio', AGORA)
    expect(deps.consumoPlataforma).toHaveBeenCalledWith('c1', '2026-11-01T03:00:00.000Z')
  })
})

describe('getAiView com franquia', () => {
  const view = (centavos: number, over: Partial<AiDeps> = {}, stored: Parameters<typeof makeDeps>[1] = SEM_CHAVE) => {
    const { deps } = makeDeps({ consumoPlataforma: vi.fn().mockResolvedValue(consumoDe(centavos)), ...over }, stored)
    return getAiView('c1', deps, AGORA)
  }
  it('chave própria: franquia null', async () => {
    const v = await view(0, {}, { api_key: SECRET, api_key_last4: 'abcd', model_tier: 'economico', voice_commands: false })
    expect(v).toMatchObject({ chavePropria: true, conectado: true, franquia: null })
  })
  it('80%', async () => {
    const v = await view(2400)
    expect(v).toMatchObject({ chavePropria: false, conectado: true, last4: null })
    expect(v.franquia).toMatchObject({ incluida: true, percentual: 80, evolucoesRestantes: 125, esgotada: false, agenteParado: false })
  })
  it('100%: esgotada, agente ainda roda', async () => {
    const v = await view(3000)
    expect(v.conectado).toBe(true)
    expect(v.franquia).toMatchObject({ esgotada: true, agenteParado: false })
  })
  it('110%: agente parado', async () => {
    expect((await view(3300)).franquia).toMatchObject({ esgotada: true, agenteParado: true })
  })
  it('franquia 0', async () => {
    const v = await view(0, { franquiaCentavos: vi.fn().mockResolvedValue(0) })
    expect(v.conectado).toBe(false)
    expect(v.franquia).toMatchObject({ incluida: false })
  })
})

describe('setVozComando com franquia', () => {
  it('ligar sem chave com franquia incluída grava, mesmo esgotada', async () => {
    const { deps } = makeDeps({ consumoPlataforma: vi.fn().mockResolvedValue(consumoDe(3000)) })
    expect(await setVozComando('c1', true, deps)).toEqual({ ok: true })
    expect(deps.setVoice).toHaveBeenCalledWith('c1', true)
  })
  it('ligar sem chave e sem franquia → 409', async () => {
    const { deps } = makeDeps({ franquiaCentavos: vi.fn().mockResolvedValue(0) })
    expect(await setVozComando('c1', true, deps)).toMatchObject({ ok: false, status: 409 })
    expect(deps.setVoice).not.toHaveBeenCalled()
  })
})

describe('saveAiConnection com linha sem chave', () => {
  it('só troca de modelo exige a chave quando a linha não tem uma', async () => {
    const { deps } = makeDeps({}, SEM_CHAVE)
    expect(await saveAiConnection('c1', { modelTier: 'economico' }, deps)).toEqual({ ok: false, status: 422, error: 'Informe a chave da OpenAI' })
  })
})
