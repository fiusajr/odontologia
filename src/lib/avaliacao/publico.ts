import { TOKEN_RE } from '@/lib/orcamentos/links'
import { COMENTARIO_MAX, notaBaixa } from './regras'

/**
 * Regras da página pública /a/[token] e das suas rotas. Nada aqui devolve dado
 * do paciente (nome, dentista, procedimento, data): só o nome da clínica e o
 * link do Google dela.
 */

export type AvaliacaoPublica = {
  id: string
  clinicaNome: string
  /** message_settings.config.google_url do tipo 'review', só quando googleUrlValida. */
  googleUrl: string | null
  rating: number | null
  comment: string | null
  expirada: boolean
}

export interface AvaliacaoDeps {
  buscar(token: string, agora: Date): Promise<AvaliacaoPublica | null>
  /** update … where rating is null (e dentro do prazo); false se nada mudou. */
  gravarNota(id: string, nota: number, agora: Date): Promise<boolean>
  /** update … where comment is null and rating <= 3; false se nada mudou. */
  gravarComentario(id: string, texto: string): Promise<boolean>
  /** Grava google_clicked_at só se ainda estiver vazio. */
  registrarGoogle(id: string, agora: Date): Promise<void>
}

export type TelaPublica =
  | { kind: 'indisponivel' }
  | {
      kind: 'respondida'
      /** Vencido: a página só diz que o link não está mais disponível. */
      expirada: boolean
      clinicaNome: string
      /** No prazo e com link válido: o botão "Avaliar no Google" continua na tela. Vencido: sempre null. */
      googleUrl: string | null
    }
  | {
      kind: 'aberta'
      clinicaNome: string
      temGoogle: boolean
      /** Nota baixa já dada e comentário ainda não enviado: a tela abre no passo do comentário. */
      comentarioPendente: boolean
      /** Link público do Google da clínica, para abrir no clique sem esperar a rede. */
      googleUrl: string | null
    }

export type RespostaPublica = { status: number; body: Record<string, unknown> }

const INDISPONIVEL = 'Este link de avaliação não está mais disponível.'
const JA_RESPONDIDA = 'Esta avaliação já foi registrada.'
const NOTA_INVALIDA = 'Escolha uma nota de 1 a 5.'
const TEXTO_INVALIDO = `Escreva o que aconteceu, com até ${COMENTARIO_MAX} caracteres.`

const naoEncontrado = (): RespostaPublica => ({ status: 404, body: { error: INDISPONIVEL } })
const conflito = (): RespostaPublica => ({ status: 409, body: { error: JA_RESPONDIDA } })

function comentarioCabe(a: AvaliacaoPublica): boolean {
  return a.rating !== null && notaBaixa(a.rating) && a.comment === null
}

/** Avaliação viva (token no formato, existe e no prazo) ou null. */
async function viva(token: string, agora: Date, deps: AvaliacaoDeps): Promise<AvaliacaoPublica | null> {
  if (!TOKEN_RE.test(token)) return null
  const a = await deps.buscar(token, agora)
  return a && !a.expirada ? a : null
}

function campo(body: unknown, nome: string): unknown {
  return body !== null && typeof body === 'object' ? (body as Record<string, unknown>)[nome] : undefined
}

export async function telaAvaliacao(token: string, agora: Date, deps: AvaliacaoDeps): Promise<TelaPublica> {
  if (!TOKEN_RE.test(token)) return { kind: 'indisponivel' }
  const a = await deps.buscar(token, agora)
  if (!a) return { kind: 'indisponivel' }
  if (a.rating !== null) {
    // depois da nota, o link só serve para terminar o comentário da nota baixa
    if (a.expirada || !comentarioCabe(a)) {
      return { kind: 'respondida', expirada: a.expirada, clinicaNome: a.clinicaNome, googleUrl: a.expirada ? null : a.googleUrl }
    }
  } else if (a.expirada) {
    return { kind: 'indisponivel' }
  }
  return {
    kind: 'aberta',
    clinicaNome: a.clinicaNome,
    temGoogle: a.googleUrl !== null,
    comentarioPendente: a.rating !== null,
    googleUrl: a.googleUrl,
  }
}

export async function enviarNota(token: string, body: unknown, agora: Date, deps: AvaliacaoDeps): Promise<RespostaPublica> {
  if (!TOKEN_RE.test(token)) return naoEncontrado()
  const nota = campo(body, 'nota')
  if (typeof nota !== 'number' || !Number.isInteger(nota) || nota < 1 || nota > 5) {
    return { status: 422, body: { error: NOTA_INVALIDA } }
  }
  const a = await viva(token, agora, deps)
  if (!a) return naoEncontrado()
  if (a.rating !== null) return conflito()
  if (!(await deps.gravarNota(a.id, nota, agora))) return conflito()
  return { status: 200, body: { ok: true, baixa: notaBaixa(nota), googleUrl: a.googleUrl } }
}

export async function enviarComentario(token: string, body: unknown, agora: Date, deps: AvaliacaoDeps): Promise<RespostaPublica> {
  if (!TOKEN_RE.test(token)) return naoEncontrado()
  const bruto = campo(body, 'texto')
  const texto = typeof bruto === 'string' ? bruto.trim() : ''
  if (texto.length < 1 || texto.length > COMENTARIO_MAX) return { status: 422, body: { error: TEXTO_INVALIDO } }
  const a = await viva(token, agora, deps)
  if (!a) return naoEncontrado()
  if (!comentarioCabe(a)) return conflito()
  if (!(await deps.gravarComentario(a.id, texto))) return conflito()
  return { status: 200, body: { ok: true } }
}

export async function clicarGoogle(token: string, agora: Date, deps: AvaliacaoDeps): Promise<RespostaPublica> {
  const a = await viva(token, agora, deps)
  if (!a || a.googleUrl === null) return naoEncontrado()
  await deps.registrarGoogle(a.id, agora)
  return { status: 200, body: { ok: true, url: a.googleUrl } }
}
