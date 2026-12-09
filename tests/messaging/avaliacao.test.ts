import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { planejarAvaliacoes } from '@/lib/messaging/cycle'
import { planMessages, staleReason, dedupeKey, type PlanInput } from '@/lib/messaging/schedule'
import { DEFAULT_TEMPLATES, TEMPLATE_VARIABLES, renderTemplate } from '@/lib/messaging/templates'
import { statusDasMensagens } from '@/lib/avaliacao/repo'
import { variablesFor, SETTING_ORDER, SETTING_META, buildPreviewContext } from '@/components/mensagens/helpers'
import type { MessageSetting, PatientRow } from '@/lib/messaging/types'

const NOW = new Date('2026-12-08T13:00:00Z') // 10:00 em São Paulo
const cfg = { window_start: '08:00', window_end: '20:00', daily_limit: 100, timezone: 'America/Sao_Paulo' }
const TOKEN = 'A'.repeat(43)
const MODELO = DEFAULT_TEMPLATES.review

const patient = (o: Partial<PatientRow> = {}): PatientRow => ({
  id: 'p1', name: 'Maria Souza', phone: null, whatsapp: '11987654321', birthdate: null, whatsapp_opt_out: false, ...o,
})

function input(o: Partial<PlanInput> & { review?: Partial<MessageSetting> } = {}): PlanInput {
  const { review, ...rest } = o
  return {
    now: NOW, clinicId: 'c1', clinicName: 'Clínica X', cfg,
    settings: [{ type: 'review', enabled: true, template: MODELO, config: {}, ...review }],
    patients: new Map([['p1', patient()]]),
    upcoming: [], lastCompleted: [], patientsWithFuture: new Set(), payments: [], budgets: [],
    portalLinks: new Map(), fichaPendente: new Set(), ...rest,
  }
}

type Op = { metodo: string; args: unknown[] }
type Res = { data: unknown; error: { message: string; code?: string } | null }
type Handler = (tabela: string, ops: Op[]) => Res

const ONTEM = { id: 'a1', patient_id: 'p1', professional_id: 'd1', start_time: '2026-12-07T14:00:00Z', professionals: { name: 'Dra. Ana' } }

/** Admin falso: cada from() grava as chamadas; o resultado vem do handler quando a cadeia é aguardada. */
function fakeAdmin(over: Partial<Record<string, (ops: Op[]) => Res>> = {}) {
  const chamadas: { tabela: string; ops: Op[] }[] = []
  const padrao: Handler = (tabela, ops) => {
    const tem = (m: string) => ops.some((o) => o.metodo === m)
    if (over[tabela]) return over[tabela]!(ops)
    if (tabela === 'appointments') return { data: [ONTEM], error: null }
    if (tabela === 'appointment_reviews' && tem('insert')) return { data: { id: 'r1' }, error: null }
    if (tabela === 'appointment_reviews') return { data: [], error: null }
    if (tabela === 'messages' && tem('upsert')) return { data: [{ id: 'm1' }], error: null }
    if (tabela === 'messages') return { data: [], error: null }
    return { data: null, error: null }
  }
  const from = vi.fn((tabela: string) => {
    const ops: Op[] = []
    chamadas.push({ tabela, ops })
    const chain: Record<string, unknown> = {}
    for (const k of ['select', 'eq', 'in', 'gte', 'lt', 'lte', 'gt', 'order', 'range', 'insert', 'upsert', 'update', 'delete', 'is', 'not', 'limit']) {
      chain[k] = (...args: unknown[]) => { ops.push({ metodo: k, args }); return chain }
    }
    chain.single = (...args: unknown[]) => { ops.push({ metodo: 'single', args }); return chain }
    chain.then = (ok: (v: unknown) => unknown, err: (e: unknown) => unknown) =>
      Promise.resolve().then(() => padrao(tabela, ops)).then(ok, err)
    return chain
  })
  const admin = { from } as unknown as SupabaseClient
  const op = (tabela: string, metodo: string) =>
    chamadas.filter((c) => c.tabela === tabela).flatMap((c) => c.ops.filter((o) => o.metodo === metodo))
  return { admin, from, chamadas, op }
}

describe('planejarAvaliacoes', () => {
  const envAntes = { PUBLIC_APP_URL: process.env.PUBLIC_APP_URL, APP_URL: process.env.APP_URL }
  beforeEach(() => {
    process.env.PUBLIC_APP_URL = 'https://app.exemplo/'
    delete process.env.APP_URL
  })
  afterEach(() => {
    process.env.PUBLIC_APP_URL = envAntes.PUBLIC_APP_URL
    if (envAntes.APP_URL === undefined) delete process.env.APP_URL
    else process.env.APP_URL = envAntes.APP_URL
    vi.restoreAllMocks()
  })

  it('configuração desligada: devolve 0 e não consulta nada', async () => {
    const f = fakeAdmin()
    expect(await planejarAvaliacoes(f.admin, 'c1', input({ review: { enabled: false } }), NOW, () => TOKEN)).toBe(0)
    expect(f.from).not.toHaveBeenCalled()
  })

  it('sem configuração review: devolve 0', async () => {
    const f = fakeAdmin()
    expect(await planejarAvaliacoes(f.admin, 'c1', input({ settings: [] }), NOW, () => TOKEN)).toBe(0)
    expect(f.from).not.toHaveBeenCalled()
  })

  it('modelo sem {avaliacao}: devolve 0 e não consulta nada', async () => {
    const f = fakeAdmin()
    expect(await planejarAvaliacoes(f.admin, 'c1', input({ review: { template: 'Oi {paciente}' } }), NOW, () => TOKEN)).toBe(0)
    expect(f.from).not.toHaveBeenCalled()
  })

  it('caso feliz: cria a avaliação e a mensagem com o link /a/<token>', async () => {
    const f = fakeAdmin()
    const n = await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)
    expect(n).toBe(1)

    // consultas concluídas na janela (3 dias até ontem, no fuso)
    const consultas = f.chamadas.find((c) => c.tabela === 'appointments')!.ops
    expect(consultas).toContainEqual({ metodo: 'eq', args: ['clinic_id', 'c1'] })
    expect(consultas).toContainEqual({ metodo: 'eq', args: ['status', 'completed'] })
    expect(consultas).toContainEqual({ metodo: 'gte', args: ['start_time', '2026-12-05T03:00:00.000Z'] })
    expect(consultas).toContainEqual({ metodo: 'lt', args: ['start_time', '2026-12-08T03:00:00.000Z'] })

    const [ins] = f.op('appointment_reviews', 'insert')
    const linha = ins.args[0] as Record<string, unknown>
    expect(linha).toMatchObject({
      clinic_id: 'c1', patient_id: 'p1', appointment_id: 'a1', professional_id: 'd1',
      appointment_date: '2026-12-07', dedupe_key: 'review:p1:2026-12-07', token: TOKEN,
      expires_at: '2026-12-15T13:00:00.000Z',
    })
    expect((linha.token as string)).toHaveLength(43)

    const [up] = f.op('messages', 'upsert')
    const msg = (Array.isArray(up.args[0]) ? (up.args[0] as unknown[])[0] : up.args[0]) as Record<string, unknown>
    expect(msg).toMatchObject({
      clinic_id: 'c1', patient_id: 'p1', appointment_id: 'a1', payment_id: null, budget_id: null,
      type: 'review', phone: '5511987654321', dedupe_key: 'review:p1:2026-12-07',
      scheduled_for: '2026-12-08T11:00:00.000Z', expires_at: '2026-12-15T13:00:00.000Z',
      status: 'queued', direction: 'out', attempts: 0,
    })
    expect(msg.body).toBe(`Olá, Maria! Como foi sua consulta na Clínica X? Sua opinião ajuda muito: https://app.exemplo/a/${TOKEN}`)
    expect(up.args[1]).toEqual({ onConflict: 'clinic_id,dedupe_key', ignoreDuplicates: true })
  })

  it('token real tem 43 caracteres base64url', async () => {
    const { newToken } = await import('@/lib/orcamentos/links')
    const f = fakeAdmin()
    await planejarAvaliacoes(f.admin, 'c1', input(), NOW, newToken)
    const [ins] = f.op('appointment_reviews', 'insert')
    expect((ins.args[0] as { token: string }).token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('dedupe_key repetida (23505): pula o candidato sem mensagem', async () => {
    const f = fakeAdmin({
      appointment_reviews: (ops) => ops.some((o) => o.metodo === 'insert')
        ? { data: null, error: { message: 'duplicate key value', code: '23505' } }
        : { data: [], error: null },
    })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(0)
    expect(f.op('messages', 'upsert')).toHaveLength(0)
    expect(err).not.toHaveBeenCalled()
  })

  it('paciente com opt-out: nada é inserido', async () => {
    const f = fakeAdmin()
    const n = await planejarAvaliacoes(f.admin, 'c1', input({ patients: new Map([['p1', patient({ whatsapp_opt_out: true })]]) }), NOW, () => TOKEN)
    expect(n).toBe(0)
    expect(f.op('appointment_reviews', 'insert')).toHaveLength(0)
    expect(f.op('messages', 'upsert')).toHaveLength(0)
  })

  it('paciente sem telefone: nada é inserido', async () => {
    const f = fakeAdmin()
    const n = await planejarAvaliacoes(f.admin, 'c1', input({ patients: new Map([['p1', patient({ whatsapp: null, phone: null })]]) }), NOW, () => TOKEN)
    expect(n).toBe(0)
    expect(f.op('appointment_reviews', 'insert')).toHaveLength(0)
  })

  it('erro na leitura das consultas: devolve 0, não lança e loga só a mensagem', async () => {
    const f = fakeAdmin({ appointments: () => ({ data: null, error: { message: 'boom' } }) })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).resolves.toBe(0)
    expect(err).toHaveBeenCalledWith('[cron] avaliacao', 'c1', 'boom')
    expect(f.op('appointment_reviews', 'insert')).toHaveLength(0)
  })

  it('erro na leitura dos pedidos anteriores: devolve 0', async () => {
    const f = fakeAdmin({ appointment_reviews: () => ({ data: null, error: { message: 'boom' } }) })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(0)
    expect(err).toHaveBeenCalledWith('[cron] avaliacao', 'c1', 'boom')
  })

  it('pedido enviado há menos de 3 meses bloqueia; lê pedidos desde 3 meses + 7 dias', async () => {
    const f = fakeAdmin({
      appointment_reviews: () => ({
        data: [{ patient_id: 'p1', created_at: '2026-11-01T12:00:00Z', answered_at: null, dedupe_key: 'review:p1:2026-10-31' }],
        error: null,
      }),
      messages: () => ({ data: [{ dedupe_key: 'review:p1:2026-10-31', status: 'sent' }], error: null }),
    })
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(0)
    const leitura = f.chamadas.find((c) => c.tabela === 'appointment_reviews')!.ops
    expect(leitura).toContainEqual({ metodo: 'gte', args: ['created_at', '2026-09-01T13:00:00.000Z'] })
    expect(f.op('messages', 'in')[0].args).toEqual(['dedupe_key', ['review:p1:2026-10-31']])
  })

  it.each(['queued', 'sending'])('pedido anterior em outro dia com mensagem %s bloqueia: nenhuma avaliação nem mensagem', async (st) => {
    const f = fakeAdmin({
      appointment_reviews: (ops) => ops.some((o) => o.metodo === 'insert')
        ? { data: { id: 'r1' }, error: null }
        : { data: [{ patient_id: 'p1', created_at: '2026-12-06T12:00:00Z', answered_at: null, dedupe_key: 'review:p1:2026-12-05' }], error: null },
      messages: (ops) => ops.some((o) => o.metodo === 'upsert')
        ? { data: [{ id: 'm1' }], error: null }
        : { data: [{ dedupe_key: 'review:p1:2026-12-05', status: st }], error: null },
    })
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(0)
    expect(f.op('appointment_reviews', 'insert')).toHaveLength(0)
    expect(f.op('messages', 'upsert')).toHaveLength(0)
  })

  it.each(['cancelled', 'failed'])('pedido anterior com mensagem %s não bloqueia', async (st) => {
    const f = fakeAdmin({
      appointment_reviews: (ops) => ops.some((o) => o.metodo === 'insert')
        ? { data: { id: 'r1' }, error: null }
        : { data: [{ patient_id: 'p1', created_at: '2026-12-06T12:00:00Z', answered_at: null, dedupe_key: 'review:p1:2026-12-05' }], error: null },
      messages: (ops) => ops.some((o) => o.metodo === 'upsert')
        ? { data: [{ id: 'm1' }], error: null }
        : { data: [{ dedupe_key: 'review:p1:2026-12-05', status: st }], error: null },
    })
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(1)
  })

  it('pedido anterior sem mensagem não bloqueia', async () => {
    const f = fakeAdmin({
      appointment_reviews: (ops) => ops.some((o) => o.metodo === 'insert')
        ? { data: { id: 'r1' }, error: null }
        : { data: [{ patient_id: 'p1', created_at: '2026-12-06T12:00:00Z', answered_at: null, dedupe_key: 'review:p1:2026-12-05' }], error: null },
    })
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(1)
  })

  it('pedido anterior cuja mensagem não saiu não bloqueia', async () => {
    const f = fakeAdmin({
      appointment_reviews: (ops) => ops.some((o) => o.metodo === 'insert')
        ? { data: { id: 'r1' }, error: null }
        : { data: [{ patient_id: 'p1', created_at: '2026-11-01T12:00:00Z', answered_at: null, dedupe_key: 'review:p1:2026-10-31' }], error: null },
      messages: (ops) => ops.some((o) => o.metodo === 'upsert')
        ? { data: [{ id: 'm1' }], error: null }
        : { data: [{ dedupe_key: 'review:p1:2026-10-31', status: 'cancelled' }], error: null },
    })
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(1)
  })

  it('erro ao inserir a mensagem: apaga a avaliação criada, loga só o erro e segue', async () => {
    const consultas = [ONTEM, { ...ONTEM, id: 'a2', patient_id: 'p2', start_time: '2026-12-07T15:00:00Z' }]
    let tentativas = 0
    const f = fakeAdmin({
      appointments: () => ({ data: consultas, error: null }),
      appointment_reviews: (ops) => {
        const ins = ops.find((o) => o.metodo === 'insert')
        if (ins) return { data: { id: `r-${(ins.args[0] as { patient_id: string }).patient_id}` }, error: null }
        return { data: [], error: null }
      },
      messages: (ops) => {
        if (!ops.some((o) => o.metodo === 'upsert')) return { data: [], error: null }
        tentativas++
        return tentativas === 1 ? { data: null, error: { message: 'falhou' } } : { data: [{ id: 'm2' }], error: null }
      },
    })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const inp = input({ patients: new Map([['p1', patient()], ['p2', patient({ id: 'p2', name: 'João' })]]) })
    expect(await planejarAvaliacoes(f.admin, 'c1', inp, NOW, () => TOKEN)).toBe(1)
    const apagou = f.chamadas.filter((c) => c.tabela === 'appointment_reviews' && c.ops.some((o) => o.metodo === 'delete'))
    expect(apagou).toHaveLength(1)
    expect(apagou[0].ops).toContainEqual({ metodo: 'eq', args: ['id', 'r-p1'] })
    expect(apagou[0].ops).toContainEqual({ metodo: 'eq', args: ['clinic_id', 'c1'] })
    expect(err).toHaveBeenCalledWith('[cron] avaliacao', 'c1', 'falhou')
    for (const call of err.mock.calls) expect(JSON.stringify(call)).not.toMatch(/Maria|João|p1|p2|5511/)
  })

  it('mensagem já existia e ainda na fila: troca o texto pelo link novo e mantém a avaliação', async () => {
    const f = fakeAdmin({
      messages: (ops) => {
        if (ops.some((o) => o.metodo === 'upsert')) return { data: [], error: null } // nada inserido
        if (ops.some((o) => o.metodo === 'update')) return { data: [{ id: 'm-antiga' }], error: null }
        return { data: [], error: null }
      },
    })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(1)

    const atualizou = f.chamadas.filter((c) => c.tabela === 'messages' && c.ops.some((o) => o.metodo === 'update'))
    expect(atualizou).toHaveLength(1)
    const ops = atualizou[0].ops
    const [upd] = ops.filter((o) => o.metodo === 'update')
    expect(upd.args[0]).toEqual({
      body: `Olá, Maria! Como foi sua consulta na Clínica X? Sua opinião ajuda muito: https://app.exemplo/a/${TOKEN}`,
    })
    expect(ops).toContainEqual({ metodo: 'eq', args: ['clinic_id', 'c1'] })
    expect(ops).toContainEqual({ metodo: 'eq', args: ['dedupe_key', 'review:p1:2026-12-07'] })
    expect(ops).toContainEqual({ metodo: 'eq', args: ['status', 'queued'] })

    expect(f.op('appointment_reviews', 'delete')).toHaveLength(0)
    expect(err).not.toHaveBeenCalled()
  })

  it('mensagem já existia e já saiu (ou foi cancelada): apaga a avaliação nova e loga só o erro', async () => {
    const f = fakeAdmin({
      messages: (ops) => {
        if (ops.some((o) => o.metodo === 'upsert')) return { data: [], error: null }
        if (ops.some((o) => o.metodo === 'update')) return { data: [], error: null } // não estava 'queued'
        return { data: [], error: null }
      },
    })
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await planejarAvaliacoes(f.admin, 'c1', input(), NOW, () => TOKEN)).toBe(0)

    const apagou = f.chamadas.filter((c) => c.tabela === 'appointment_reviews' && c.ops.some((o) => o.metodo === 'delete'))
    expect(apagou).toHaveLength(1)
    expect(apagou[0].ops).toContainEqual({ metodo: 'eq', args: ['id', 'r1'] })
    expect(apagou[0].ops).toContainEqual({ metodo: 'eq', args: ['clinic_id', 'c1'] })
    expect(err).toHaveBeenCalledWith('[cron] avaliacao', 'c1', 'mensagem de avaliação já existia')
    for (const call of err.mock.calls) expect(JSON.stringify(call)).not.toMatch(/Maria|p1|5511|AAAA/)
  })
})

describe('statusDasMensagens', () => {
  it('mapeia dedupe_key -> status em lotes de 200', async () => {
    const keys = Array.from({ length: 450 }, (_, i) => `review:p${i}:2026-12-07`)
    const f = fakeAdmin({
      messages: (ops) => {
        const inOp = ops.find((o) => o.metodo === 'in')!
        const lote = inOp.args[1] as string[]
        return { data: lote.map((k) => ({ dedupe_key: k, status: 'sent' })), error: null }
      },
    })
    const m = await statusDasMensagens(f.admin, 'c1', keys)
    expect(m.size).toBe(450)
    expect(m.get('review:p0:2026-12-07')).toBe('sent')
    expect(f.op('messages', 'in').map((o) => (o.args[1] as string[]).length)).toEqual([200, 200, 50])
    expect(f.op('messages', 'eq')).toContainEqual({ metodo: 'eq', args: ['clinic_id', 'c1'] })
  })

  it('lista vazia: não consulta', async () => {
    const f = fakeAdmin()
    expect((await statusDasMensagens(f.admin, 'c1', [])).size).toBe(0)
    expect(f.from).not.toHaveBeenCalled()
  })
})

describe('review fora do planMessages e do staleReason', () => {
  it('planMessages não devolve item review mesmo com a configuração ligada', () => {
    const items = planMessages(input({ lastCompleted: [{ patient_id: 'p1', appointment_id: 'a1', start_time: '2026-12-07T14:00:00Z' }] }))
    expect(items.filter((i) => i.type === 'review')).toHaveLength(0)
  })

  it('dedupeKey review', () => {
    expect(dedupeKey('review', { patientId: 'p1', reviewKey: '2026-12-07' })).toBe('review:p1:2026-12-07')
  })

  it('staleReason não cancela review por mudança na consulta', () => {
    const item = { type: 'review' as const, dedupe_key: 'review:p1:2026-12-07', expires_at: '2026-12-15T13:00:00Z' }
    expect(staleReason(item, NOW, { appointment: null })).toBeNull()
    expect(staleReason(item, NOW, { appointment: { start_time: '2026-12-09T14:00:00Z', status: 'cancelled' } })).toBeNull()
    expect(staleReason(item, NOW, { patient: { whatsapp_opt_out: true } })).toBe('opt_out')
    expect(staleReason(item, new Date('2026-12-16T00:00:00Z'), {})).toBe('expired')
  })
})

describe('templates e editor', () => {
  it('renderTemplate substitui {avaliacao}', () => {
    expect(TEMPLATE_VARIABLES).toContain('avaliacao')
    expect(renderTemplate('Avalie: {avaliacao}', { avaliacao: 'https://x/a/T' })).toBe('Avalie: https://x/a/T')
  })

  it('modelo padrão review', () => {
    expect(DEFAULT_TEMPLATES.review).toBe('Olá, {paciente}! Como foi sua consulta na {clinica}? Sua opinião ajuda muito: {avaliacao}')
  })

  it('variablesFor: avaliacao só para review; review sem link/portal', () => {
    expect(variablesFor('review', TEMPLATE_VARIABLES)).toContain('avaliacao')
    expect(variablesFor('review', TEMPLATE_VARIABLES)).not.toContain('link')
    expect(variablesFor('review', TEMPLATE_VARIABLES)).not.toContain('portal')
    expect(variablesFor('confirmation', TEMPLATE_VARIABLES)).not.toContain('avaliacao')
  })

  it('cartão review no fim, com título e descrição fixos', () => {
    expect(SETTING_ORDER[SETTING_ORDER.length - 1]).toBe('review')
    expect(SETTING_META.review).toEqual({
      title: 'Avaliação após a consulta',
      description: 'No dia seguinte à consulta concluída, pede uma nota de 1 a 5. No máximo uma vez a cada 3 meses por paciente.',
    })
  })

  it('prévia tem link de exemplo para {avaliacao}', () => {
    expect(buildPreviewContext('C', 'America/Sao_Paulo', NOW).avaliacao).toMatch(/^https:\/\/exemplo\/a\//)
  })
})
