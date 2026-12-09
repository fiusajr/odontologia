import { describe, it, expect } from 'vitest'
import { CATEGORIAS, agruparPorCategoria, resumoValores } from '@/lib/tabela-particular/categorias'
import type { ProcedimentoParticular } from '@/lib/tabela-particular/tipos'

const p = (name: string, category: string | null, value: number | null = null, active = true): ProcedimentoParticular => ({
  id: name,
  clinic_id: 'c1',
  name,
  category,
  value,
  active,
})

describe('CATEGORIAS', () => {
  it('tem as 9 categorias na ordem da tabela', () => {
    expect(CATEGORIAS).toEqual([
      'Clínico geral', 'Dentística', 'Endodontia', 'Periodontia', 'Cirurgia',
      'Prótese', 'Implantodontia', 'Ortodontia', 'Odontopediatria',
    ])
  })
})

describe('agruparPorCategoria', () => {
  it('ordena conhecidas, depois desconhecidas em ordem alfabética, por fim Outros; itens por nome', () => {
    const r = agruparPorCategoria([
      p('Z', null),
      p('B', 'Zeta'),
      p('Siso', 'Cirurgia'),
      p('Alfa', 'Cirurgia'),
      p('Limpeza', 'Clínico geral'),
      p('C', 'Alfa'),
    ])
    expect(r.map((g) => g.categoria)).toEqual(['Clínico geral', 'Cirurgia', 'Alfa', 'Zeta', 'Outros'])
    expect(r[1].itens.map((i) => i.name)).toEqual(['Alfa', 'Siso'])
  })
  it('grupos vazios não aparecem', () => {
    expect(agruparPorCategoria([])).toEqual([])
  })
})

describe('resumoValores', () => {
  it('conta só ativos', () => {
    expect(resumoValores([p('a', null, 10), p('b', null, null), p('c', null, 5, false)])).toEqual({ comValor: 1, total: 2 })
  })
})
