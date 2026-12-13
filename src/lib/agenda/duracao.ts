const DURACOES = [15, 30, 45, 60, 75, 90, 120, 150, 180]

function emMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Horário 'HH:MM' + minutos. Passa de 24h sem virar o dia (ex.: '24:15'), como antes. */
export function somarMinutos(hhmm: string, min: number): string {
  const total = emMinutos(hhmm) + min
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Minutos de `inicio` até `fim` ('HH:MM'); 0 se o fim não vem depois do início. */
export function minutosEntre(inicio: string, fim: string): number {
  return Math.max(0, emMinutos(fim) - emMinutos(inicio))
}

/** Como o fim acompanha o início: a duração a manter e o fim escolhido à mão, se houver. */
export type RegraFim = { duracao: number; fimManual: string | null }

/**
 * Fim ao remarcar o início. O fim escolhido à mão fica, se vier depois do novo início; senão mantém a
 * duração (30 min se não havia), sem passar das 23:59. A duração vem da regra, e não do fim na tela,
 * porque o relógio avisa a cada clique (hora e depois minuto).
 */
export function fimAoMudarInicio(novoInicio: string, { duracao, fimManual }: RegraFim): string {
  if (fimManual && minutosEntre(novoInicio, fimManual) > 0) return fimManual
  const novo = somarMinutos(novoInicio, duracao || 30)
  return novo > '23:59' ? '23:59' : novo
}

/** Regra depois de escolher o fim à mão. */
export function regraAoMudarFim(regra: RegraFim, inicio: string, fim: string): RegraFim {
  return { duracao: minutosEntre(inicio, fim) || regra.duracao, fimManual: fim }
}

/** Regra ao abrir o relógio do início: com fim à mão, a duração a manter é a que está na tela. */
export function regraAoAbrirInicio(regra: RegraFim, inicio: string, fim: string): RegraFim {
  if (!regra.fimManual) return regra
  if (fim !== regra.fimManual) return { ...regra, fimManual: null }
  return regraAoMudarFim(regra, inicio, fim)
}

/** 15 → '15 min', 60 → '1h', 75 → '1h15'; 0 → '—'. */
export function rotuloDuracao(min: number): string {
  if (min <= 0) return '—'
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

/**
 * Durações oferecidas no campo, incluindo a atual quando ela não é uma das padrão.
 * `maximo` (minutos até a meia-noite) tira as que passariam do dia; a atual sempre fica.
 */
export function opcoesDuracao(atual: number, maximo = Infinity): number[] {
  const lista = DURACOES.filter((d) => d <= maximo)
  if (atual <= 0 || lista.includes(atual)) return lista
  return [...lista, atual].sort((a, b) => a - b)
}

/** Minutos de `inicio` ('HH:MM') até a meia-noite. */
export function minutosAteMeiaNoite(inicio: string): number {
  return Math.max(0, 24 * 60 - emMinutos(inicio))
}
