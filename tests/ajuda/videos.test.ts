import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect } from 'vitest'
import { INDICE } from '@/content/ajuda/indice'
import { VIDEOS, videosDoCapitulo, urlPlayer, urlYoutube, type VideoAjuda } from '@/content/ajuda/videos'
import { VideosAjuda, VideosCapitulo } from '@/components/ajuda/VideosCapitulo'
import { ROTEIROS } from '../../scripts/videos/roteiros/index.mjs'

type Roteiro = { id: string; capitulos?: string[]; tituloAjuda?: string }
const slugs = INDICE.map((c) => c.slug)
const dois: VideoAjuda[] = [
  { id: 'b3', capitulos: ['agenda'], titulo: 'Marcar uma consulta', duracao: '1:40', youtubeId: 'abcdefghijk' },
  { id: 'b4', capitulos: ['agenda', 'pacientes'], titulo: 'Remarcar', duracao: '2:05', youtubeId: 'ABCDEFGHIJ_' },
]
// Como na página: vários capítulos dentro de um VideosAjuda.
const render = (capitulos: Record<string, VideoAjuda[]>, inicial: string | null = null) =>
  renderToStaticMarkup(createElement(VideosAjuda, { inicial }, Object.entries(capitulos).map(([capitulo, videos]) =>
    createElement(VideosCapitulo, { key: capitulo, capitulo, videos }))))

describe('lista de vídeos publicados', () => {
  it('tem código do YouTube (não o link), duração e capítulos que existem', () => {
    for (const v of VIDEOS) {
      expect(v.youtubeId, v.id).toMatch(/^[A-Za-z0-9_-]{11}$/)
      expect(v.duracao, v.id).toMatch(/^\d{1,2}:\d{2}$/)
      expect(v.capitulos.length, v.id).toBeGreaterThan(0)
      for (const c of v.capitulos) expect(slugs, v.id).toContain(c)
    }
  })
  it('não repete vídeo', () => {
    expect(new Set(VIDEOS.map((v) => v.id)).size).toBe(VIDEOS.length)
    expect(new Set(VIDEOS.map((v) => v.youtubeId)).size).toBe(VIDEOS.length)
  })
  it('bate com o roteiro gravado', () => {
    for (const v of VIDEOS) {
      const r = (ROTEIROS as Roteiro[]).find((x) => x.id === v.id)
      expect(r, v.id).toBeDefined()
      expect(v.capitulos, v.id).toEqual(r!.capitulos)
      expect(v.titulo, v.id).toBe(r!.tituloAjuda)
    }
  })
})

describe('funções dos vídeos', () => {
  it('filtra por capítulo, na ordem da lista', () => {
    expect(videosDoCapitulo('agenda', dois).map((v) => v.id)).toEqual(['b3', 'b4'])
    expect(videosDoCapitulo('pacientes', dois).map((v) => v.id)).toEqual(['b4'])
    expect(videosDoCapitulo('estoque', dois)).toEqual([])
  })
  it('monta os endereços', () => {
    expect(urlPlayer('abcdefghijk')).toBe('https://www.youtube-nocookie.com/embed/abcdefghijk?autoplay=1&rel=0')
    expect(urlYoutube('abcdefghijk')).toBe('https://www.youtube.com/watch?v=abcdefghijk')
  })
})

describe('VideosCapitulo', () => {
  it('sem vídeos, não mostra nada', () => {
    expect(render({ agenda: [] })).toBe('')
  })
  it('fechado: só os cartões, nada do YouTube, fora da impressão', () => {
    const h = render({ agenda: dois })
    expect(h).not.toContain('<iframe')
    expect(h).not.toContain('youtube')
    expect(h).toContain('print:hidden')
    expect(h.match(/<button/g)).toHaveLength(2)
    expect(h).toContain('1:40')
  })
  it('aberto: um player só, com título, link e botão de fechar', () => {
    const h = render({ agenda: dois }, 'agenda/b3')
    expect(h.match(/<iframe/g)).toHaveLength(1)
    expect(h).toContain('title="Marcar uma consulta"')
    expect(h).toContain('Abrir no YouTube')
    expect(h).toContain('Fechar vídeo')
  })
  it('o mesmo vídeo em dois capítulos abre só no capítulo clicado', () => {
    const h = render({ agenda: dois, pacientes: [dois[1]] }, 'pacientes/b4')
    expect(h.match(/<iframe/g)).toHaveLength(1)
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(h.indexOf('<iframe')).toBeGreaterThan(h.lastIndexOf('aria-pressed="true"'))
  })
})
