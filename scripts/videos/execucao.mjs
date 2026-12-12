// Planejamento e resumo de uma rodada do npm run videos (puras; testadas em tests/videos/execucao.test.ts).

/** Passadas (roteiro × modo) na ordem dos roteiros; reseta a demo antes de toda passada que altera dados. */
export function planoExecucao(roteiros, ids, modos) {
  const conhecidos = new Set(roteiros.map((r) => r.id))
  for (const id of ids) if (!conhecidos.has(id)) throw new Error(`roteiro desconhecido: ${id}`)
  const escolhidos = ids.length ? roteiros.filter((r) => ids.includes(r.id)) : roteiros
  return escolhidos.flatMap((r) => modos.map((modo) => ({ id: r.id, modo, resetarDemo: Boolean(r.alteraDados) })))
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
