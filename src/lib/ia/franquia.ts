import { PRICES_USD } from './modelos'
import { todayYmd } from '@/lib/messaging/time'

const TZ = 'America/Sao_Paulo'

export type UsoIa = 'consultorio' | 'whatsapp'
export type AiFonte = 'propria' | 'plataforma'
export type Marco = 80 | 100 | 110
export type ConsumoModelo = { model: string; audio_seconds: number; input_tokens: number; output_tokens: number }

/** Custo mÃ©dio provisÃ³rio de uma evoluÃ§Ã£o, em US$ (do spec). */
export const CUSTO_EVOLUCAO_USD = 0.008

const COTACAO_PADRAO = 6

export function cotacaoDolar(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.IA_COTACAO_DOLAR)
  return Number.isFinite(n) && n > 0 ? n : COTACAO_PADRAO
}

/** Custo em centavos de R$, com a mesma conta de summarizeUsage, arredondado para cima. */
export function custoCentavos(linhas: ConsumoModelo[], cotacao: number): number {
  let usd = 0
  for (const l of linhas) {
    usd += (l.audio_seconds / 60) * PRICES_USD.transcribePerMinute
    const p = PRICES_USD.text[l.model]
    if (p) usd += (l.input_tokens * p.input + l.output_tokens * p.output) / 1_000_000
  }
  // arredonda o ruído de ponto flutuante antes do teto, para nunca somar um centavo a mais
  return Math.ceil(Math.round(usd * cotacao * 100 * 1e6) / 1e6)
}

export function limiteCentavos(franquiaCentavos: number, uso: UsoIa): number {
  return uso === 'whatsapp' ? Math.floor(franquiaCentavos * 1.1) : franquiaCentavos
}

export function marcosAtingidos(usadoCentavos: number, franquiaCentavos: number): Marco[] {
  if (franquiaCentavos <= 0) return []
  const marcos: Marco[] = [80, 100, 110]
  return marcos.filter((m) => usadoCentavos * 100 >= franquiaCentavos * m)
}

export function percentualUsado(usadoCentavos: number, franquiaCentavos: number): number {
  if (franquiaCentavos <= 0) return 0
  return Math.min(110, Math.floor((usadoCentavos * 100) / franquiaCentavos))
}

export function evolucoesRestantes(usadoCentavos: number, franquiaCentavos: number, cotacao: number): number {
  const restante = Math.max(0, franquiaCentavos - usadoCentavos)
  return Math.floor(restante / (CUSTO_EVOLUCAO_USD * cotacao * 100))
}

/** 'YYYY-MM' do mÃªs civil em America/Sao_Paulo. */
export function mesDe(now: Date): string {
  return todayYmd(now, TZ).slice(0, 7)
}
