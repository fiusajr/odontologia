// Voz (Edge TTS, com cache por texto) e trilha de fundo dos vídeos.

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts'
import CONFIG from './config.mjs'

export const FFMPEG = ffmpeg

/** Nome do arquivo de cache de uma fala. */
export function chaveFala(texto, voz) {
  return createHash('sha1').update(`${voz.nome}|${voz.taxa}|${texto}`).digest('hex')
}

/** Gera a fala pelo Edge TTS (acesso não oficial; risco aceito pelo dono em 2026-12-11). */
async function gerarEdge(texto, voz, destino) {
  const tts = new MsEdgeTTS()
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voz-'))
  try {
    await tts.setMetadata(voz.nome, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3)
    const { audioFilePath } = await tts.toFile(tmp, texto, { rate: voz.taxa })
    fs.copyFileSync(audioFilePath, destino)
  } finally {
    tts.close()
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

/** Duração de um arquivo de áudio em segundos (lida do ffmpeg). */
export function duracaoAudio(arquivo) {
  let saida = ''
  try {
    execFileSync(FFMPEG, ['-hide_banner', '-i', arquivo], { stdio: 'pipe' })
  } catch (e) {
    saida = String(e.stderr)
  }
  const m = saida.match(/Duration: (\d+):(\d+):([\d.]+)/)
  if (!m) throw new Error(`não consegui ler a duração de ${arquivo}`)
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
}

/** Fala pronta (do cache ou gerada agora). */
export async function falar(texto, { dirCache, voz = CONFIG.voz, gerar = gerarEdge }) {
  fs.mkdirSync(dirCache, { recursive: true })
  const arquivo = path.join(dirCache, `${chaveFala(texto, voz)}.mp3`)
  if (!fs.existsSync(arquivo)) {
    const parcial = `${arquivo}.parcial`
    try {
      await gerar(texto, voz, parcial)
      fs.renameSync(parcial, arquivo)
    } catch (e) {
      fs.rmSync(parcial, { force: true })
      const trecho = texto.length > 40 ? `${texto.slice(0, 40)}…` : texto
      throw new Error(`não consegui gerar a voz: "${trecho}" (${e.message})`)
    }
  }
  return { arquivo, segundos: duracaoAudio(arquivo) }
}

/** Baixa a trilha uma vez e devolve o caminho no cache. */
export async function garantirTrilha(dirCache) {
  fs.mkdirSync(dirCache, { recursive: true })
  const arquivo = path.join(dirCache, CONFIG.trilha.arquivo)
  if (fs.existsSync(arquivo)) return arquivo
  const res = await fetch(CONFIG.trilha.url)
  if (!res.ok) throw new Error(`não consegui baixar a trilha (${res.status}) de ${CONFIG.trilha.url}`)
  fs.writeFileSync(`${arquivo}.parcial`, Buffer.from(await res.arrayBuffer()))
  fs.renameSync(`${arquivo}.parcial`, arquivo)
  return arquivo
}
