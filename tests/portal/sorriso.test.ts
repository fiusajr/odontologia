import { describe, it, expect } from 'vitest'
import {
  ARCADAS,
  ehDenteFDI,
  ehDeLeite,
  estadoDoDente,
  montarSorriso,
  nomeDoDente,
  tituloDoDente,
  rotuloAria,
  rotuloDentes,
} from '@/lib/portal/sorriso'
import type { TratamentoPortal } from '@/lib/portal/repo'

function t(
  id: string,
  status: TratamentoPortal['status'],
  dentes: number[],
  executado_em: string | null = null,
): TratamentoPortal {
  return { id, procedure: 'x ' + id, status, executado_em, dentes }
}

describe('estadoDoDente', () => {
  it('combina status', () => {
    expect(estadoDoDente(['completed', 'in_progress'])).toBe('andamento')
    expect(estadoDoDente(['completed', 'planned'])).toBe('previsto')
    expect(estadoDoDente(['completed', 'completed'])).toBe('concluido')
    expect(estadoDoDente(['cancelled', 'completed'])).toBe('concluido')
    expect(estadoDoDente(['cancelled'])).toBeNull()
    expect(estadoDoDente([])).toBeNull()
  })
})

describe('montarSorriso', () => {
  const previa = [
    t('a', 'completed', []),
    t('b', 'completed', [16]),
    t('c', 'completed', [26]),
    t('d', 'completed', [36]),
    t('e', 'in_progress', [26]),
    t('f', 'planned', [11, 21]),
    t('g', 'planned', [47]),
    t('h', 'planned', [38]),
    t('i', 'planned', []),
    t('j', 'cancelled', [46]),
  ]
  it('caso da prévia', () => {
    const s = montarSorriso(previa)
    expect(s.total).toBe(9)
    expect(s.concluidos).toBe(4)
    expect(s.emAndamento).toBe(1)
    expect(s.estados).toEqual({
      11: 'previsto', 16: 'concluido', 21: 'previsto', 26: 'andamento',
      36: 'concluido', 38: 'previsto', 47: 'previsto',
    })
    expect(s.porDente[26].map((x) => x.status)).toEqual(['in_progress', 'completed'])
    expect(s.mostrarLeite).toBe(false)
  })
  it('ordena concluídos do mais recente', () => {
    const s = montarSorriso([
      t('a', 'completed', [16], '2026-11-01'),
      t('b', 'completed', [16], '2026-12-01'),
    ])
    expect(s.porDente[16].map((x) => x.id)).toEqual(['b', 'a'])
  })
  it('desempata de forma determinística por procedimento e id', () => {
    const a: TratamentoPortal = { id: 'b', procedure: 'Restauração', status: 'planned', executado_em: null, dentes: [16] }
    const b: TratamentoPortal = { id: 'a', procedure: 'Clareamento interno', status: 'planned', executado_em: null, dentes: [16] }
    expect(montarSorriso([a, b]).porDente[16].map((x) => x.procedure)).toEqual(['Clareamento interno', 'Restauração'])
    expect(montarSorriso([b, a]).porDente[16].map((x) => x.procedure)).toEqual(['Clareamento interno', 'Restauração'])
  })
  it('ignora dentes fora da FDI', () => {
    const s = montarSorriso([t('a', 'completed', [19, 99, 0])])
    expect(s.estados).toEqual({})
    expect(s.total).toBe(1)
  })
  it('tudo cancelado', () => {
    const s = montarSorriso([t('a', 'cancelled', [11])])
    expect(s.total).toBe(0)
    expect(s.estados).toEqual({})
  })
  it('leite', () => {
    const s = montarSorriso([t('a', 'planned', [54])])
    expect(s.mostrarLeite).toBe(true)
    expect(s.estados[54]).toBe('previsto')
    expect(montarSorriso([t('a', 'cancelled', [54])]).mostrarLeite).toBe(false)
  })
})

describe('nomes', () => {
  it('nomeDoDente', () => {
    expect(nomeDoDente(26)).toBe('Primeiro molar de cima, lado esquerdo')
    expect(nomeDoDente(11)).toBe('Incisivo central de cima, lado direito')
    expect(nomeDoDente(38)).toBe('Dente do siso de baixo, lado esquerdo')
    expect(nomeDoDente(45)).toBe('Segundo pré-molar de baixo, lado direito')
    expect(nomeDoDente(54)).toBe('Primeiro molar de cima, lado direito')
    expect(nomeDoDente(75)).toBe('Segundo molar de baixo, lado esquerdo')
    expect(nomeDoDente(83)).toBe('Canino de baixo, lado direito')
  })
  it('tituloDoDente', () => {
    expect(tituloDoDente(26)).toBe('Dente 26 · Primeiro molar de cima, lado esquerdo')
    expect(tituloDoDente(54)).toBe('Dente de leite 54 · Primeiro molar de cima, lado direito')
  })
  it('rotuloAria', () => {
    expect(rotuloAria(26, 'andamento')).toBe('Dente 26, primeiro molar de cima, lado esquerdo: em andamento')
    expect(rotuloAria(54, 'concluido')).toBe('Dente de leite 54, primeiro molar de cima, lado direito: concluído')
  })
  it('rotuloDentes', () => {
    expect(rotuloDentes([])).toBe('')
    expect(rotuloDentes([26])).toBe('dente 26')
    expect(rotuloDentes([11, 21])).toBe('dentes 11 e 21')
    expect(rotuloDentes([11, 21, 22])).toBe('dentes 11, 21 e 22')
  })
})

describe('ARCADAS', () => {
  it('estrutura', () => {
    expect(ARCADAS.superior.slice(0, 2)).toEqual([18, 17])
    expect(ARCADAS.superior).toHaveLength(16)
    expect(ARCADAS.superior[8]).toBe(21)
    expect(ARCADAS.leiteInferior.slice(0, 2)).toEqual([85, 84])
    expect(ARCADAS.leiteInferior[ARCADAS.leiteInferior.length - 1]).toBe(75)
    expect(ehDenteFDI(19)).toBe(false)
    expect(ehDenteFDI(65)).toBe(true)
    expect(ehDeLeite(54)).toBe(true)
    expect(ehDeLeite(26)).toBe(false)
  })
})
