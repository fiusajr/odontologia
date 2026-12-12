import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import { chaveFala, falar, duracaoAudio, comandoEdgeTts } from '../../scripts/videos/audio.mjs'

const VOZ = { nome: 'pt-BR-FranciscaNeural', taxa: '+5%' }
let dir: string
let umSegundo: string

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'videos-audio-'))
  umSegundo = path.join(dir, 'um.mp3')
  execFileSync(ffmpeg as unknown as string, ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono', '-t', '1', umSegundo])
})
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

const novoCache = () => fs.mkdtempSync(path.join(dir, 'cache-'))

describe('chaveFala', () => {
  test('muda com o texto e com a voz', () => {
    const chaves = new Set([
      chaveFala('Olá', VOZ),
      chaveFala('Olá!', VOZ),
      chaveFala('Olá', { nome: 'pt-BR-AntonioNeural', taxa: '+5%' }),
    ])
    expect(chaves.size).toBe(3)
  })
})

describe('falar', () => {
  test('reaproveita o cache sem chamar o gerador', async () => {
    const cache = novoCache()
    fs.copyFileSync(umSegundo, path.join(cache, `${chaveFala('Oi', VOZ)}.mp3`))
    const gerar = vi.fn()
    const r = await falar('Oi', { dirCache: cache, voz: VOZ, gerar })
    expect(gerar).not.toHaveBeenCalled()
    expect(r.segundos).toBeGreaterThan(0.9)
  })

  test('gera quando não há cache', async () => {
    const cache = novoCache()
    const gerar = vi.fn(async (_t: string, _v: unknown, destino: string) => fs.copyFileSync(umSegundo, destino))
    const r = await falar('Nova frase', { dirCache: cache, voz: VOZ, gerar })
    expect(gerar).toHaveBeenCalledOnce()
    expect(fs.existsSync(r.arquivo)).toBe(true)
    expect(r.segundos).toBeGreaterThan(0.9)
  })

  test('sem rede e sem cache dá erro claro', async () => {
    const cache = novoCache()
    const gerar = vi.fn(async () => { throw new Error('getaddrinfo ENOTFOUND') })
    await expect(falar('Frase sem rede', { dirCache: cache, voz: VOZ, gerar })).rejects.toThrow('não consegui gerar a voz')
    expect(fs.readdirSync(cache)).toEqual([])
  })

  test('tenta de novo quando o serviço de voz cai no meio (até 3 vezes)', async () => {
    const cache = novoCache()
    let n = 0
    const gerar = vi.fn(async (_t: string, _v: unknown, destino: string) => {
      if (++n < 3) { fs.writeFileSync(destino, 'meio'); throw new Error('Stream closed before the synthesis completed') }
      fs.copyFileSync(umSegundo, destino)
    })
    const r = await falar('Frase instável', { dirCache: cache, voz: VOZ, gerar, espera: 0 })
    expect(gerar).toHaveBeenCalledTimes(3)
    expect(r.segundos).toBeGreaterThan(0.9)
  })

  test('desiste depois de 3 tentativas', async () => {
    const cache = novoCache()
    const gerar = vi.fn(async () => { throw new Error('Stream closed') })
    await expect(falar('Sempre falha', { dirCache: cache, voz: VOZ, gerar, espera: 0 })).rejects.toThrow('não consegui gerar a voz')
    expect(gerar).toHaveBeenCalledTimes(3)
    expect(fs.readdirSync(cache)).toEqual([])
  })
})

describe('duracaoAudio', () => {
  test('lê a duração do arquivo', () => {
    expect(Math.abs(duracaoAudio(umSegundo) - 1)).toBeLessThan(0.1) // MP3 acrescenta ~50 ms de enchimento
  })
})

describe('comandoEdgeTts', () => {
  test('chama o edge-tts do Python com voz, taxa (com =, por causa do sinal) e destino', () => {
    expect(comandoEdgeTts('Olá, mundo.', VOZ, 'C:/x/y.mp3', {})).toEqual({
      cmd: 'python',
      args: ['-m', 'edge_tts', '--voice', 'pt-BR-FranciscaNeural', '--rate=+5%', '--text', 'Olá, mundo.', '--write-media', 'C:/x/y.mp3'],
    })
  })
  test('VIDEOS_PYTHON troca o Python usado', () => {
    expect(comandoEdgeTts('a', VOZ, 'd.mp3', { VIDEOS_PYTHON: 'py' }).cmd).toBe('py')
  })
})
