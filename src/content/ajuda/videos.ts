// Vídeos "Como usar" publicados no YouTube (não listados) e mostrados nos capítulos da Ajuda.
// Só entra aqui o vídeo já publicado. `youtubeId` são os 11 caracteres do link (youtube.com/watch?v=<id>).
// Roteiros e gravação: scripts/videos/ (README, seção "Vídeos de demonstração").

export type VideoAjuda = { id: string; capitulos: string[]; titulo: string; duracao: string; youtubeId: string }

export const VIDEOS: VideoAjuda[] = []

export function videosDoCapitulo(slug: string, lista: VideoAjuda[] = VIDEOS): VideoAjuda[] {
  return lista.filter(v => v.capitulos.includes(slug))
}

export const urlPlayer = (youtubeId: string) =>
  `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`

export const urlYoutube = (youtubeId: string) => `https://www.youtube.com/watch?v=${youtubeId}`
