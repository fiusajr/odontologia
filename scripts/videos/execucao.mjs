// Planejamento e resumo de uma rodada do npm run videos (puras; testadas em tests/videos/execucao.test.ts).

export const MODOS = ['deitado', 'em-pe']
const SERIES = ['A', 'B']

/** Argumentos do npm run videos: ids soltos, --modo= e --serie=. */
export function lerArgumentos(argv) {
  const r = { ids: [], modo: null, serie: null }
  for (const a of argv) {
    if (a.startsWith('--modo=')) r.modo = a.slice(7)
    else if (a.startsWith('--serie=')) r.serie = a.slice(8)
    else if (a.startsWith('--')) throw new Error(`opção desconhecida: ${a}`)
    else r.ids.push(a)
  }
  if (r.modo !== null && !MODOS.includes(r.modo)) throw new Error('--modo deve ser deitado ou em-pe')
  if (r.serie !== null && !SERIES.includes(r.serie)) throw new Error('--serie deve ser A ou B')
  return r
}

/**
 * Passadas (roteiro × modo) na ordem dos roteiros; reseta a demo antes de toda passada que altera dados.
 * `modos` null = todos os que cada roteiro tem (campo `modos`; padrão os dois).
 * @param {{ id: string, alteraDados?: boolean, serie?: string, modos?: string[] }[]} roteiros
 * @param {string[]} ids
 * @param {string[] | null} modos
 * @param {{ serie?: string | null }} [opcoes]
 * @returns {{ id: string, modo: string, resetarDemo: boolean }[]}
 */
export function planoExecucao(roteiros, ids, modos, { serie = null } = {}) {
  const conhecidos = new Set(roteiros.map((r) => r.id))
  for (const id of ids) if (!conhecidos.has(id)) throw new Error(`roteiro desconhecido: ${id}`)
  const escolhidos = roteiros.filter((r) => (!ids.length || ids.includes(r.id)) && (!serie || (r.serie ?? 'A') === serie))
  const plano = escolhidos.flatMap((r) => {
    const tem = r.modos ?? MODOS
    const quer = modos ?? tem
    for (const m of quer) if (ids.includes(r.id) && !tem.includes(m)) throw new Error(`${r.id} não tem a versão ${m}`)
    return quer.filter((m) => tem.includes(m)).map((modo) => ({ id: r.id, modo, resetarDemo: Boolean(r.alteraDados) }))
  })
  if (!plano.length) throw new Error('nenhum vídeo para gravar com essas opções')
  return plano
}

export function resumirExecucao(resultados) {
  const falhas = resultados.filter((r) => r.erro)
  const linhas = [`${resultados.length - falhas.length} vídeos ok, ${falhas.length} falharam`]
  for (const f of falhas) linhas.push(`- ${f.id} (${f.modo}): ${f.erro}`)
  return { texto: linhas.join('\n'), falhou: falhas.length > 0 }
}

/** Variáveis de ambiente (campo `exige` dos roteiros do plano) que estão vazias, sem repetir. */
export function variaveisFaltando(roteiros, plano, env) {
  const ids = new Set(plano.map((p) => p.id))
  const exigidas = roteiros.filter((r) => ids.has(r.id)).flatMap((r) => r.exige ?? [])
  return [...new Set(exigidas)].filter((v) => !env[v])
}
