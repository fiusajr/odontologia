// Voz (Edge TTS, com cache por texto) e trilha de fundo dos vídeos.

import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import CONFIG from './config.mjs'

export const FFMPEG = ffmpeg

/** Nome do arquivo de cache de uma fala. */
export function chaveFala(texto, voz) {
  return createHash('sha1').update(`${voz.nome}|${voz.taxa}|${texto}`).digest('hex')
}

/**
 * Comando que gera a fala pelo edge-tts do Python (mesmo serviço Edge TTS, acesso não oficial; risco
 * aceito pelo dono em 2026-12-11). A biblioteca Node (msedge-tts) deixou de funcionar em 2026-12-11; a do
 * Python acompanha as mudanças do serviço. VIDEOS_PYTHON troca o Python (padrão: python).
 * @param {Record<string, string | undefined>} [env]
 */
export function comandoEdgeTts(texto, voz, destino, env = process.env) {
  return {
    cmd: env.VIDEOS_PYTHON || 'python',
    args: ['-m', 'edge_tts', '--voice', voz.nome, `--rate=${voz.taxa}`, '--text', texto, '--write-media', destino],
  }
}

async function gerarEdge(texto, voz, destino) {
  const { cmd, args } = comandoEdgeTts(texto, voz, destino)
  try {
    execFileSync(cmd, args, { stdio: 'pipe', timeout: 60_000 })
  } catch (e) {
    const saida = `${e.stderr ?? ''}${e.message}`
    if (e.code === 'ENOENT' || /No module named edge_tts/.test(saida)) {
      throw new Error(`edge-tts não encontrado — instale com: ${cmd} -m pip install edge-tts`)
    }
    throw new Error(String(e.stderr || e.message).trim().split('\n').slice(-1)[0])
  }
  if (!fs.existsSync(destino) || fs.statSync(destino).size === 0) throw new Error('o edge-tts não gerou áudio')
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
// O serviço de voz às vezes fecha a conexão no meio da frase: tenta de novo antes de desistir.
const TENTATIVAS = 3

export async function falar(texto, { dirCache, voz = CONFIG.voz, gerar = gerarEdge, espera = 1000 }) {
  fs.mkdirSync(dirCache, { recursive: true })
  const arquivo = path.join(dirCache, `${chaveFala(texto, voz)}.mp3`)
  if (!fs.existsSync(arquivo)) {
    const parcial = `${arquivo}.parcial`
    for (let n = 1; ; n++) {
      try {
        await gerar(texto, voz, parcial)
        fs.renameSync(parcial, arquivo)
        break
      } catch (e) {
        fs.rmSync(parcial, { force: true })
        if (n < TENTATIVAS) { await new Promise((r) => setTimeout(r, espera)); continue }
        const trecho = texto.length > 40 ? `${texto.slice(0, 40)}…` : texto
        throw new Error(`não consegui gerar a voz: "${trecho}" (${e.message})`)
      }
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
