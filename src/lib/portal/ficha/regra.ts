import type { AnamnesisQuestion } from '@/types'
import { todayYmd } from '@/lib/messaging/time'

export type SituacaoFicha = 'nova' | 'revisar' | 'em_dia'

/** Soma meses a uma data AAAA-MM-DD, limitando o dia ao fim do mês (31/05 + 6 = 30/11). */
function somarMesesYmd(ymd: string, meses: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const total = y * 12 + (m - 1) + meses
  const ny = Math.floor(total / 12)
  const nm = total % 12
  const ultimo = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
  const dia = Math.min(d, ultimo)
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
}

/** Sem ficha: nova. Mais de 6 meses (no fuso da clínica): revisar. Senão: em dia. */
export function situacaoFicha(ultimaCriadaEm: string | null, agora: Date, tz: string): SituacaoFicha {
  if (!ultimaCriadaEm) return 'nova'
  const criada = new Date(ultimaCriadaEm)
  if (Number.isNaN(criada.getTime())) return 'nova'
  const limite = somarMesesYmd(todayYmd(criada, tz), 6)
  return todayYmd(agora, tz) > limite ? 'revisar' : 'em_dia'
}

export function escolherModelo<T extends { id: string; is_default?: boolean; created_at: string }>(
  modelos: T[], preferidoId?: string | null,
): T | null {
  if (preferidoId) {
    const p = modelos.find(m => m.id === preferidoId)
    if (p) return p
  }
  const padrao = modelos.find(m => m.is_default)
  if (padrao) return padrao
  let antigo: T | null = null
  for (const m of modelos) {
    if (!antigo || m.created_at < antigo.created_at) antigo = m
  }
  return antigo
}

export function normalizarRespostas(r: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(r)) {
    const t = typeof v === 'string' ? v.trim() : ''
    if (t) out[k] = t
  }
  return out
}

export function respostasIguais(a: Record<string, string>, b: Record<string, string>): boolean {
  const na = normalizarRespostas(a)
  const nb = normalizarRespostas(b)
  const ka = Object.keys(na)
  if (ka.length !== Object.keys(nb).length) return false
  return ka.every(k => na[k] === nb[k])
}

/** Valor (já aparado) válido para a pergunta; texto sempre vale. */
export function valorValido(p: AnamnesisQuestion, v: string): boolean {
  if (p.type === 'yesno') return v === 'Sim' || v === 'Não'
  if (p.type === 'options') return (p.options ?? []).includes(v)
  return true
}

/** Respostas anteriores que ainda cabem no modelo atual. */
export function respostasLevadas(
  anteriores: Record<string, string>, perguntas: AnamnesisQuestion[],
): Record<string, string> {
  const norm = normalizarRespostas(anteriores)
  const out: Record<string, string> = {}
  for (const p of perguntas) {
    const v = norm[p.id]
    if (v !== undefined && valorValido(p, v)) out[p.id] = v
  }
  return out
}
