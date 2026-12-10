import type { AiFonte } from './franquia'

export type AiErrorKind = 'invalid_key' | 'rate_limited' | 'unavailable' | 'timeout' | 'bad_output'

export class AiError extends Error {
  kind: AiErrorKind
  constructor(kind: AiErrorKind) {
    super(kind)
    this.name = 'AiError'
    this.kind = kind
  }
}

const GENERIC = 'Não foi possível organizar agora. Tente de novo.'
export const IA_INDISPONIVEL = 'A IA está indisponível no momento. Tente de novo em alguns minutos.'

/**
 * Status e texto de uma falha da IA conforme a fonte. Com a chave da plataforma a clínica não
 * tem chave nem conta na OpenAI: a falha é nossa, então a mensagem não fala de chave e vai ao log.
 */
export function respostaErroIa(kind: AiErrorKind, fonte: AiFonte): { status: number; error: string } {
  if (fonte === 'plataforma') {
    console.error('[ia] chave da plataforma falhou:', kind)
    return { status: 503, error: IA_INDISPONIVEL }
  }
  switch (kind) {
    case 'invalid_key':
      return {
        status: 422,
        error: 'A chave da OpenAI foi recusada. Confira a chave ou remova-a em Configurações → Inteligência artificial para voltar à IA incluída no plano.',
      }
    case 'rate_limited':
      return { status: 429, error: 'A conta da OpenAI atingiu o limite. Tente mais tarde.' }
    default:
      return { status: 503, error: GENERIC }
  }
}

/** Para o catch das rotas: falha da IA vira resposta conforme a fonte; outro erro segue adiante. */
export function falhaDaIa(e: unknown, fonte: AiFonte): { status: number; body: { error: string } } {
  if (!(e instanceof AiError)) throw e
  const r = respostaErroIa(e.kind, fonte)
  return { status: r.status, body: { error: r.error } }
}

export const NO_KEY_ERROR = {
  status: 409,
  error: 'A IA não está incluída no seu plano. Cadastre sua chave da OpenAI em Configurações → Inteligência artificial.',
}

export const FRANQUIA_ESGOTADA_ERROR = {
  status: 409,
  error: 'A IA incluída no plano acabou este mês. Ela volta no dia 1º, ou cadastre sua chave da OpenAI em Configurações → Inteligência artificial.',
}

export function respostaSemIa(motivo: 'sem_ia' | 'franquia_esgotada'): { status: number; body: { error: string; motivo: string } } {
  const e = motivo === 'franquia_esgotada' ? FRANQUIA_ESGOTADA_ERROR : NO_KEY_ERROR
  return { status: e.status, body: { error: e.error, motivo } }
}
