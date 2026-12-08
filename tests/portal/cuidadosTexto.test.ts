import { describe, it, expect } from 'vitest'
import { blocosDoTexto } from '@/lib/portal/cuidados/texto'

describe('blocosDoTexto', () => {
  it('negrito', () => {
    expect(blocosDoTexto('Oi **forte** fim')).toEqual([
      { tipo: 'paragrafo', partes: [
        { texto: 'Oi ', negrito: false }, { texto: 'forte', negrito: true }, { texto: ' fim', negrito: false },
      ] },
    ])
  })
  it('lista e parágrafo', () => {
    const b = blocosDoTexto('- a\n- b\n\nfim')
    expect(b).toHaveLength(2)
    expect(b[0]).toEqual({ tipo: 'lista', itens: [[{ texto: 'a', negrito: false }], [{ texto: 'b', negrito: false }]] })
    expect(b[1].tipo).toBe('paragrafo')
  })
  it('HTML e links ficam literais', () => {
    for (const t of ['<script>alert(1)</script>', '[link](javascript:alert(1))', '<img src=x onerror=alert(1)>']) {
      expect(blocosDoTexto(t)).toEqual([{ tipo: 'paragrafo', partes: [{ texto: t, negrito: false }] }])
    }
  })
  it('** sem par fica literal', () => {
    expect(blocosDoTexto('a **b')).toEqual([{ tipo: 'paragrafo', partes: [{ texto: 'a **b', negrito: false }] }])
  })
})
