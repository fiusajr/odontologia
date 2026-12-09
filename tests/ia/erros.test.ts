import { describe, expect, it } from 'vitest'
import { aiErrorResponse, NO_KEY_ERROR, respostaSemIa } from '@/lib/ia/erros'

describe('aiErrorResponse', () => {
  it('mapeia cada tipo para status e mensagem', () => {
    expect(aiErrorResponse('invalid_key')).toEqual({ status: 422, error: 'A chave da OpenAI foi recusada. Confira em Configurações.' })
    expect(aiErrorResponse('rate_limited')).toEqual({ status: 429, error: 'A conta da OpenAI atingiu o limite. Tente mais tarde.' })
    for (const k of ['unavailable', 'timeout', 'bad_output'] as const) {
      expect(aiErrorResponse(k)).toEqual({ status: 503, error: 'Não foi possível organizar agora. Tente de novo.' })
    }
  })

  it('erro de chave ausente', () => {
    expect(NO_KEY_ERROR).toEqual({ status: 409, error: 'A IA não está incluída no seu plano. Cadastre sua chave da OpenAI em Configurações → Inteligência artificial.' })
  })

  it('respostaSemIa', () => {
    expect(respostaSemIa('franquia_esgotada')).toEqual({
      status: 409,
      body: {
        error: 'A IA incluída no plano acabou este mês. Ela volta no dia 1º, ou cadastre sua chave da OpenAI em Configurações → Inteligência artificial.',
        motivo: 'franquia_esgotada',
      },
    })
    expect(respostaSemIa('sem_ia')).toEqual({ status: 409, body: { error: NO_KEY_ERROR.error, motivo: 'sem_ia' } })
  })
})
