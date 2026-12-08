import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { AnamnesisTemplate } from '@/types'
import type { FichaDeps } from '@/lib/portal/ficha/envio'
import type { PortalDeps } from '@/lib/portal/repo'
import { assinarSessao } from '@/lib/portal/sessao'
import { ERRO_BLOQUEADA } from '@/lib/portal/agenda'
import { INTERNAL_ERROR } from '@/lib/orcamentos/publicoHttp'
import { TOKEN, SEGREDO, linkFalso, depsFalsas } from './fakeDeps'

// Rota POST /p/[token]/api/ficha com a sessão real (cookie assinado) e o banco trocado por falsos.
const estado = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  portal: null as unknown,
  ficha: null as unknown,
}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => (estado.cookie ? { value: estado.cookie } : undefined) }),
}))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({}) }))
vi.mock('@/lib/portal/repo', async (orig) => ({
  ...(await orig<typeof import('@/lib/portal/repo')>()),
  createPortalDeps: () => estado.portal as PortalDeps,
}))
vi.mock('@/lib/portal/ficha/repo', () => ({ createFichaDeps: () => estado.ficha as FichaDeps }))

import { rotaFicha } from '@/lib/portal/rotasAgenda'

const T1 = '11111111-1111-4111-8111-111111111111'
const modelo: AnamnesisTemplate = {
  id: T1, clinic_id: 'cli-1', name: 'Padrão', is_default: true, created_at: '2025-01-01T00:00:00Z',
  questions: [{ id: 'q1', text: 'Alergia?', type: 'yesno' }],
}

function fichaDeps() {
  return {
    modelos: vi.fn(async () => [modelo]),
    ultimaAnamnese: vi.fn(async () => null),
    cadastro: vi.fn(),
    convenios: vi.fn(async () => []),
    salvar: vi.fn(async () => 'nova-id'),
    registrarEvento: vi.fn(async () => {}),
  } satisfies FichaDeps
}

const corpo = {
  dados: { phone: '', email: '', address: null, insurance_plan_id: null, insurance_card: null, insurance_card_valid_until: null },
  ficha: { template_id: T1, answers: { q1: 'Sim' }, nada_mudou: false, revisada_id: null },
}
const pedido = (b: unknown = corpo) =>
  new Request(`https://x.test/p/${TOKEN}/api/ficha`, { method: 'POST', body: typeof b === 'string' ? b : JSON.stringify(b) })
const cookieValido = () => assinarSessao({ l: 'link-1', v: 1, e: Date.now() + 1e9 }, SEGREDO)

async function chamar(b?: unknown) {
  const r = await rotaFicha(pedido(b), TOKEN)
  return { status: r.status, body: await r.json() }
}

let ficha: ReturnType<typeof fichaDeps>

beforeEach(() => {
  process.env.PORTAL_SECRET = SEGREDO
  estado.cookie = cookieValido()
  estado.portal = depsFalsas(linkFalso()).deps
  ficha = fichaDeps()
  estado.ficha = ficha
})

describe('rotaFicha (POST /p/[token]/api/ficha)', () => {
  it('sem sessão: 401 sem tocar na ficha', async () => {
    estado.cookie = undefined
    expect(await chamar()).toEqual({ status: 401, body: { error: 'Sua sessão terminou. Abra o link de novo.' } })
    expect(ficha.modelos).not.toHaveBeenCalled()
    expect(ficha.salvar).not.toHaveBeenCalled()
  })

  it('cookie de outra assinatura: 401', async () => {
    estado.cookie = assinarSessao({ l: 'link-1', v: 1, e: Date.now() + 1e9 }, 'x'.repeat(40))
    expect((await chamar()).status).toBe(401)
    expect(ficha.salvar).not.toHaveBeenCalled()
  })

  it('clínica bloqueada: 403 ERRO_BLOQUEADA sem gravar', async () => {
    estado.portal = depsFalsas(linkFalso({}, { status: 'suspensa' })).deps
    expect(await chamar()).toEqual({ status: 403, body: { error: ERRO_BLOQUEADA } })
    expect(ficha.modelos).not.toHaveBeenCalled()
    expect(ficha.salvar).not.toHaveBeenCalled()
  })

  it('ficha_saude desligada: 403 com a mensagem da ficha', async () => {
    const c = linkFalso().clinic
    estado.portal = depsFalsas(linkFalso({}, { portal_config: { ...c.portal_config, ficha_saude: false } })).deps
    expect(await chamar()).toEqual({ status: 403, body: { error: 'A ficha de saúde não está disponível agora' } })
    expect(ficha.salvar).not.toHaveBeenCalled()
  })

  it('corpo que não é JSON: 422', async () => {
    expect(await chamar('{x')).toEqual({ status: 422, body: { error: 'Confira os dados e tente de novo.' } })
  })

  it('envio válido: 200 com clínica e paciente da sessão', async () => {
    expect(await chamar()).toEqual({ status: 200, body: { ok: true } })
    expect(ficha.salvar).toHaveBeenCalledWith(expect.objectContaining({ clinicId: 'cli-1', patientId: 'pac-1', templateId: T1 }))
  })

  it('falha inesperada: 500 e o log leva só a mensagem', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    ficha.salvar.mockRejectedValueOnce(new Error('boom'))
    expect(await chamar()).toEqual({ status: 500, body: { error: INTERNAL_ERROR } })
    expect(err).toHaveBeenCalledWith('[portal/ficha] falha:', 'boom')
    err.mockRestore()
  })
})
