import type { ProcedimentoParticular } from './tipos'

export const CATEGORIAS: readonly string[] = [
  'Clínico geral',
  'Dentística',
  'Endodontia',
  'Periodontia',
  'Cirurgia',
  'Prótese',
  'Implantodontia',
  'Ortodontia',
  'Odontopediatria',
]

const OUTROS = 'Outros'
const cmp = (a: string, b: string) => a.localeCompare(b, 'pt-BR')

export function agruparPorCategoria(
  itens: ProcedimentoParticular[],
): { categoria: string; itens: ProcedimentoParticular[] }[] {
  const mapa = new Map<string, ProcedimentoParticular[]>()
  for (const it of itens) {
    const chave = it.category ?? OUTROS
    const lista = mapa.get(chave)
    if (lista) lista.push(it)
    else mapa.set(chave, [it])
  }
  const conhecidas = CATEGORIAS.filter((c) => mapa.has(c))
  const desconhecidas = [...mapa.keys()].filter((c) => c !== OUTROS && !CATEGORIAS.includes(c)).sort(cmp)
  const ordem = [...conhecidas, ...desconhecidas, ...(mapa.has(OUTROS) ? [OUTROS] : [])]
  return ordem.map((categoria) => ({
    categoria,
    itens: mapa.get(categoria)!.slice().sort((a, b) => cmp(a.name, b.name)),
  }))
}

export function resumoValores(itens: ProcedimentoParticular[]): { comValor: number; total: number } {
  const ativos = itens.filter((i) => i.active)
  return { comValor: ativos.filter((i) => i.value !== null).length, total: ativos.length }
}
