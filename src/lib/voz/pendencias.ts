// Pendências deixadas pela evolução salva por voz (baixa de material, retorno, cuidados): uma por paciente. Puro.

import type { SugestaoCuidado } from '@/lib/portal/cuidados/envio'
import type { PendenciasVoz } from '@/store/vozStore'

const vazia = (p: PendenciasVoz) => p.baixas.length === 0 && !p.retorno && p.cuidados.length === 0

/**
 * Nova pendência: substitui a do mesmo paciente (e vai para o fim, a mais recente) ou entra no fim.
 * Pendência vazia só tira a do paciente.
 */
export function comPendencias(lista: PendenciasVoz[], p: PendenciasVoz): PendenciasVoz[] {
  const outras = lista.filter((x) => x.pacienteId !== p.pacienteId)
  return vazia(p) ? outras : [...outras, p]
}

/** Dispensa as pendências de um paciente (o "x" da faixa). */
export function semPaciente(lista: PendenciasVoz[], pacienteId: string): PendenciasVoz[] {
  return lista.filter((x) => x.pacienteId !== pacienteId)
}

/** Retorno marcado para `pacienteId`: tira a pendência de retorno dele (e a linha, se nada mais restar). */
export function semRetorno(lista: PendenciasVoz[], pacienteId: string): PendenciasVoz[] {
  return lista.flatMap((x) => {
    if (x.pacienteId !== pacienteId) return [x]
    const novo = { ...x, retorno: null }
    return vazia(novo) ? [] : [novo]
  })
}

/** Baixa de material resolvida: tira o tratamento (e a linha, se nada mais restar). */
export function semBaixa(lista: PendenciasVoz[], treatmentId: string): PendenciasVoz[] {
  return lista.flatMap((x) => {
    if (!x.baixas.includes(treatmentId)) return [x]
    const novo = { ...x, baixas: x.baixas.filter((id) => id !== treatmentId) }
    return vazia(novo) ? [] : [novo]
  })
}

/** Cuidados do guia `guideId` enviados ao paciente: tira o guia (e a linha, se nada mais restar). */
export function semCuidado(lista: PendenciasVoz[], pacienteId: string, guideId: string): PendenciasVoz[] {
  return lista.flatMap((x) => {
    if (x.pacienteId !== pacienteId) return [x]
    const novo = { ...x, cuidados: x.cuidados.filter((c) => c.guide_id !== guideId) }
    return vazia(novo) ? [] : [novo]
  })
}

/** Cuidados já pendentes do paciente mais as sugestões novas: um item por guia, tratamentos sem repetir. */
export function juntarCuidados(antigos: PendenciasVoz['cuidados'], novos: SugestaoCuidado[]): PendenciasVoz['cuidados'] {
  const lista = antigos.map((c) => ({ ...c, treatment_ids: [...c.treatment_ids] }))
  for (const n of novos) {
    const igual = lista.find((c) => c.guide_id === n.guide_id)
    if (igual) igual.treatment_ids = [...new Set([...igual.treatment_ids, ...n.treatment_ids])]
    else lista.push({ guide_id: n.guide_id, titulo: n.titulo, treatment_ids: [...n.treatment_ids] })
  }
  return lista
}

/**
 * Sugestões de cuidados que chegaram depois (a evolução por voz não espera por elas): entram na linha do
 * paciente, sem mexer em baixas e retorno; sem linha, cria uma só com os cuidados.
 */
export function comCuidados(
  lista: PendenciasVoz[],
  pacienteId: string,
  pacienteNome: string,
  sugestoes: SugestaoCuidado[],
): PendenciasVoz[] {
  if (sugestoes.length === 0) return lista
  const atual = lista.find((x) => x.pacienteId === pacienteId)
  if (!atual) return [...lista, { pacienteId, pacienteNome, baixas: [], retorno: null, cuidados: juntarCuidados([], sugestoes) }]
  return lista.map((x) => (x === atual ? { ...x, cuidados: juntarCuidados(x.cuidados, sugestoes) } : x))
}

/**
 * Pendência de retorno que vale para a voz: a do paciente na tela, se tiver retorno; senão a mais
 * recente com retorno.
 */
export function pendenciaDeRetorno(lista: PendenciasVoz[], pacienteNaTelaId: string | null): PendenciasVoz | null {
  const comRetorno = lista.filter((x) => x.retorno)
  return comRetorno.find((x) => x.pacienteId === pacienteNaTelaId) ?? comRetorno.at(-1) ?? null
}
