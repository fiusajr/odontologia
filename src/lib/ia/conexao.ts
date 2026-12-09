import type { AiTier } from '@/types'
import { AiError, aiErrorResponse } from './erros'
import { TEXT_MODELS } from './modelos'
import type { AiClient } from './openai'
import {
  custoCentavos, evolucoesRestantes, limiteCentavos, percentualUsado,
  type AiFonte, type ConsumoModelo, type UsoIa,
} from './franquia'
import { monthStartIso, summarizeUsage, type UsageRow } from './uso'

export interface AiDeps {
  getStored(clinicId: string): Promise<{ api_key: string | null; api_key_last4: string | null; model_tier: AiTier; voice_commands: boolean } | null>
  save(row: { clinic_id: string; api_key: string; api_key_last4: string; model_tier: AiTier; updated_at: string }): Promise<void>
  remove(clinicId: string): Promise<void>
  setVoice(clinicId: string, ativo: boolean): Promise<void>
  listUsage(clinicId: string, fromIso: string): Promise<UsageRow[]>
  makeClient(apiKey: string): AiClient
  /** Franquia mensal do plano, em centavos de R$ (0 = sem IA incluída). */
  franquiaCentavos(clinicId: string): Promise<number>
  /** Consumo da plataforma pela clínica desde `desdeIso`, por modelo. */
  consumoPlataforma(clinicId: string, desdeIso: string): Promise<ConsumoModelo[]>
  platformKey: string | null
  cotacao: number
}

type SaveResult = { ok: true } | { ok: false; status: number; error: string }

const TIERS: AiTier[] = ['economico', 'caprichado']

export async function saveAiConnection(
  clinicId: string,
  input: { apiKey?: unknown; modelTier?: unknown },
  deps: AiDeps,
): Promise<SaveResult> {
  const stored = await deps.getStored(clinicId)

  let tier: AiTier = stored?.model_tier ?? 'economico'
  if (input.modelTier !== undefined && input.modelTier !== null) {
    if (typeof input.modelTier !== 'string' || !TIERS.includes(input.modelTier as AiTier)) {
      return { ok: false, status: 422, error: 'Modelo inválido' }
    }
    tier = input.modelTier as AiTier
  }

  const newKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  let apiKey: string
  let last4: string
  if (newKey) {
    try {
      await deps.makeClient(newKey).testKey()
    } catch (e) {
      const kind = e instanceof AiError ? e.kind : 'unavailable'
      if (kind === 'invalid_key') return { ok: false, status: 422, error: 'Chave inválida' }
      const r = aiErrorResponse(kind)
      return { ok: false, status: r.status, error: r.error }
    }
    apiKey = newKey
    last4 = newKey.slice(-4)
  } else if (stored?.api_key && stored.api_key_last4) {
    apiKey = stored.api_key
    last4 = stored.api_key_last4
  } else {
    return { ok: false, status: 422, error: 'Informe a chave da OpenAI' }
  }

  await deps.save({
    clinic_id: clinicId,
    api_key: apiKey,
    api_key_last4: last4,
    model_tier: tier,
    updated_at: new Date().toISOString(),
  })
  return { ok: true }
}

export type AiAcesso =
  | { ok: true; client: AiClient; model: string; fonte: AiFonte }
  | { ok: false; motivo: 'sem_ia' | 'franquia_esgotada' }

/** Decide qual chave a chamada usa: a própria da clínica, a da plataforma (dentro da franquia) ou nenhuma. */
export async function obterIa(clinicId: string, deps: AiDeps, uso: UsoIa, now: Date = new Date()): Promise<AiAcesso> {
  const stored = await deps.getStored(clinicId)
  if (stored?.api_key) {
    return { ok: true, client: deps.makeClient(stored.api_key), model: TEXT_MODELS[stored.model_tier], fonte: 'propria' }
  }
  if (!deps.platformKey) return { ok: false, motivo: 'sem_ia' }
  const franquia = await deps.franquiaCentavos(clinicId)
  if (franquia <= 0) return { ok: false, motivo: 'sem_ia' }
  const consumo = await deps.consumoPlataforma(clinicId, monthStartIso(now))
  if (custoCentavos(consumo, deps.cotacao) >= limiteCentavos(franquia, uso)) return { ok: false, motivo: 'franquia_esgotada' }
  return { ok: true, client: deps.makeClient(deps.platformKey), model: TEXT_MODELS.economico, fonte: 'plataforma' }
}

/** provisório: removido na Tarefa 6 */
export async function getAiForClinic(
  clinicId: string,
  deps: AiDeps,
): Promise<{ client: AiClient; model: string } | null> {
  const r = await obterIa(clinicId, deps, 'consultorio')
  return r.ok ? { client: r.client, model: r.model } : null
}

export async function getAiView(clinicId: string, deps: AiDeps, now: Date) {
  const [stored, rows] = await Promise.all([deps.getStored(clinicId), deps.listUsage(clinicId, monthStartIso(now))])
  const chavePropria = !!stored?.api_key
  let franquia: null | { incluida: boolean; percentual: number; evolucoesRestantes: number; esgotada: boolean; agenteParado: boolean } = null
  let conectado = chavePropria
  if (!chavePropria) {
    const total = deps.platformKey ? await deps.franquiaCentavos(clinicId) : 0
    const incluida = total > 0
    const usado = incluida ? custoCentavos(await deps.consumoPlataforma(clinicId, monthStartIso(now)), deps.cotacao) : 0
    const esgotada = incluida && usado >= limiteCentavos(total, 'consultorio')
    franquia = {
      incluida,
      percentual: percentualUsado(usado, total),
      evolucoesRestantes: evolucoesRestantes(usado, total, deps.cotacao),
      esgotada,
      agenteParado: incluida && usado >= limiteCentavos(total, 'whatsapp'),
    }
    conectado = incluida && !esgotada
  }
  return {
    conectado,
    chavePropria,
    last4: chavePropria ? (stored?.api_key_last4 ?? null) : null,
    modelTier: stored?.model_tier ?? 'economico',
    usoMes: summarizeUsage(rows),
    vozComando: stored?.voice_commands ?? false,
    franquia,
  }
}

export type AiView = Awaited<ReturnType<typeof getAiView>>

export async function setVozComando(clinicId: string, ativo: unknown, deps: AiDeps, now: Date = new Date()): Promise<SaveResult> {
  if (typeof ativo !== 'boolean') return { ok: false, status: 422, error: 'Valor inválido' }
  if (ativo) {
    const acesso = await obterIa(clinicId, deps, 'consultorio', now)
    const incluida = !!deps.platformKey && (await deps.franquiaCentavos(clinicId)) > 0
    if (!acesso.ok && !incluida) return { ok: false, status: 409, error: 'Conecte a IA antes de ativar o comando de voz' }
  } else if (!(await deps.getStored(clinicId))) {
    return { ok: true }
  }
  await deps.setVoice(clinicId, ativo)
  return { ok: true }
}
