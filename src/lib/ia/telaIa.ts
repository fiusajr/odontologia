import type { AiView } from './conexao'

export type NivelFaixa = 'atencao' | 'esgotada' | 'agente'

/** Faixa de aviso da franquia da IA incluída; null quando não há nada a avisar. */
export function faixaFranquia(view: { chavePropria: boolean; franquia: AiView['franquia'] }): null | { nivel: NivelFaixa; texto: string } {
  const f = view.franquia
  if (view.chavePropria || !f || !f.incluida) return null
  if (f.agenteParado) return { nivel: 'agente', texto: 'A IA do plano acabou — o agente do WhatsApp está pausado até o dia 1º' }
  if (f.percentual >= 100) return { nivel: 'esgotada', texto: 'A IA incluída no plano acabou este mês — volta no dia 1º' }
  if (f.percentual >= 80) return { nivel: 'atencao', texto: `IA incluída no plano: ${f.percentual}% usada este mês` }
  return null
}

/** A tela abre o bloco da chave própria já aberto quando a IA do plano acabou: é o caminho para continuar. */
export function abrirChavePropria(view: { chavePropria: boolean; franquia: AiView['franquia'] }): boolean {
  return !view.chavePropria && !!view.franquia?.esgotada
}

/** Linha de uso da franquia na tela de IA (só porcentagem e equivalente, nunca R$). */
export function textoUsoFranquia(f: NonNullable<AiView['franquia']>): string {
  if (!f.incluida) return 'A IA não está incluída no seu plano.'
  if (f.esgotada || f.agenteParado) return 'Acabou este mês; volta no dia 1º. Para continuar agora, use sua própria chave abaixo.'
  return `${f.percentual}% usada · dá para cerca de ${f.evolucoesRestantes.toLocaleString('pt-BR')} evoluções ditadas`
}
