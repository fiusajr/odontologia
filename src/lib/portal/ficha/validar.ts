import type { AnamnesisQuestion } from '@/types'
import { soDigitos } from '@/lib/mascaras'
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

const ENDERECO_CHAVES = ['street', 'number', 'complement', 'neighborhood', 'city', 'state', 'zip'] as const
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

function dataValida(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d
}

function lerEndereco(v: unknown): { ok: true; valor: DadosCadastro['address'] } | { ok: false } {
  if (v === undefined || v === null) return { ok: true, valor: null }
  if (!isObj(v)) return { ok: false }
  const e = {} as Record<(typeof ENDERECO_CHAVES)[number], string>
  for (const k of ENDERECO_CHAVES) {
    const t = txt(v[k])
    if (t === undefined || t.length > 120) return { ok: false }
    e[k] = t
  }
  e.state = e.state.toUpperCase()
  if (e.state && !/^[A-Z]{2}$/.test(e.state)) return { ok: false }
  e.zip = soDigitos(e.zip)
  if (e.zip && e.zip.length !== 8) return { ok: false }
  if (ENDERECO_CHAVES.every(k => !e[k])) return { ok: true, valor: null }
  return { ok: true, valor: e }
}

function lerDados(v: unknown): DadosCadastro | null {
  if (!isObj(v)) return null

  const phoneT = txt(v.phone)
  if (phoneT === undefined) return null
  const phone = soDigitos(phoneT)
  if (phone && (phone.length < 10 || phone.length > 11)) return null

  const email = txt(v.email)
  if (email === undefined) return null
  if (email && (email.length > 254 || !EMAIL_RE.test(email))) return null

  const end = lerEndereco(v.address)
  if (!end.ok) return null

  let plano: string | null = null
  if (v.insurance_plan_id !== undefined && v.insurance_plan_id !== null && v.insurance_plan_id !== '') {
    if (!isUuid(v.insurance_plan_id)) return null
    plano = v.insurance_plan_id
  }

  const card = txt(v.insurance_card)
  if (card === undefined || card.length > 30) return null
  const validade = txt(v.insurance_card_valid_until)
  if (validade === undefined || (validade && !dataValida(validade))) return null

  return {
    phone: phone || null,
    email: email || null,
    address: end.valor,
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
