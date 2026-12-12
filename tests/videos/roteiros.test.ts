import { describe, expect, test } from 'vitest'
import { INDICE } from '@/content/ajuda/indice'
import { ROTEIROS } from '../../scripts/videos/roteiros/index.mjs'

type Cena = { fala: string; legenda: string; acao: unknown }
type Roteiro = { id: string; titulo: string[]; subtitulo: string; demonstrativa: boolean; alteraDados: boolean; aparelhos: unknown; cenas: Cena[]
  serie?: string; modos?: string[]; capitulos?: string[]; tituloAjuda?: string; descricao?: string }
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

  test('só os vídeos com voz, IA ou WhatsApp simulado são demonstrativos', () => {
    const demonstrativos = LISTA.filter((r) => r.demonstrativa).map((r) => r.id).sort()
    expect(demonstrativos).toEqual(LISTA.map((r) => r.id).filter((id) => /^(a[123]|b5|b10|b11)-/.test(id)).sort())
  })

  test('ids únicos', () => {
    expect(new Set(LISTA.map((r) => r.id)).size).toBe(LISTA.length)
  })
})

describe('Série B (como usar)', () => {
  const B = LISTA.filter((r) => r.serie === 'B')
  const slugs = INDICE.map((c) => c.slug)
  test('existe ao menos um', () => expect(B.length).toBeGreaterThan(0))
  test.each(B.map((r) => [r.id, r] as const))('%s é só deitado, tem capítulo e textos de publicação', (id, r) => {
    expect(id).toMatch(/^b\d{1,2}-/)
    expect(r.modos).toEqual(['deitado'])
    expect(r.capitulos!.length).toBeGreaterThan(0)
    for (const c of r.capitulos!) expect(slugs).toContain(c)
    expect(r.tituloAjuda?.trim()).toBeTruthy()
    expect(r.descricao?.trim()).toBeTruthy()
    expect(r.cenas.at(-1)!.fala).not.toMatch(/demonstração/i)
  })
})
