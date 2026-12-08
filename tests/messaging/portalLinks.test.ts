import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const garantir = vi.fn()
vi.mock('@/lib/portal/links', () => ({
  garantirLinkPortal: (...a: unknown[]) => garantir(...a),
  portalUrl: (t: string) => `https://x/p/${t}`,
}))

import { carregarLinksPortal, carregarFichasPendentes } from '@/lib/messaging/cycle'
import type { PlanInput } from '@/lib/messaging/schedule'

const patient = (id: string, birthdate: string | null = '1990-01-01') => ({
  id, name: id, phone: null, whatsapp: '11987654321', birthdate, whatsapp_opt_out: false,
})

function fakeAdmin(existentes: { patient_id: string; token: string }[], plano = true) {
  const rpc = vi.fn(async () => ({ data: plano, error: null }))
  const inSpy = vi.fn(async () => ({ data: existentes, error: null }))
  const chain = { select: () => chain, eq: () => chain, is: () => chain, in: inSpy }
  const from = vi.fn(() => chain)
  return { admin: { rpc, from } as unknown as SupabaseClient, rpc, from, inSpy }
}

function input(over: Partial<PlanInput> = {}): PlanInput {
  return {
    settings: [{ type: 'reminder', enabled: true, template: 'Oi {portal}', config: {} }],
    patients: new Map([['p1', patient('p1')], ['p2', patient('p2')], ['p3', patient('p3')], ['p4', patient('p4', null)]]),
    upcoming: [
      { id: 'a1', patient_id: 'p1', start_time: '', status: 'confirmed', professional_name: null },
      { id: 'a2', patient_id: 'p2', start_time: '', status: 'confirmed', professional_name: null },
      { id: 'a4', patient_id: 'p4', start_time: '', status: 'confirmed', professional_name: null },
    ],
    payments: [{ id: 'x', patient_id: 'p3', amount: 1, due_date: '2026-01-01', status: 'pending', invoice_url: null, provider_state: 'active' }],
    portalLinks: new Map(),
    fichaPendente: new Set<string>(),
    cfg: { timezone: 'America/Sao_Paulo' },
    now: new Date('2026-11-03T13:00:00Z'),
    ...over,
  } as unknown as PlanInput
}

const ON = { enabled: true }

describe('carregarLinksPortal', () => {
  beforeEach(() => { garantir.mockReset(); garantir.mockImplementation(async (_a, _c, id: string) => ({ url: `https://x/p/novo-${id}` })) })

  it('quem já tem link não chama a RPC; quem não tem recebe; só consulta próxima e com birthdate', async () => {
    const { admin } = fakeAdmin([{ patient_id: 'p1', token: 'T1' }])
    const inp = input()
    await carregarLinksPortal(admin, 'c1', ON, inp)
    expect(garantir).toHaveBeenCalledTimes(1)
    expect(garantir).toHaveBeenCalledWith(admin, 'c1', 'p2')
    expect(inp.portalLinks.get('p1')).toBe('https://x/p/T1')
    expect(inp.portalLinks.get('p2')).toBe('https://x/p/novo-p2')
    expect(inp.portalLinks.has('p3')).toBe(false) // só aparece em payments
    expect(inp.portalLinks.has('p4')).toBe(false) // sem birthdate
  })

  it('falha em um paciente não derruba os outros nem loga dados do paciente', async () => {
    const { admin } = fakeAdmin([])
    garantir.mockRejectedValueOnce(new Error('boom'))
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const inp = input()
    await carregarLinksPortal(admin, 'c1', ON, inp)
    expect(inp.portalLinks.has('p1')).toBe(false)
    expect(inp.portalLinks.get('p2')).toBe('https://x/p/novo-p2')
    expect(err).toHaveBeenCalledWith('[cron] portal link', 'c1', 'boom')
    err.mockRestore()
  })

  it('portal desligado, fora do plano ou sem {portal} nos modelos: nada é consultado', async () => {
    for (const [cfg, plano, tpl] of [[{ enabled: false }, true, 'Oi {portal}'], [ON, false, 'Oi {portal}'], [ON, true, 'Oi']] as const) {
      const f = fakeAdmin([], plano)
      await carregarLinksPortal(f.admin, 'c1', cfg, input({ settings: [{ type: 'reminder', enabled: true, template: tpl, config: {} }] }))
      expect(f.from).not.toHaveBeenCalled()
    }
    expect(garantir).not.toHaveBeenCalled()
  })

  it('sem {portal} nos modelos mas com ficha pendente: busca os links', async () => {
    const { admin } = fakeAdmin([{ patient_id: 'p1', token: 'T1' }])
    const inp = input({
      settings: [{ type: 'confirmation', enabled: true, template: 'Oi', config: {} }],
      fichaPendente: new Set(['p1']),
    })
    await carregarLinksPortal(admin, 'c1', ON, inp)
    expect(inp.portalLinks.get('p1')).toBe('https://x/p/T1')
  })

  it('sem {portal} nos modelos: busca e cria link só para quem tem ficha pendente', async () => {
    const { admin, inSpy } = fakeAdmin([])
    const inp = input({
      settings: [{ type: 'confirmation', enabled: true, template: 'Oi', config: {} }],
      fichaPendente: new Set(['p2']),
    })
    await carregarLinksPortal(admin, 'c1', ON, inp)
    expect(inSpy).toHaveBeenCalledTimes(1)
    expect(inSpy).toHaveBeenCalledWith('patient_id', ['p2'])
    expect(garantir).toHaveBeenCalledTimes(1)
    expect(garantir).toHaveBeenCalledWith(admin, 'c1', 'p2')
    expect([...inp.portalLinks.keys()]).toEqual(['p2'])
  })

  it('com {portal} em algum modelo: todos os pacientes das consultas próximas, como antes', async () => {
    const { admin } = fakeAdmin([])
    const inp = input({ fichaPendente: new Set(['p2']) })
    await carregarLinksPortal(admin, 'c1', ON, inp)
    expect(garantir).toHaveBeenCalledTimes(2)
  })
})

const CONF = [{ type: 'confirmation', enabled: true, template: 'Oi', config: {} }]
const ON_FICHA = { enabled: true, ficha_saude: true }

/** Admin falso: clinics de modelos, anamneses (por patient_id) e RPC do plano. */
function fakeFicha(opts: { modelos?: number; anamneses?: { patient_id: string; created_at: string }[]; erro?: boolean; plano?: boolean } = {}) {
  const { modelos = 1, anamneses = [], erro = false, plano = true } = opts
  const rpc = vi.fn(async () => ({ data: plano, error: null }))
  const chamadas: { tabela: string; metodo: string; args: unknown[] }[] = []
  const from = vi.fn((tabela: string) => {
    const chain: Record<string, unknown> = {}
    const res = () => {
      if (erro) return { data: null, error: { message: 'boom' } }
      if (tabela === 'anamnesis_templates') return { data: Array.from({ length: modelos }, (_, i) => ({ id: `m${i}` })), error: null }
      return { data: anamneses, error: null }
    }
    for (const k of ['select', 'eq', 'order', 'in', 'limit']) {
      chain[k] = (...args: unknown[]) => { chamadas.push({ tabela, metodo: k, args }); return chain }
    }
    chain.then = (ok: (v: unknown) => unknown, err: (e: unknown) => unknown) => Promise.resolve(res()).then(ok, err)
    return chain
  })
  return { admin: { rpc, from } as unknown as SupabaseClient, rpc, from, chamadas }
}

function inputFicha(over: Partial<PlanInput> = {}): PlanInput {
  return input({
    settings: CONF as never,
    upcoming: [
      { id: 'a1', patient_id: 'p1', start_time: '', status: 'scheduled', professional_name: null },
      { id: 'a4', patient_id: 'p4', start_time: '', status: 'scheduled', professional_name: null },
      { id: 'a2', patient_id: 'p2', start_time: '', status: 'confirmed', professional_name: null },
    ] as never,
    ...over,
  })
}

describe('carregarFichasPendentes', () => {
  it('sem anamnese: pendente; só paciente com birthdate e consulta scheduled', async () => {
    const f = fakeFicha()
    const inp = inputFicha()
    await carregarFichasPendentes(f.admin, 'c1', ON_FICHA, inp)
    expect([...inp.fichaPendente]).toEqual(['p1'])
  })

  it('anamnese de 1 mês: não pendente; de 7 meses: pendente (usa a mais recente)', async () => {
    let f = fakeFicha({ anamneses: [{ patient_id: 'p1', created_at: '2026-10-03T12:00:00Z' }] })
    let inp = inputFicha()
    await carregarFichasPendentes(f.admin, 'c1', ON_FICHA, inp)
    expect(inp.fichaPendente.size).toBe(0)

    f = fakeFicha({ anamneses: [
      { patient_id: 'p1', created_at: '2026-04-01T12:00:00Z' },
      { patient_id: 'p1', created_at: '2026-10-03T12:00:00Z' },
    ] })
    inp = inputFicha()
    await carregarFichasPendentes(f.admin, 'c1', ON_FICHA, inp)
    expect(inp.fichaPendente.size).toBe(0)

    f = fakeFicha({ anamneses: [{ patient_id: 'p1', created_at: '2026-04-01T12:00:00Z' }] })
    inp = inputFicha()
    await carregarFichasPendentes(f.admin, 'c1', ON_FICHA, inp)
    expect([...inp.fichaPendente]).toEqual(['p1'])
  })

  it('anamneses vêm da mais nova para a mais antiga (o limite de linhas nunca corta a mais nova)', async () => {
    const f = fakeFicha()
    await carregarFichasPendentes(f.admin, 'c1', ON_FICHA, inputFicha())
    const ordem = f.chamadas.filter((c) => c.tabela === 'anamneses' && c.metodo === 'order')
    expect(ordem).toEqual([{ tabela: 'anamneses', metodo: 'order', args: ['created_at', { ascending: false }] }])
  })

  it('ficha_saude desligada, portal desligado, sem confirmação ativa, fora do plano ou sem modelo: vazio', async () => {
    const casos: [unknown, ReturnType<typeof fakeFicha>, Partial<PlanInput>][] = [
      [{ enabled: true, ficha_saude: false }, fakeFicha(), {}],
      [{ enabled: false, ficha_saude: true }, fakeFicha(), {}],
      [ON_FICHA, fakeFicha(), { settings: [{ type: 'confirmation', enabled: false, template: 'Oi', config: {} }] as never }],
      [ON_FICHA, fakeFicha({ plano: false }), {}],
      [ON_FICHA, fakeFicha({ modelos: 0 }), {}],
    ]
    for (const [cfg, f, over] of casos) {
      const inp = inputFicha(over)
      await carregarFichasPendentes(f.admin, 'c1', cfg, inp)
      expect(inp.fichaPendente.size).toBe(0)
    }
  })

  it('erro do banco: não lança, conjunto vazio, loga só a mensagem', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const f = fakeFicha({ erro: true })
    const inp = inputFicha()
    await expect(carregarFichasPendentes(f.admin, 'c1', ON_FICHA, inp)).resolves.toBeUndefined()
    expect(inp.fichaPendente.size).toBe(0)
    expect(err).toHaveBeenCalledWith('[cron] ficha', 'c1', 'boom')
    err.mockRestore()
  })
})
