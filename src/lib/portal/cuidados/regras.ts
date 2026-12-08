import { semAcento } from '@/lib/busca/texto'

export type GuiaCuidado = {
  id: string
  titulo: string
  palavras_chave: string[]
  exclusoes: string[]
  corpo: string
  ativo: boolean
}

function palavras(s: string): string[] {
  return semAcento(s).split(/[^a-z0-9]+/).filter(Boolean)
}

/** As palavras do termo aparecem em sequência (e inteiras) nas palavras do texto. */
function termoCasa(texto: string[], termo: string): boolean {
  const alvo = palavras(termo)
  if (alvo.length === 0) return false
  for (let i = 0; i + alvo.length <= texto.length; i++) {
    if (alvo.every((p, j) => texto[i + j] === p)) return true
  }
  return false
}

export function casaGuia(procedimento: string, guia: GuiaCuidado): boolean {
  if (!guia.ativo) return false
  const texto = palavras(procedimento)
  if (guia.exclusoes.some((t) => termoCasa(texto, t))) return false
  return guia.palavras_chave.some((t) => termoCasa(texto, t))
}

/** Um item por guia (na ordem dos guias), só os que casam com algum tratamento. */
export function acharGuias(
  tratamentos: { id: string; procedure: string }[],
  guias: GuiaCuidado[],
): { guia: GuiaCuidado; treatment_ids: string[] }[] {
  const out: { guia: GuiaCuidado; treatment_ids: string[] }[] = []
  for (const guia of guias) {
    const ids = tratamentos.filter((t) => casaGuia(t.procedure, guia)).map((t) => t.id)
    if (ids.length > 0) out.push({ guia, treatment_ids: ids })
  }
  return out
}

function termos(v: unknown, max: number): string[] | null {
  const lista = typeof v === 'string' ? v.split(',') : v === undefined || v === null ? [] : v
  if (!Array.isArray(lista) || !lista.every((x) => typeof x === 'string')) return null
  const limpos = [...new Set((lista as string[]).map((x) => x.trim()).filter(Boolean))]
  if (limpos.length > max || limpos.some((x) => x.length > 40)) return null
  return limpos
}

export function validarGuia(
  raw: unknown,
): { ok: true; guia: Omit<GuiaCuidado, 'id'> } | { ok: false; error: string } {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const titulo = typeof o.titulo === 'string' ? o.titulo.trim() : ''
  if (titulo.length < 1 || titulo.length > 60) return { ok: false, error: 'Informe o título.' }
  const palavras_chave = termos(o.palavras_chave, 20)
  if (!palavras_chave || palavras_chave.length < 1) return { ok: false, error: 'Informe ao menos uma palavra-chave.' }
  const exclusoes = termos(o.exclusoes, 20)
  if (!exclusoes) return { ok: false, error: 'Exclusões inválidas.' }
  if (typeof o.corpo !== 'string' || o.corpo.trim().length < 1 || o.corpo.length > 4000) {
    return { ok: false, error: 'Texto dos cuidados vazio ou muito longo.' }
  }
  if (o.ativo !== undefined && typeof o.ativo !== 'boolean') return { ok: false, error: 'Situação inválida.' }
  return { ok: true, guia: { titulo, palavras_chave, exclusoes, corpo: o.corpo, ativo: o.ativo ?? true } }
}
