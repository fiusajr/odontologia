// Cálculos puros da montagem (testados em tests/videos/tempo.test.ts).

/**
 * Lista no formato concat do ffmpeg: cada quadro dura até o próximo; o último dura até `fim`.
 * O último arquivo se repete no final (o concat ignora a duração da última entrada).
 */
export function listaConcat(quadros, fim) {
  const linhas = quadros.map((q, k) => {
    const prox = k + 1 < quadros.length ? quadros[k + 1].t : fim
    return `file '${q.arq}'\nduration ${Math.max(prox - q.t, 0.001).toFixed(4)}`
  })
  return `${linhas.join('\n')}\nfile '${quadros.at(-1).arq}'\n`
}

/** Atraso de cada fala em ms em relação ao primeiro quadro; nunca negativo. */
export function atrasosFalas(cenas, inicioQuadros) {
  return cenas.map((c) => Math.max(0, Math.round((c.t - inicioQuadros) * 1000)))
}

/**
 * Filtro do ffmpeg. Entradas: 0 = quadros, 1..n = falas, n+1 = trilha. Saídas [v] e [a].
 * A trilha abaixa sozinha enquanto há voz (sidechain) e é somada à voz no fim.
 */
export function filtroMontagem({ largura, altura, falas, duracao, volumeMusica }) {
  const n = falas.length
  const partes = [`[0:v]fps=30,scale=${largura}:${altura},format=yuv420p[v]`]
  falas.forEach((ms, k) => partes.push(`[${k + 1}:a]adelay=${ms}:all=1[f${k}]`))
  partes.push(`${falas.map((_, k) => `[f${k}]`).join('')}amix=inputs=${n}:normalize=0,apad=whole_dur=${duracao},asplit[voz][lado]`)
  const fimFade = Math.max(0, Math.round((duracao - 3) * 100) / 100)
  partes.push(
    `[${n + 1}:a]atrim=0:${duracao},asetpts=N/SR/TB,volume=${volumeMusica},` +
      `afade=t=in:d=1.5,afade=t=out:st=${fimFade}:d=3[mus]`,
  )
  partes.push('[mus][lado]sidechaincompress=threshold=0.02:ratio=6:attack=80:release=700[musb]')
  partes.push('[voz][musb]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]')
  return partes.join(';')
}

/**
 * Tira da linha do tempo os trechos de espera (`cortes`, [{ini, fim}] no mesmo relógio dos quadros).
 * Tudo depois de um corte é puxado para trás. Dos quadros dentro de um corte fica só o último (o estado
 * da tela no fim da espera — o screencast só manda quadro quando a tela muda), posto no início do corte.
 */
export function aplicarCortes({ quadros, falas, fim, cortes }) {
  const ord = [...cortes].sort((a, b) => a.ini - b.ini)
  const novo = (t) => t - ord.reduce((s, k) => s + Math.max(0, Math.min(t, k.fim) - k.ini), 0)
  const dentro = (t) => ord.find((k) => t > k.ini && t < k.fim)
  const mantidos = quadros.filter((q, i) => {
    const k = dentro(q.t)
    if (!k) return true
    const prox = quadros[i + 1]
    return !prox || prox.t >= k.fim
  })
  return {
    quadros: mantidos.map((q) => ({ ...q, t: Math.round(novo(q.t) * 1e6) / 1e6 })),
    falas: falas.map((f) => ({ ...f, t: Math.round(novo(f.t) * 1e6) / 1e6 })),
    fim: Math.round(novo(fim) * 1e6) / 1e6,
  }
}
