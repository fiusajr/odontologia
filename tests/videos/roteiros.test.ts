import { describe, expect, test } from 'vitest'
import { ROTEIROS } from '../../scripts/videos/roteiros/index.mjs'

type Cena = { fala: string; legenda: string; acao: unknown }
type Roteiro = { id: string; titulo: string[]; subtitulo: string; demonstrativa: boolean; alteraDados: boolean; aparelhos: unknown; cenas: Cena[] }
const LISTA = ROTEIROS as Roteiro[]

describe('roteiros', () => {
  test('existe ao menos um', () => {
    expect(LISTA.length).toBeGreaterThan(0)
  })

  test.each(LISTA.map((r) => [r.id, r] as const))('%s tem forma válida', (_, r) => {
    expect(r.titulo).toHaveLength(2)
    expect(typeof r.subtitulo).toBe('string')
    expect(typeof r.aparelhos).toBe('function')
    expect(typeof r.alteraDados).toBe('boolean')
    expect(r.cenas.length).toBeGreaterThanOrEqual(4)
    expect(r.cenas[0].legenda).toBe('')
    expect(r.cenas.at(-1)!.legenda).toBe('')
    for (const c of r.cenas) {
      expect(c.fala.trim()).not.toBe('')
      expect(c.legenda.length).toBeLessThanOrEqual(60)
      expect(typeof c.acao).toBe('function')
    }
  })

  test('somente a1, a2 e a3 são demonstrativos', () => {
    const demonstrativos = LISTA.filter((r) => r.demonstrativa).map((r) => r.id).sort()
    expect(demonstrativos).toEqual(LISTA.map((r) => r.id).filter((id) => /^a[123]-/.test(id)).sort())
  })

  test('ids únicos', () => {
    expect(new Set(LISTA.map((r) => r.id)).size).toBe(LISTA.length)
  })
})
