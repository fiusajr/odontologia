import type { TratamentoPortal } from '@/lib/portal/repo'

export type EstadoDente = 'concluido' | 'andamento' | 'previsto'

function faixa(de: number, ate: number): number[] {
  const r: number[] = []
  const passo = de <= ate ? 1 : -1
  for (let n = de; n !== ate + passo; n += passo) r.push(n)
  return r
}

export const ARCADAS = {
  superior: [...faixa(18, 11), ...faixa(21, 28)],
  inferior: [...faixa(48, 41), ...faixa(31, 38)],
  leiteSuperior: [...faixa(55, 51), ...faixa(61, 65)],
  leiteInferior: [...faixa(85, 81), ...faixa(71, 75)],
}

const TODOS_FDI = new Set<number>([
  ...ARCADAS.superior,
  ...ARCADAS.inferior,
  ...ARCADAS.leiteSuperior,
  ...ARCADAS.leiteInferior,
])

export function ehDenteFDI(n: number): boolean {
  return TODOS_FDI.has(n)
}

export function ehDeLeite(n: number): boolean {
  const q = Math.floor(n / 10)
  return q >= 5 && q <= 8
}

export function estadoDoDente(status: TratamentoPortal['status'][]): EstadoDente | null {
  const validos = status.filter((s) => s !== 'cancelled')
  if (validos.length === 0) return null
  if (validos.includes('in_progress')) return 'andamento'
  if (validos.includes('planned')) return 'previsto'
  return 'concluido'
}

export interface SorrisoView {
  total: number
  concluidos: number
  emAndamento: number
  estados: Record<number, EstadoDente>
  porDente: Record<number, TratamentoPortal[]>
  mostrarLeite: boolean
}

const PESO: Record<TratamentoPortal['status'], number> = {
  in_progress: 0,
  planned: 1,
  completed: 2,
  cancelled: 3,
}

function comparar(a: TratamentoPortal, b: TratamentoPortal): number {
  if (PESO[a.status] !== PESO[b.status]) return PESO[a.status] - PESO[b.status]
  if (a.status === 'completed' && a.executado_em !== b.executado_em) {
    if (a.executado_em === null) return 1
    if (b.executado_em === null) return -1
    return a.executado_em < b.executado_em ? 1 : -1
  }
  const porProcedimento = a.procedure.localeCompare(b.procedure, 'pt-BR')
  if (porProcedimento !== 0) return porProcedimento
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

export function montarSorriso(t: TratamentoPortal[]): SorrisoView {
  const validos = t.filter((x) => x.status !== 'cancelled')
  const porDente: Record<number, TratamentoPortal[]> = {}
  for (const x of validos) {
    for (const d of x.dentes) {
      if (!ehDenteFDI(d)) continue
      ;(porDente[d] ??= []).push(x)
    }
  }
  const estados: Record<number, EstadoDente> = {}
  for (const k of Object.keys(porDente)) {
    const n = Number(k)
    porDente[n] = [...porDente[n]].sort(comparar)
    estados[n] = estadoDoDente(porDente[n].map((x) => x.status))!
  }
  return {
    total: validos.length,
    concluidos: validos.filter((x) => x.status === 'completed').length,
    emAndamento: validos.filter((x) => x.status === 'in_progress').length,
    estados,
    porDente,
    mostrarLeite: Object.keys(estados).some((k) => ehDeLeite(Number(k))),
  }
}

const TIPOS: Record<number, string> = {
  1: 'Incisivo central',
  2: 'Incisivo lateral',
  3: 'Canino',
  4: 'Primeiro pré-molar',
  5: 'Segundo pré-molar',
  6: 'Primeiro molar',
  7: 'Segundo molar',
  8: 'Dente do siso',
}

export function nomeDoDente(n: number): string {
  const q = Math.floor(n / 10)
  let u = n % 10
  // Na numeração de leite, 4 é o primeiro molar e 5 o segundo molar.
  if (ehDeLeite(n)) u = u === 4 ? 6 : u === 5 ? 7 : u
  const tipo = TIPOS[u] ?? 'Dente'
  const arcada = [1, 2, 5, 6].includes(q) ? 'de cima' : 'de baixo'
  const lado = [1, 4, 5, 8].includes(q) ? 'lado direito' : 'lado esquerdo'
  return `${tipo} ${arcada}, ${lado}`
}

function prefixo(n: number): string {
  return ehDeLeite(n) ? `Dente de leite ${n}` : `Dente ${n}`
}

export function tituloDoDente(n: number): string {
  return `${prefixo(n)} · ${nomeDoDente(n)}`
}

const ESTADO_TEXTO: Record<EstadoDente, string> = {
  concluido: 'concluído',
  andamento: 'em andamento',
  previsto: 'previsto',
}

export function rotuloAria(n: number, e: EstadoDente): string {
  const nome = nomeDoDente(n)
  return `${prefixo(n)}, ${nome.charAt(0).toLowerCase()}${nome.slice(1)}: ${ESTADO_TEXTO[e]}`
}

export function rotuloDentes(dentes: number[]): string {
  if (dentes.length === 0) return ''
  if (dentes.length === 1) return `dente ${dentes[0]}`
  const ini = dentes.slice(0, -1).join(', ')
  return `dentes ${ini} e ${dentes[dentes.length - 1]}`
}
