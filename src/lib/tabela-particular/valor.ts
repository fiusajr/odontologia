/** Maior valor que cabe em NUMERIC(10,2). */
export const VALOR_MAXIMO = 99999999.99

/**
 * Vazio vira null; aceita "R$", ponto de milhar e vírgula decimal ("1.500,00" → 1500).
 * Sem vírgula, ponto seguido de grupos de 3 dígitos é milhar ("1.500" → 1500); senão é decimal
 * ("150.5" → 150.5). Texto que não é número, ou acima do
 * máximo do banco, vira undefined (erro de campo).
 */
export function lerValor(txt: string): number | null | undefined {
  let t = txt.trim().replace(/^R\$\s*/i, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  if (t === '') return null
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined
  const n = parseFloat(t)
  if (!Number.isFinite(n) || n > VALOR_MAXIMO) return undefined
  return n
}
