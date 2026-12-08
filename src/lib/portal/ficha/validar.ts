import type { AnamnesisQuestion } from '@/types'
import { digitosTelefone, soDigitos } from '@/lib/mascaras'
import { isUuid } from '@/lib/ia/uuid'
import { normalizarRespostas, valorValido } from './regra'

export type DadosCadastro = {
  phone: string | null
  email: string | null
  address: {
    street: string; number: string; complement: string; neighborhood: string
    city: string; state: string; zip: string
  } | null
  insurance_plan_id: string | null
  insurance_card: string | null
  insurance_card_valid_until: string | null
}

export type EnvioFicha = {
  dados: DadosCadastro
  ficha: { template_id: string; answers: Record<string, string>; nada_mudou: boolean; revisada_id: string | null }
}

export const ENDERECO_CHAVES = ['street', 'number', 'complement', 'neighborhood', 'city', 'state', 'zip'] as const
export type Endereco = NonNullable<DadosCadastro['address']>
type ChaveEndereco = (typeof ENDERECO_CHAVES)[number]

export type CampoCadastro = 'phone' | 'email' | ChaveEndereco | 'insurance_card' | 'insurance_card_valid_until'
export type ErrosCadastro = Partial<Record<CampoCadastro, string>>

/** Cadastro como está na tela ou no corpo do pedido (texto ainda não normalizado). */
export type CadastroDigitado = {
  phone: string | null
  email: string | null
  address: Partial<Record<ChaveEndereco, string>> | null
  insurance_plan_id: string | null
  insurance_card: string | null
  insurance_card_valid_until: string | null
}

export const MSG_CADASTRO = {
  phone: 'Telefone inválido. Use DDD + número.',
  email: 'E-mail inválido.',
  longo: 'Use até 120 caracteres.',
  state: 'UF deve ter 2 letras.',
  zip: 'CEP deve ter 8 números.',
  insurance_card: 'Carteirinha com até 30 caracteres.',
  insurance_card_valid_until: 'Validade inválida.',
} as const

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MAX_TEXTO = 1000

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/** Texto aparado; ausente/null vira ''. Devolve undefined se não for texto. */
function txt(v: unknown): string | undefined {
  if (v === undefined || v === null) return ''
  return typeof v === 'string' ? v.trim() : undefined
}

const aparado = (v: string | null | undefined) => (v ?? '').trim()

function dataValida(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

/**
 * Regra única do cadastro, usada no passo 1 da tela e no servidor: uma mensagem por campo inválido.
 * Todo campo pode ficar vazio. Carteirinha e validade só contam com convênio escolhido.
 */
export function errosCadastro(d: CadastroDigitado): ErrosCadastro {
  const e: ErrosCadastro = {}
  const fone = digitosTelefone(d.phone)
  if (fone === null || (fone && (fone.length < 10 || fone.length > 11))) e.phone = MSG_CADASTRO.phone

  const email = aparado(d.email)
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) e.email = MSG_CADASTRO.email

  const end = d.address ?? {}
  for (const k of ENDERECO_CHAVES) if (aparado(end[k]).length > 120) e[k] = MSG_CADASTRO.longo
  const uf = aparado(end.state)
  if (!e.state && uf && !/^[A-Za-z]{2}$/.test(uf)) e.state = MSG_CADASTRO.state
  const cep = aparado(end.zip)
  if (!e.zip && cep && soDigitos(cep).length !== 8) e.zip = MSG_CADASTRO.zip

  if (aparado(d.insurance_plan_id)) {
    if (aparado(d.insurance_card).length > 30) e.insurance_card = MSG_CADASTRO.insurance_card
    const validade = aparado(d.insurance_card_valid_until)
    if (validade && !dataValida(validade)) e.insurance_card_valid_until = MSG_CADASTRO.insurance_card_valid_until
  }
  return e
}

/**
 * Endereço como veio do banco (cadastro antigo ou importado): sempre as 7 chaves em texto.
 * Número vira texto; outro tipo vira vazio; texto solto vai para a rua. Sem nada preenchido: null.
 */
export function normalizarEndereco(v: unknown): Endereco | null {
  const e = Object.fromEntries(ENDERECO_CHAVES.map((k) => [k, ''])) as Endereco
  if (typeof v === 'string') {
    e.street = v.trim()
  } else if (isObj(v)) {
    for (const k of ENDERECO_CHAVES) {
      const x = v[k]
      e[k] = typeof x === 'string' ? x.trim() : typeof x === 'number' && Number.isFinite(x) ? String(x) : ''
    }
  }
  return ENDERECO_CHAVES.some((k) => e[k]) ? e : null
}

/** Só confere o formato (objeto com textos); o conteúdo passa por errosCadastro. */
function lerEndereco(v: unknown): { ok: true; valor: Endereco | null } | { ok: false } {
  if (v === undefined || v === null) return { ok: true, valor: null }
  if (!isObj(v)) return { ok: false }
  const e = {} as Endereco
  for (const k of ENDERECO_CHAVES) {
    const t = txt(v[k])
    if (t === undefined) return { ok: false }
    e[k] = t
  }
  return { ok: true, valor: e }
}

function lerDados(v: unknown): DadosCadastro | null {
  if (!isObj(v)) return null
  const phone = txt(v.phone)
  const email = txt(v.email)
  const card = txt(v.insurance_card)
  const validade = txt(v.insurance_card_valid_until)
  if (phone === undefined || email === undefined || card === undefined || validade === undefined) return null

  const end = lerEndereco(v.address)
  if (!end.ok) return null

  let plano: string | null = null
  if (v.insurance_plan_id !== undefined && v.insurance_plan_id !== null && v.insurance_plan_id !== '') {
    if (!isUuid(v.insurance_plan_id)) return null
    plano = v.insurance_plan_id
  }

  const digitado: CadastroDigitado = {
    phone, email, address: end.valor, insurance_plan_id: plano, insurance_card: card, insurance_card_valid_until: validade,
  }
  if (Object.keys(errosCadastro(digitado)).length) return null

  let address: Endereco | null = null
  if (end.valor && ENDERECO_CHAVES.some((k) => end.valor![k])) {
    address = { ...end.valor, state: end.valor.state.toUpperCase(), zip: soDigitos(end.valor.zip) }
  }

  return {
    phone: digitosTelefone(phone) || null,
    email: email || null,
    address,
    insurance_plan_id: plano,
    insurance_card: plano ? (card || null) : null,
    insurance_card_valid_until: plano ? (validade || null) : null,
  }
}

export function lerEnvioFicha(
  body: unknown,
  perguntas: (templateId: string) => AnamnesisQuestion[] | null,
): EnvioFicha | null {
  if (!isObj(body)) return null
  const dados = lerDados(body.dados)
  if (!dados) return null

  const f = body.ficha
  if (!isObj(f)) return null
  if (!isUuid(f.template_id)) return null
  if (typeof f.nada_mudou !== 'boolean') return null
  let revisada: string | null = null
  if (f.revisada_id !== undefined && f.revisada_id !== null) {
    if (!isUuid(f.revisada_id)) return null
    revisada = f.revisada_id
  }
  if (f.nada_mudou && !revisada) return null

  const qs = perguntas(f.template_id)
  if (!qs) return null
  if (!isObj(f.answers)) return null
  const bruto: Record<string, string> = {}
  for (const [id, val] of Object.entries(f.answers)) {
    if (typeof val !== 'string') return null
    const p = qs.find(q => q.id === id)
    if (!p) return null
    const t = val.trim()
    if (t.length > MAX_TEXTO) return null
    if (t && !valorValido(p, t)) return null
    bruto[id] = val
  }

  return {
    dados,
    ficha: { template_id: f.template_id, answers: normalizarRespostas(bruto), nada_mudou: f.nada_mudou, revisada_id: revisada },
  }
}
