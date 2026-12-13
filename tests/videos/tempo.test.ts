import { describe, expect, test } from 'vitest'
import { listaConcat, atrasosFalas, filtroMontagem, aplicarCortes } from '../../scripts/videos/tempo.mjs'

describe('listaConcat', () => {
  test('usa a diferença entre quadros e o fim para o último', () => {
    const s = listaConcat([{ arq: 'q/0.jpg', t: 10 }, { arq: 'q/1.jpg', t: 10.5 }], 12)
    expect(s).toBe("file 'q/0.jpg'\nduration 0.5000\nfile 'q/1.jpg'\nduration 1.5000\nfile 'q/1.jpg'\n")
  })
  test('nunca gera duração zero', () => {
    expect(listaConcat([{ arq: 'a', t: 1 }, { arq: 'b', t: 1 }], 1)).toContain('duration 0.0010')
  })
})

describe('atrasosFalas', () => {
  test('nunca é negativo (bug do protótipo: -14 ms)', () => {
    expect(atrasosFalas([{ t: 0 }, { t: 8.3 }], 0.014)).toEqual([0, 8286])
  })
  test('preserva a ordem quando a ação passa da fala', () => {
    const a = atrasosFalas([{ t: 0 }, { t: 5 }, { t: 30 }], 0)
    expect(a).toEqual([...a].sort((x, y) => x - y))
  })
})

describe('filtroMontagem', () => {
  test('liga falas, trilha e vídeo', () => {
    const f = filtroMontagem({ largura: 1920, altura: 1080, falas: [0, 8000], duracao: 42.69, volumeMusica: 0.5 })
    expect(f).toContain('[0:v]fps=30,scale=1920:1080,format=yuv420p[v]')
    expect(f).toContain('[1:a]adelay=0:all=1')
    expect(f).toContain('[2:a]adelay=8000:all=1')
    expect(f).toContain('amix=inputs=2:normalize=0')
    expect(f).toContain('[3:a]atrim=0:42.69')
    expect(f).toContain('volume=0.5')
    expect(f).toContain('afade=t=out:st=39.69:d=3')
    expect(f).toContain('sidechaincompress=threshold=0.02:ratio=6:attack=80:release=700')
    expect(f).toMatch(/alimiter=limit=0\.95\[a\]$/)
  })
  test('a voz é completada com silêncio até o fim, para a trilha e o vídeo não serem cortados', () => {
    const f = filtroMontagem({ largura: 320, altura: 240, falas: [0], duracao: 5, volumeMusica: 0.5 })
    expect(f).toContain('apad=whole_dur=5')
  })
  test('com uma fala só não usa amix de falas', () => {
    const f = filtroMontagem({ largura: 1080, altura: 1920, falas: [500], duracao: 10, volumeMusica: 0.5 })
    expect(f).toContain('[2:a]atrim=0:10')
    expect(f).toContain('[1:a]adelay=500:all=1')
  })
})

describe('aplicarCortes', () => {
  const q = (arq: string, t: number) => ({ arq, t })
  test('sem cortes devolve tudo igual', () => {
    const r = aplicarCortes({ quadros: [q('a', 0)], falas: [{ t: 1, arquivo: 'f' }], fim: 5, cortes: [] })
    expect(r).toEqual({ quadros: [q('a', 0)], falas: [{ t: 1, arquivo: 'f' }], fim: 5 })
  })
  test('tira o trecho cortado e puxa para trás o que vem depois', () => {
    const r = aplicarCortes({
      quadros: [q('a', 0), q('b', 2.5), q('c', 3), q('d', 4.5)],
      falas: [{ t: 1, arquivo: 'f1' }, { t: 5, arquivo: 'f2' }],
      fim: 6,
      cortes: [{ ini: 2, fim: 4 }],
    })
    // Do trecho cortado fica só o último quadro (o estado da tela no fim da espera), no início do corte.
    expect(r.quadros).toEqual([q('a', 0), q('c', 2), q('d', 2.5)])
    expect(r.falas).toEqual([{ t: 1, arquivo: 'f1' }, { t: 3, arquivo: 'f2' }])
    expect(r.fim).toBe(4)
  })
  test('vários cortes se somam', () => {
    const r = aplicarCortes({ quadros: [q('a', 0), q('b', 10)], falas: [], fim: 12, cortes: [{ ini: 1, fim: 3 }, { ini: 5, fim: 6 }] })
    expect(r.quadros).toEqual([q('a', 0), q('b', 7)])
    expect(r.fim).toBe(9)
  })
})
