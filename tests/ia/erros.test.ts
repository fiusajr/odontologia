import { describe, expect, it, vi } from 'vitest'
import { AiError, falhaDaIa, IA_INDISPONIVEL, NO_KEY_ERROR, respostaErroIa, respostaSemIa } from '@/lib/ia/erros'

describe('respostaErroIa', () => {
  it('chave própria: cada tipo com status e mensagem', () => {
    expect(respostaErroIa('invalid_key', 'propria')).toEqual({
      status: 422,
      error: 'A chave da OpenAI foi recusada. Confira a chave ou remova-a em Configurações → Inteligência artificial para voltar à IA incluída no plano.',
    })
    expect(respostaErroIa('rate_limited', 'propria')).toEqual({ status: 429, error: 'A conta da OpenAI atingiu o limite. Tente mais tarde.' })
    for (const k of ['unavailable', 'timeout', 'bad_output'] as const) {
      expect(respostaErroIa(k, 'propria')).toEqual({ status: 503, error: 'Não foi possível organizar agora. Tente de novo.' })
    }
  })

  it('chave da plataforma: sempre 503 sem falar de chave, e loga o tipo', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const k of ['invalid_key', 'rate_limited', 'unavailable', 'timeout', 'bad_output'] as const) {
      const r = respostaErroIa(k, 'plataforma')
      expect(r).toEqual({ status: 503, error: 'A IA está indisponível no momento. Tente de novo em alguns minutos.' })
      expect(r.error).not.toMatch(/chave|conta da OpenAI/i)
      expect(err).toHaveBeenCalledWith('[ia] chave da plataforma falhou:', k)
    }
    err.mockRestore()
  })

  it('falhaDaIa: AiError vira resposta; outro erro é relançado', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(falhaDaIa(new AiError('invalid_key'), 'plataforma')).toEqual({ status: 503, body: { error: IA_INDISPONIVEL } })
    expect(falhaDaIa(new AiError('rate_limited'), 'propria')).toEqual({ status: 429, body: { error: 'A conta da OpenAI atingiu o limite. Tente mais tarde.' } })
    const boom = new Error('boom')
    expect(() => falhaDaIa(boom, 'propria')).toThrow(boom)
    err.mockRestore()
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
