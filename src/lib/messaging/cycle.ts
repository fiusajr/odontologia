import type { SupabaseClient } from '@supabase/supabase-js'
import type { WhatsAppProvider } from '@/lib/whatsapp/provider'
import { normalizeMessagingConfig } from './config'
import { fetchAll, loadPlanInput } from './cycleData'
import { createSupabaseQueueRepo } from './repo'
import { messageTarget, planMessages, staleReason, type PlanInput } from './schedule'
import { buildContext, renderTemplate } from './templates'
import { windowStartToday } from './window'
import { newToken } from '@/lib/orcamentos/links'
import { DIAS_VALIDADE, MESES_INTERVALO, escolherCandidatos, janelaConsultas, modeloValido } from '@/lib/avaliacao/regras'
import {
  apagarAvaliacao, avaliacaoUrl, consultasConcluidas, inserirAvaliacao, pedidosDesde, statusDasMensagens,
} from '@/lib/avaliacao/repo'
import { garantirLinkPortal, portalUrl } from '@/lib/portal/links'
import { normalizePortalConfig } from '@/lib/portal/config'
import { situacaoFicha } from '@/lib/portal/ficha/regra'
import { clinicaBloqueada, modulosDoPlanoEmbutido, type Situacao } from '@/lib/plataforma/situacao'
import { processQueue, type ProcessResult } from './sender'
import type { MessageKind, MessageSetting, MessagingConfig } from './types'

export interface ClinicCycleResult {
  planned: number
  cancelled: number
  sent: number
  failed: number
  skippedReason?: string
  error?: string
}

interface QueuedRow {
  id: string
  type: MessageKind
  dedupe_key: string | null
  expires_at: string | null
  appointment_id: string | null
  patient_id: string | null
  payment_id: string | null
  budget_id: string | null
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

async function byIds<T extends { id: string }>(
  admin: SupabaseClient,
  clinicId: string,
  table: string,
  columns: string,
  ids: string[],
): Promise<Map<string, T>> {
  const map = new Map<string, T>()
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await admin.from(table).select(columns).eq('clinic_id', clinicId).in('id', ids.slice(i, i + 200))
    check(error)
    for (const r of (data ?? []) as unknown as T[]) map.set(r.id, r)
  }
  return map
}

/** Link ativo (não revogado) de cada orçamento informado. */
async function activeLinkIds(admin: SupabaseClient, clinicId: string, budgetIds: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  for (let i = 0; i < budgetIds.length; i += 200) {
    const { data, error } = await admin
      .from('budget_links')
      .select('id, budget_id')
      .eq('clinic_id', clinicId)
      .is('revoked_at', null)
      .in('budget_id', budgetIds.slice(i, i + 200))
    check(error)
    for (const r of (data ?? []) as { id: string; budget_id: string }[]) map.set(r.budget_id, r.id)
  }
  return map
}

const PORTAL_LINKS_POR_CICLO = 200
/** Ids por .in() (vai na URL do PostgREST; 100 UUIDs mantém a URL curta). */
const PORTAL_IN_CHUNK = 100

/**
 * Preenche input.portalLinks quando o portal está ligado, no plano e algum modelo ativo usa {portal}
 * ou há ficha pendente. Só pacientes de consultas próximas (confirmação/lembrete); sem {portal} nos
 * modelos, só os de ficha pendente (a linha da ficha é o único uso do link). Os links que já existem vêm numa única
 * consulta; só quem não tem link chama garantirLinkPortal (sequencial, até 200 por ciclo).
 * Nunca derruba o ciclo: falha em um paciente só tira a linha da mensagem dele (loga só a mensagem de erro).
 */
export async function carregarLinksPortal(
  admin: SupabaseClient,
  clinicId: string,
  portalConfig: unknown,
  input: PlanInput,
): Promise<void> {
  try {
    if (!normalizePortalConfig(portalConfig).enabled) return
    const usaPortal = input.settings.some((s) => s.enabled && s.template.includes('{portal}'))
    if (!input.fichaPendente.size && !usaPortal) return
    const plano = await admin.rpc('modulo_no_plano', { p_clinic: clinicId, p_modulo: 'portal_paciente' })
    if (plano.error || plano.data !== true) return
    const alvos = [...new Set(input.upcoming.map((a) => a.patient_id))]
      .filter((id) => input.patients.get(id)?.birthdate && (usaPortal || input.fichaPendente.has(id)))
    if (!alvos.length) return

    for (let i = 0; i < alvos.length; i += PORTAL_IN_CHUNK) {
      const { data, error } = await admin
        .from('patient_portal_links')
        .select('patient_id, token')
        .eq('clinic_id', clinicId)
        .is('revoked_at', null)
        .in('patient_id', alvos.slice(i, i + PORTAL_IN_CHUNK))
      check(error)
      for (const r of (data ?? []) as { patient_id: string; token: string }[]) {
        input.portalLinks.set(r.patient_id, portalUrl(r.token))
      }
    }

    const faltam = alvos.filter((id) => !input.portalLinks.has(id)).slice(0, PORTAL_LINKS_POR_CICLO)
    for (const id of faltam) {
      try {
        input.portalLinks.set(id, (await garantirLinkPortal(admin, clinicId, id)).url)
      } catch (err) {
        console.error('[cron] portal link', clinicId, errorMessage(err))
      }
    }
  } catch (err) {
    console.error('[cron] portal links', clinicId, errorMessage(err))
  }
}

/**
 * Preenche input.fichaPendente: pacientes de consultas a confirmar cuja ficha de saúde não existe ou tem
 * mais de 6 meses. Só roda com portal, ficha_saude e confirmação ativos, no plano, e com ao menos um modelo
 * de anamnese na clínica. Nunca derruba o ciclo (loga só a mensagem de erro).
 */
export async function carregarFichasPendentes(
  admin: SupabaseClient,
  clinicId: string,
  portalConfig: unknown,
  input: PlanInput,
): Promise<void> {
  try {
    const cfg = normalizePortalConfig(portalConfig)
    if (!cfg.enabled || !cfg.ficha_saude) return
    if (!input.settings.some((s) => s.enabled && s.type === 'confirmation')) return
    const plano = await admin.rpc('modulo_no_plano', { p_clinic: clinicId, p_modulo: 'portal_paciente' })
    if (plano.error || plano.data !== true) return
    const alvos = [...new Set(input.upcoming.filter((a) => a.status === 'scheduled').map((a) => a.patient_id))]
      .filter((id) => input.patients.get(id)?.birthdate)
    if (!alvos.length) return

    const modelos = await admin.from('anamnesis_templates').select('id').eq('clinic_id', clinicId).limit(1)
    check(modelos.error)
    if (!modelos.data?.length) return

    const ultima = new Map<string, string>()
    for (let i = 0; i < alvos.length; i += PORTAL_IN_CHUNK) {
      const { data, error } = await admin
        .from('anamneses')
        .select('patient_id, created_at')
        .eq('clinic_id', clinicId)
        .in('patient_id', alvos.slice(i, i + PORTAL_IN_CHUNK))
        // Mais nova primeiro: se o limite de linhas do PostgREST cortar o lote, corta as antigas.
        .order('created_at', { ascending: false })
      check(error)
      for (const r of (data ?? []) as { patient_id: string; created_at: string }[]) {
        const atual = ultima.get(r.patient_id)
        if (!atual || r.created_at > atual) ultima.set(r.patient_id, r.created_at)
      }
    }
    for (const id of alvos) {
      if (situacaoFicha(ultima.get(id) ?? null, input.now, input.cfg.timezone) !== 'em_dia') input.fichaPendente.add(id)
    }
  } catch (err) {
    console.error('[cron] ficha', clinicId, errorMessage(err))
  }
}

const DAY_MS = 86_400_000
/** Status da mensagem de um pedido anterior que impede um novo pedido ao mesmo paciente. */
const BLOQUEIA_NOVO_PEDIDO = new Set(['queued', 'sending', 'sent'])

/**
 * Pedido de avaliação: para cada consulta concluída nos últimos dias (regras em avaliacao/regras), cria a
 * linha de appointment_reviews (com token) e a mensagem 'review' com o link /a/<token>. Só com a
 * configuração 'review' ligada e o modelo com {avaliacao}. Devolve quantas mensagens entraram na fila.
 * Nunca derruba o ciclo: falha de leitura devolve 0; falha num candidato pula só ele (loga só a mensagem de erro).
 */
export async function planejarAvaliacoes(
  admin: SupabaseClient,
  clinicId: string,
  input: PlanInput,
  now: Date,
  gerarToken: () => string,
): Promise<number> {
  const setting = input.settings.find((s) => s.type === 'review')
  if (!setting?.enabled || !modeloValido(setting.template)) return 0
  const tz = input.cfg.timezone

  let consultas: Awaited<ReturnType<typeof consultasConcluidas>>
  let anteriores: { patient_id: string; created_at: string; answered_at: string | null; enviada: boolean }[]
  try {
    const { inicio, fim } = janelaConsultas(now, tz)
    consultas = await consultasConcluidas(admin, clinicId, inicio, fim)
    if (!consultas.length) return 0
    const desde = new Date(now.getTime())
    desde.setUTCMonth(desde.getUTCMonth() - MESES_INTERVALO)
    desde.setTime(desde.getTime() - DIAS_VALIDADE * DAY_MS)
    const pedidos = await pedidosDesde(admin, clinicId, desde)
    const status = await statusDasMensagens(admin, clinicId, pedidos.map((p) => p.dedupe_key))
    anteriores = pedidos.map((p) => ({
      patient_id: p.patient_id,
      created_at: p.created_at,
      answered_at: p.answered_at,
      // Para a elegibilidade, "enviada" = mensagem na fila, enviando ou enviada: um pedido ainda
      // pendente também bloqueia, senão um segundo pedido (de outro dia) sairia junto.
      // Cancelada, com falha ou sem mensagem não bloqueia. (A taxa de resposta conta só 'sent'.)
      enviada: BLOQUEIA_NOVO_PEDIDO.has(status.get(p.dedupe_key) ?? ''),
    }))
  } catch (err) {
    console.error('[cron] avaliacao', clinicId, errorMessage(err))
    return 0
  }

  const porId = new Map(consultas.map((c) => [c.id, c]))
  const expiresAt = new Date(now.getTime() + DIAS_VALIDADE * DAY_MS).toISOString()
  const scheduledFor = windowStartToday(now, input.cfg).toISOString()
  let planned = 0
  for (const cand of escolherCandidatos(consultas, anteriores, now, tz)) {
    const t = messageTarget(input.patients, cand.patientId)
    if (!t) continue
    let reviewId: string | null = null
    try {
      const token = gerarToken()
      reviewId = await inserirAvaliacao(admin, {
        clinic_id: clinicId,
        patient_id: cand.patientId,
        appointment_id: cand.appointmentId,
        appointment_date: cand.dia,
        professional_id: cand.professionalId,
        dedupe_key: cand.dedupeKey,
        token,
        expires_at: expiresAt,
      })
      if (!reviewId) continue // dedupe_key repetida: já pedido para este dia

      const consulta = porId.get(cand.appointmentId)
      const body = renderTemplate(setting.template, buildContext({
        patient: t.patient,
        clinicName: input.clinicName,
        tz,
        appointment: consulta && {
          id: consulta.id,
          patient_id: consulta.patient_id,
          professional_name: consulta.professional_name,
          start_time: consulta.start_time,
          status: 'completed',
        },
        avaliacao: avaliacaoUrl(token),
      }))
      const { data, error } = await admin
        .from('messages')
        .upsert({
          clinic_id: clinicId,
          patient_id: cand.patientId,
          appointment_id: cand.appointmentId,
          payment_id: null,
          budget_id: null,
          type: 'review',
          phone: t.phone,
          body,
          scheduled_for: scheduledFor,
          expires_at: expiresAt,
          dedupe_key: cand.dedupeKey,
          direction: 'out',
          status: 'queued',
          attempts: 0,
        }, { onConflict: 'clinic_id,dedupe_key', ignoreDuplicates: true })
        .select('id')
      check(error)
      if (!data?.length) {
        // Já havia mensagem com essa chave, com o link de um pedido apagado (ex.: o upsert
        // gravou mas a resposta deu erro). Se ainda está na fila, passa a levar o link novo
        // e a avaliação fica; se já saiu ou foi cancelada, a avaliação nova sobraria sem link.
        const { data: trocadas, error: errTroca } = await admin
          .from('messages')
          .update({ body })
          .eq('clinic_id', clinicId)
          .eq('dedupe_key', cand.dedupeKey)
          .eq('status', 'queued')
          .select('id')
        check(errTroca)
        if (!trocadas?.length) throw new Error('mensagem de avaliação já existia')
      }
      reviewId = null
      planned++
    } catch (err) {
      console.error('[cron] avaliacao', clinicId, errorMessage(err))
      if (reviewId) {
        try {
          await apagarAvaliacao(admin, clinicId, reviewId)
        } catch (e) {
          console.error('[cron] avaliacao', clinicId, errorMessage(e))
        }
      }
    }
  }
  return planned
}

/** Cancela itens 'queued' que deixaram de fazer sentido. Retorna quantos foram cancelados. */
async function cancelStale(
  admin: SupabaseClient,
  clinicId: string,
  now: Date,
  patients: Map<string, { whatsapp_opt_out: boolean }>,
): Promise<number> {
  const rows = await fetchAll<QueuedRow>((from, to) =>
    admin
      .from('messages')
      .select('id, type, dedupe_key, expires_at, appointment_id, patient_id, payment_id, budget_id')
      .eq('clinic_id', clinicId)
      .eq('status', 'queued')
      .not('dedupe_key', 'is', null)
      .order('id')
      .range(from, to),
  )
  if (!rows.length) return 0

  const ids = (pick: (r: QueuedRow) => string | null) =>
    [...new Set(rows.map(pick).filter((v): v is string => !!v))]
  const missingPatients = ids((r) => r.patient_id).filter((id) => !patients.has(id))
  const [appointments, payments, budgetStatus, activeLinks, extraPatients] = await Promise.all([
    byIds<{ id: string; start_time: string; status: string; block_notified_at: string | null }>(
      admin, clinicId, 'appointments', 'id, start_time, status, block_notified_at', ids((r) => r.appointment_id)),
    byIds<{ id: string; status: string }>(admin, clinicId, 'payments', 'id, status', ids((r) => r.payment_id)),
    byIds<{ id: string; status: string }>(admin, clinicId, 'budgets', 'id, status', ids((r) => r.budget_id)),
    activeLinkIds(admin, clinicId, ids((r) => r.budget_id)),
    byIds<{ id: string; whatsapp_opt_out: boolean }>(
      admin, clinicId, 'patients', 'id, whatsapp_opt_out', missingPatients),
  ])

  const byReason = new Map<string, string[]>()
  for (const row of rows) {
    const reason = staleReason(row, now, {
      appointment: row.appointment_id ? (appointments.get(row.appointment_id) ?? null) : null,
      payment: row.payment_id ? (payments.get(row.payment_id) ?? null) : null,
      budget: row.budget_id
        ? { status: budgetStatus.get(row.budget_id)?.status ?? 'missing', active_link_id: activeLinks.get(row.budget_id) ?? null }
        : null,
      patient: row.patient_id
        ? (patients.get(row.patient_id) ?? extraPatients.get(row.patient_id) ?? null)
        : null,
    })
    if (reason) byReason.set(reason, [...(byReason.get(reason) ?? []), row.id])
  }

  let cancelled = 0
  for (const [reason, ids] of byReason) {
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200)
      const { data, error: upErr } = await admin
        .from('messages')
        // block_notice: solta a chave para a rotina poder replanejar se o aviso for desfeito
        .update(reason === 'block_notice'
          ? { status: 'cancelled', error: reason, dedupe_key: null }
          : { status: 'cancelled', error: reason })
        .in('id', chunk)
        .eq('status', 'queued')
        .select('id')
      check(upErr) // falhar aqui impede o envio desta clínica no ciclo
      cancelled += data?.length ?? 0
    }
  }
  return cancelled
}

interface Conn {
  clinic_id: string
  instance: string
  token: string
}

interface Prepared {
  cfg: MessagingConfig
  planned: number
  cancelled: number
  /** Clínica bloqueada pela situação: nada é planejado nem enviado. */
  blocked?: boolean
  /** Mensagens fora do plano da clínica: nada é planejado nem enviado. */
  foraDoPlano?: boolean
}

/** Fase 1 (barata): planeja a fila da clínica e cancela itens que deixaram de fazer sentido. */
async function prepareClinic(admin: SupabaseClient, conn: Conn, now: Date): Promise<Prepared> {
  const clinicId = conn.clinic_id
  const [clinicRes, settingsRes] = await Promise.all([
    admin.from('clinics').select('name, messaging_config, portal_config, status, trial_ends_at, plans(modules)').eq('id', clinicId).single(),
    admin.from('message_settings').select('type, enabled, template, config').eq('clinic_id', clinicId),
  ])
  check(clinicRes.error)
  check(settingsRes.error)
  const clinic = clinicRes.data as {
    name: string; messaging_config: unknown; portal_config: unknown; status: Situacao; trial_ends_at: string | null; plans: unknown
  }
  const cfg = normalizeMessagingConfig(clinic.messaging_config)
  if (clinicaBloqueada({ status: clinic.status, trialEndsAt: clinic.trial_ends_at }, now)) {
    return { cfg, planned: 0, cancelled: 0, blocked: true }
  }
  if (!modulosDoPlanoEmbutido(clinic.plans).includes('mensagens')) {
    return { cfg, planned: 0, cancelled: 0, foraDoPlano: true }
  }
  const settings = (settingsRes.data ?? []) as MessageSetting[]

  const input = await loadPlanInput(admin, {
    clinicId,
    clinicName: clinic.name,
    cfg,
    settings,
    now,
  })
  await carregarFichasPendentes(admin, clinicId, clinic.portal_config, input)
  await carregarLinksPortal(admin, clinicId, clinic.portal_config, input)
  const items = planMessages(input)
  if (items.length) {
    const rows = items.map((i) => ({
      ...i,
      scheduled_for: i.scheduled_for.toISOString(),
      expires_at: i.expires_at ? i.expires_at.toISOString() : null,
      direction: 'out',
      status: 'queued',
      attempts: 0,
    }))
    const { error } = await admin
      .from('messages')
      .upsert(rows, { onConflict: 'clinic_id,dedupe_key', ignoreDuplicates: true })
    check(error)
  }
  const avaliacoes = await planejarAvaliacoes(admin, clinicId, input, now, newToken)

  const cancelled = await cancelStale(admin, clinicId, now, input.patients)
  return { cfg, planned: items.length + avaliacoes, cancelled }
}

/** Fase 2: envia a fila da clínica até o prazo compartilhado. */
function sendClinic(
  admin: SupabaseClient,
  provider: WhatsAppProvider,
  conn: Conn,
  cfg: MessagingConfig,
  deadline: Date,
): Promise<ProcessResult> {
  return processQueue({
    clinicId: conn.clinic_id,
    cfg,
    instance: conn.instance,
    token: conn.token,
    connected: true,
    repo: createSupabaseQueueRepo(admin),
    provider,
    deps: {
      now: () => new Date(),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      random: Math.random,
      deadline,
    },
  })
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Erro desconhecido'
}

export interface CycleSteps<C extends { clinic_id: string }, P extends { planned: number; cancelled: number }> {
  prepare(conn: C): Promise<P>
  send(conn: C, prepared: P): Promise<Pick<ProcessResult, 'sent' | 'failed'> & { skippedReason?: string }>
}

/**
 * Justiça entre clínicas: primeiro prepara todas (em sequência, barato), depois envia todas em paralelo
 * sob o mesmo prazo — uma clínica com fila grande não consome o ciclo das outras. Erro de uma clínica
 * não afeta as demais.
 */
export async function runClinicsFairly<C extends { clinic_id: string }, P extends { planned: number; cancelled: number }>(
  conns: C[],
  steps: CycleSteps<C, P>,
  deadline: Date,
  clock: () => number = Date.now,
): Promise<Record<string, ClinicCycleResult>> {
  const results: Record<string, ClinicCycleResult> = {}
  const ready: { conn: C; prepared: P }[] = []

  for (const conn of conns) {
    if (clock() >= deadline.getTime()) break
    try {
      ready.push({ conn, prepared: await steps.prepare(conn) })
    } catch (err) {
      const message = errorMessage(err)
      console.error('[cron] clinic', conn.clinic_id, message)
      results[conn.clinic_id] = { planned: 0, cancelled: 0, sent: 0, failed: 0, error: message }
    }
  }

  const settled = await Promise.allSettled(
    ready.map(({ conn, prepared }) =>
      clock() >= deadline.getTime() ? Promise.resolve(null) : steps.send(conn, prepared),
    ),
  )
  settled.forEach((s, i) => {
    const { conn, prepared } = ready[i]
    const base = { planned: prepared.planned, cancelled: prepared.cancelled, sent: 0, failed: 0 }
    if (s.status === 'rejected') {
      const message = errorMessage(s.reason)
      console.error('[cron] clinic', conn.clinic_id, message)
      results[conn.clinic_id] = { ...base, error: message }
    } else if (s.value === null) {
      results[conn.clinic_id] = { ...base, skippedReason: 'deadline' }
    } else {
      results[conn.clinic_id] = {
        ...base,
        sent: s.value.sent,
        failed: s.value.failed,
        ...(s.value.skippedReason ? { skippedReason: s.value.skippedReason } : {}),
      }
    }
  })
  return results
}

export async function runCycle(
  admin: SupabaseClient,
  provider: WhatsAppProvider,
  now: Date,
  deadline: Date,
): Promise<Record<string, ClinicCycleResult>> {
  const { data, error } = await admin
    .from('whatsapp_connections')
    .select('clinic_id, instance, token')
    .eq('status', 'connected')
  check(error)

  return runClinicsFairly((data ?? []) as Conn[], {
    prepare: (conn) => prepareClinic(admin, conn, now),
    send: (conn, prepared) =>
      prepared.blocked
        ? Promise.resolve({ sent: 0, failed: 0, skippedReason: 'blocked' })
        : prepared.foraDoPlano
        ? Promise.resolve({ sent: 0, failed: 0, skippedReason: 'fora_do_plano' })
        : sendClinic(admin, provider, conn, prepared.cfg, deadline),
  }, deadline)
}
