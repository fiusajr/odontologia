/**
 * Passos da tela pública /a/[token] (TelaAvaliacao) e para onde cada resposta
 * das rotas leva. Puro, para poder testar sem navegador.
 */
export type Etapa = 'nota' | 'comentario' | 'obrigadoBaixa' | 'obrigadoAlta' | 'jaRespondida' | 'indisponivel'

/** Depois de POST nota. null = erro (fica na nota para tentar de novo). */
export function etapaAposNota(status: number, baixa: boolean): Etapa | null {
  if (status === 200) return baixa ? 'comentario' : 'obrigadoAlta'
  if (status === 409) return 'jaRespondida'
  if (status === 404) return 'indisponivel' // link vencido ou inexistente
  return null
}

/** Depois de POST comentario. null = erro (mostra a mensagem e fica no comentário). */
export function etapaAposComentario(status: number): Etapa | null {
  if (status === 200 || status === 409) return 'obrigadoBaixa'
  if (status === 404) return 'indisponivel'
  return null
}
