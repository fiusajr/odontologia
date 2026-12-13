'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'
import { ExternalLink, Play, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { urlPlayer, urlYoutube, type VideoAjuda } from '@/content/ajuda/videos'

type Aberto = { aberto: string | null; setAberto: (chave: string | null) => void }
const ContextoVideo = createContext<Aberto | null>(null)

// Envolve o manual inteiro: um player por vez na página, e não um por capítulo.
// A chave é `capítulo/vídeo`, porque o mesmo vídeo pode aparecer em dois capítulos.
export function VideosAjuda({ children, inicial = null }: { children?: ReactNode; inicial?: string | null }) {
  const [aberto, setAberto] = useState<string | null>(inicial)
  return <ContextoVideo.Provider value={{ aberto, setAberto }}>{children}</ContextoVideo.Provider>
}

// Vídeos de um capítulo do manual. Nada do YouTube carrega antes do clique.
export function VideosCapitulo({ capitulo, videos }: { capitulo: string; videos: VideoAjuda[] }) {
  const contexto = useContext(ContextoVideo)
  if (!contexto) throw new Error('VideosCapitulo precisa estar dentro de VideosAjuda')
  const { aberto, setAberto } = contexto
  const chave = (v: VideoAjuda) => `${capitulo}/${v.id}`
  if (videos.length === 0) return null
  const video = videos.find(v => chave(v) === aberto) ?? null

  return (
    <div className="print:hidden mt-4 mb-6">
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {videos.map(v => (
          <li key={v.id}>
            <button type="button" onClick={() => setAberto(chave(v))} aria-pressed={chave(v) === aberto}
              className={cn(
                'w-full h-full flex items-center gap-3 p-3 rounded-lg border text-left transition-colors',
                chave(v) === aberto ? 'border-petroleo bg-petroleo-50' : 'border-linha bg-white hover:bg-porcelana',
              )}>
              <span className="shrink-0 grid place-items-center w-10 h-10 rounded-full bg-petroleo text-white">
                <Play className="w-4 h-4 ml-0.5" fill="currentColor" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-tinta leading-snug">{v.titulo}</span>
                <span className="block mt-0.5 text-xs text-tinta-3">Vídeo · {v.duracao}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {video && (
        <div className="mt-3">
          {/* key: trocar de vídeo desmonta o player anterior e para o som. */}
          <iframe key={video.id} src={urlPlayer(video.youtubeId)} title={video.titulo}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="w-full aspect-video rounded-lg border border-linha bg-tinta" />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <a href={urlYoutube(video.youtubeId)} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-petroleo font-medium hover:underline">
              <ExternalLink className="w-4 h-4" aria-hidden="true" /> Abrir no YouTube
            </a>
            <button type="button" onClick={() => setAberto(null)}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-tinta-2 hover:bg-porcelana">
              <X className="w-4 h-4" aria-hidden="true" /> Fechar vídeo
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
