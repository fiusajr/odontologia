import { describe, expect, it, vi } from 'vitest'
import {
  createEquipeDeps,
  listarAvaliacoes,
  resolverAvaliacao,
  type EquipeDeps,
  type RespostaAvaliacoes,
  type LinhaEquipe,
} from '@/lib/avaliacao/equipe'
import { PERMISSOES_DONO } from '@/lib/acesso/cargosProntos'
import type { Permissoes } from '@/lib/acesso/modulos'
import { fakeAdmin } from '../fakeSupabase'

const CLINICA = '00000000-0000-4000-8000-0000000000c1'
const OUTRA = '00000000-0000-4000-8000-0000000000c2'
const ID = '00000000-0000-4000-8000-0000000000a1'
const ID_OUTRA = '00000000-0000-4000-8000-0000000000a2'
const USUARIO = '00000000-0000-4000-8000-0000000000b1'
const AGORA = new Date('2026-12-08T15:00:00.000Z')

type Linha = LinhaEquipe & { clinic_id: string }

function linha(over: Partial<Linha>): Linha {
  return {
    clinic_id: CLINICA,
    id: ID,
    appointment_date: '2026-12-03',
    dedupe_key: 'review:p1:2026-12-03',
    patient_id: 'p1',
    paciente_nome: 'Maria Silva',
    paciente_whatsapp: '5511987654321',
    dentista: 'Dra. Ana',
    rating: null,
    comment: null,
    answered_at: null,
    google_clicked_at: null,
    resolved_at: null,
    ...over,
  }
}

/** Deps em memória com o mesmo "where" das reais: tudo filtrado pela clínica recebida. */
function falsas(linhas: Linha[], status: Record<string, string> = {}, tz = 'America/Sao_Paulo') {
  const deps = {
    fuso: vi.fn(async () => tz),
    pedidosDoPeriodo: vi.fn(async (clinicId: string, de: string, ate: string) =>
      linhas
        .filter((l) => l.clinic_id === clinicId && l.appointment_date >= de && l.appointment_date <= ate)
        .map((l): LinhaEquipe => {
          const copia: Partial<Linha> = { ...l }
          delete copia.clinic_id
          return copia as LinhaEquipe
        }),
    ),
    pendentesDeRetorno: vi.fn(async (clinicId: string) =>
      linhas
        .filter((l) => l.clinic_id === clinicId && l.rating !== null && l.rating <= 3 && l.resolved_at === null)
        .map((l): LinhaEquipe => {
          const copia: Partial<Linha> = { ...l }
          delete copia.clinic_id
          return copia as LinhaEquipe
        }),
    ),
    statusDasMensagens: vi.fn(async (clinicId: string, keys: string[]) => {
      const m = new Map<string, string>()
      for (const k of keys) if (status[k] && clinicId === CLINICA) m.set(k, status[k])
      return m
    }),
    marcarResolvida: vi.fn(async (clinicId: string, id: string, userId: string, agora: Date) => {
      const l = linhas.find((x) => x.id === id && x.clinic_id === clinicId)
      if (!l || l.rating === null || l.rating > 3 || l.resolved_at !== null) return false
      l.resolved_at = agora.toISOString()
      ;(l as Linha & { resolved_by?: string }).resolved_by = userId
      return true
    }),
    situacao: vi.fn(async (clinicId: string, id: string) => {
      const l = linhas.find((x) => x.id === id && x.clinic_id === clinicId)
      return l ? { rating: l.rating, resolved_at: l.resolved_at } : null
    }),
  } satisfies EquipeDeps
  return deps
}

const SEM_PACIENTES: Permissoes = { ...PERMISSOES_DONO, pacientes: 'none' }
const PACIENTES_LEITURA: Permissoes = { ...PERMISSOES_DONO, pacientes: 'read' }

function params(q: Record<string, string> = {}) {
  return new URLSearchParams(q)
}

describe('listarAvaliacoes', () => {
  const dados = () => [
    linha({ id: 'r1', dedupe_key: 'k1', rating: 5, answered_at: '2026-12-04T12:00:00Z', google_clicked_at: '2026-12-04T12:01:00Z' }),
    linha({ id: 'r2', dedupe_key: 'k2', rating: 2, comment: 'Demorou muito', answered_at: '2026-12-05T12:00:00Z' }),
    linha({ id: 'r3', dedupe_key: 'k3', rating: 3, answered_at: '2026-12-02T12:00:00Z', resolved_at: '2026-12-03T10:00:00Z' }),
    linha({ id: 'r4', dedupe_key: 'k4' }), // enviada, sem resposta
    linha({ id: 'r5', dedupe_key: 'k5' }), // na fila: não entra na taxa
    linha({ id: 'r6', dedupe_key: 'k6' }), // falhou
    linha({ id: 'r7', dedupe_key: 'k7', rating: 1, answered_at: '2026-11-20T12:00:00Z', appointment_date: '2026-11-19' }), // outro mês
    linha({ id: 'x1', clinic_id: OUTRA, dedupe_key: 'k1', rating: 1, answered_at: '2026-12-06T12:00:00Z' }),
  ]
  const status = { k1: 'sent', k2: 'sent', k3: 'sent', k4: 'sent', k5: 'queued', k6: 'failed' }

  it('lista só as respondidas, mais recentes primeiro; o resumo usa todos os pedidos do período', async () => {
    const deps = falsas(dados(), status)
    const r = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'todas' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      deps,
    )
    expect(r.status).toBe(200)
    const body = r.body as RespostaAvaliacoes
    expect(body.itens.map((i) => i.id)).toEqual(['r2', 'r1', 'r3'])
    // 3 respostas; base = 3 respondidas + r4 enviada (r5 na fila e r6 com falha não contam).
    // "Para retornar" não depende do mês: r2 (dezembro) + r7 (novembro).
    expect(body.resumo).toEqual({ media: 3.3, respostas: 3, taxa: 0.75, google: 1, paraRetornar: 2 })
    expect(body.podeResolver).toBe(true)
    const r2 = body.itens.find((i) => i.id === 'r2')
    expect(r2).toEqual({
      id: 'r2',
      appointment_date: '2026-12-03',
      paciente: { id: 'p1', nome: 'Maria Silva', whatsapp: '5511987654321' },
      dentista: 'Dra. Ana',
      rating: 2,
      comment: 'Demorou muito',
      answered_at: '2026-12-05T12:00:00Z',
      google_clicked_at: null,
      resolved_at: null,
      paraRetornar: true,
    })
    expect(body.itens.find((i) => i.id === 'r3')?.paraRetornar).toBe(false)
  })

  it('filtro=retornar traz só notas 1 a 3 sem resolução, de qualquer mês e só da clínica', async () => {
    const deps = falsas(dados(), status)
    const r = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'retornar' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      deps,
    )
    const body = r.body as RespostaAvaliacoes
    expect(body.itens.map((i) => i.id)).toEqual(['r2', 'r7'])
    expect(body.itens.every((i) => i.paraRetornar)).toBe(true)
    expect(body.filtro).toBe('retornar')
    expect(body.resumo.paraRetornar).toBe(2)
    expect(deps.pendentesDeRetorno).toHaveBeenCalledWith(CLINICA)
  })

  it('virada de mês: nota baixa dada em 02/12 sobre consulta de 30/11 aparece na tela de dezembro', async () => {
    const linhas = [
      linha({ id: 'n1', dedupe_key: 'kn1', appointment_date: '2026-11-30', rating: 2, comment: 'Dor', answered_at: '2026-12-02T12:00:00Z' }),
      linha({ id: 'd1', dedupe_key: 'kd1', appointment_date: '2026-12-03', rating: 5, answered_at: '2026-12-04T12:00:00Z' }),
    ]
    const r = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      falsas(linhas, { kn1: 'sent', kd1: 'sent' }),
    )
    const body = r.body as RespostaAvaliacoes
    // filtro padrão vem da contagem sem período
    expect(body.filtro).toBe('retornar')
    expect(body.itens.map((i) => i.id)).toEqual(['n1'])
    expect(body.resumo.paraRetornar).toBe(1)
    // média, respostas, taxa e Google continuam do mês (só d1)
    expect(body.resumo).toMatchObject({ media: 5, respostas: 1, taxa: 1, google: 0 })

    const todas = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'todas' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      falsas(linhas, { kn1: 'sent', kd1: 'sent' }),
    )
    expect((todas.body as RespostaAvaliacoes).itens.map((i) => i.id)).toEqual(['d1'])
    expect((todas.body as RespostaAvaliacoes).resumo.paraRetornar).toBe(1)
  })

  it('sem filtro: "Para retornar" quando houver alguma em qualquer mês; senão "Todas"', async () => {
    const com = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      falsas(dados(), status),
    )
    expect((com.body as { filtro: string }).filtro).toBe('retornar')
    const sem = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      falsas([linha({ id: 'r1', rating: 5, answered_at: '2026-12-04T12:00:00Z' })], {}),
    )
    expect((sem.body as { filtro: string; itens: unknown[] }).filtro).toBe('todas')
    expect((sem.body as { itens: unknown[] }).itens).toHaveLength(1)
  })

  it('isolamento: as deps recebem a clínica da sessão e nada de outra clínica aparece', async () => {
    const deps = falsas(dados(), status)
    const r = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'todas', clinic_id: OUTRA }), agora: AGORA, permissoes: PERMISSOES_DONO },
      deps,
    )
    expect(deps.pedidosDoPeriodo).toHaveBeenCalledWith(CLINICA, '2026-12-01', '2026-12-31')
    for (const c of deps.statusDasMensagens.mock.calls) expect(c[0]).toBe(CLINICA)
    expect((r.body as { itens: { id: string }[] }).itens.map((i) => i.id)).not.toContain('x1')
  })

  it('sem de/ate usa o mês corrente no fuso da clínica', async () => {
    // 2026-12-01T02:00Z ainda é 30/11 em São Paulo
    const deps = falsas([], {})
    const r = await listarAvaliacoes(
      { clinicId: CLINICA, params: params(), agora: new Date('2026-12-01T02:00:00Z'), permissoes: PERMISSOES_DONO },
      deps,
    )
    expect(deps.fuso).toHaveBeenCalledWith(CLINICA)
    expect(deps.pedidosDoPeriodo).toHaveBeenCalledWith(CLINICA, '2026-11-01', '2026-11-30')
    expect(r.body).toMatchObject({ de: '2026-11-01', ate: '2026-11-30' })
  })

  it('período inválido → 422 sem consultar', async () => {
    const casos: Record<string, string>[] = [{ de: '2026-12-01' }, { de: 'x', ate: '2026-12-31' }, { de: '2026-12-31', ate: '2026-12-01' }, { de: '2026-12-01', ate: '2026-13-01' }, { de: '2025-01-01', ate: '2026-12-31' }]
    for (const q of casos) {
      const deps = falsas([], {})
      const r = await listarAvaliacoes({ clinicId: CLINICA, params: params(q), agora: AGORA, permissoes: PERMISSOES_DONO }, deps)
      expect(r.status).toBe(422)
      expect(deps.pedidosDoPeriodo).not.toHaveBeenCalled()
    }
    const deps = falsas([], {})
    const r = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'x' }), agora: AGORA, permissoes: PERMISSOES_DONO },
      deps,
    )
    expect(r.status).toBe(422)
  })

  it('podeResolver só com pacientes write; WhatsApp só para quem vê pacientes', async () => {
    const leitura = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'todas' }), agora: AGORA, permissoes: PACIENTES_LEITURA },
      falsas(dados(), status),
    )
    const bl = leitura.body as { podeResolver: boolean; itens: { paciente: { whatsapp: string | null } }[] }
    expect(bl.podeResolver).toBe(false)
    expect(bl.itens[0].paciente.whatsapp).toBe('5511987654321')

    const sem = await listarAvaliacoes(
      { clinicId: CLINICA, params: params({ de: '2026-12-01', ate: '2026-12-31', filtro: 'todas' }), agora: AGORA, permissoes: SEM_PACIENTES },
      falsas(dados(), status),
    )
    const bs = sem.body as { podeResolver: boolean; itens: { paciente: { whatsapp: string | null } }[] }
    expect(bs.podeResolver).toBe(false)
    expect(bs.itens.every((i) => i.paciente.whatsapp === null)).toBe(true)
  })
})

describe('resolverAvaliacao', () => {
  it('nota 2 da clínica → 200 e grava resolved_by com o usuário', async () => {
    const dados = [linha({ id: ID, rating: 2, answered_at: '2026-12-05T12:00:00Z' })]
    const deps = falsas(dados)
    const r = await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: ID, body: { resolvida: true }, agora: AGORA }, deps)
    expect(r).toEqual({ status: 200, body: { ok: true } })
    expect(deps.marcarResolvida).toHaveBeenCalledWith(CLINICA, ID, USUARIO, AGORA)
    expect(dados[0]).toMatchObject({ resolved_at: AGORA.toISOString(), resolved_by: USUARIO })
  })

  it('pedido de outra clínica → 404, sem tocar na linha', async () => {
    const dados = [linha({ id: ID_OUTRA, clinic_id: OUTRA, rating: 1, answered_at: '2026-12-05T12:00:00Z' })]
    const deps = falsas(dados)
    const r = await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: ID_OUTRA, body: { resolvida: true }, agora: AGORA }, deps)
    expect(r.status).toBe(404)
    expect(dados[0].resolved_at).toBeNull()
  })

  it('pedido inexistente ou id inválido → 404', async () => {
    const deps = falsas([])
    expect((await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: ID, body: { resolvida: true }, agora: AGORA }, deps)).status).toBe(404)
    const d2 = falsas([])
    expect((await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: 'nao-e-uuid', body: { resolvida: true }, agora: AGORA }, d2)).status).toBe(404)
    expect(d2.marcarResolvida).not.toHaveBeenCalled()
  })

  it('nota 5 ou sem nota → 409', async () => {
    for (const over of [{ rating: 5, answered_at: '2026-12-05T12:00:00Z' }, {}]) {
      const deps = falsas([linha({ id: ID, ...over })])
      const r = await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: ID, body: { resolvida: true }, agora: AGORA }, deps)
      expect(r.status).toBe(409)
    }
  })

  it('já resolvida → 200 idempotente, sem trocar quem resolveu', async () => {
    const dados = [linha({ id: ID, rating: 1, answered_at: '2026-12-05T12:00:00Z', resolved_at: '2026-12-06T10:00:00Z' })]
    const deps = falsas(dados)
    const r = await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: ID, body: { resolvida: true }, agora: AGORA }, deps)
    expect(r).toEqual({ status: 200, body: { ok: true } })
    expect(dados[0].resolved_at).toBe('2026-12-06T10:00:00Z')
  })

  it('corpo diferente de { resolvida: true } → 422', async () => {
    for (const body of [null, {}, { resolvida: false }, { resolvida: 'sim' }]) {
      const deps = falsas([linha({ id: ID, rating: 2, answered_at: '2026-12-05T12:00:00Z' })])
      const r = await resolverAvaliacao({ clinicId: CLINICA, userId: USUARIO, id: ID, body, agora: AGORA }, deps)
      expect(r.status).toBe(422)
      expect(deps.marcarResolvida).not.toHaveBeenCalled()
    }
  })
})

describe('createEquipeDeps (consultas ao banco)', () => {
  it('pedidosDoPeriodo filtra pela clínica e pelo período de appointment_date', async () => {
    const { admin, queries } = fakeAdmin(() => ({
      data: [
        {
          id: 'r1', appointment_date: '2026-12-03', dedupe_key: 'k1', patient_id: 'p1', rating: 2, comment: 'x',
          answered_at: '2026-12-04T12:00:00Z', google_clicked_at: null, resolved_at: null,
          patients: { name: 'Maria', whatsapp: null, phone: '11987654321' }, professionals: [{ name: 'Dra. Ana' }],
        },
      ],
      error: null,
    }))
    const linhas = await createEquipeDeps(admin).pedidosDoPeriodo(CLINICA, '2026-12-01', '2026-12-31')
    expect(queries[0].table).toBe('appointment_reviews')
    expect(queries[0].calls).toContainEqual(['eq', 'clinic_id', CLINICA])
    expect(queries[0].calls).toContainEqual(['gte', 'appointment_date', '2026-12-01'])
    expect(queries[0].calls).toContainEqual(['lte', 'appointment_date', '2026-12-31'])
    expect(linhas[0]).toMatchObject({ paciente_nome: 'Maria', paciente_whatsapp: '11987654321', dentista: 'Dra. Ana' })
  })

  it('pendentesDeRetorno busca nota até 3 sem resolução da clínica, sem período', async () => {
    const { admin, queries } = fakeAdmin(() => ({
      data: [
        {
          id: 'r1', appointment_date: '2026-10-03', dedupe_key: 'k1', patient_id: 'p1', rating: 1, comment: null,
          answered_at: '2026-10-04T12:00:00Z', google_clicked_at: null, resolved_at: null,
          patients: [{ name: 'Maria', whatsapp: '5511987654321', phone: null }], professionals: null,
        },
      ],
      error: null,
    }))
    const linhas = await createEquipeDeps(admin).pendentesDeRetorno(CLINICA)
    expect(queries[0].table).toBe('appointment_reviews')
    const calls = queries[0].calls
    expect(calls).toContainEqual(['eq', 'clinic_id', CLINICA])
    expect(calls).toContainEqual(['lte', 'rating', 3])
    expect(calls).toContainEqual(['is', 'resolved_at', null])
    expect(calls.some((c) => c[1] === 'appointment_date' && (c[0] === 'gte' || c[0] === 'lte'))).toBe(false)
    expect(linhas[0]).toMatchObject({ id: 'r1', paciente_nome: 'Maria', paciente_whatsapp: '5511987654321', dentista: null })
  })

  it('marcarResolvida é um update condicionado à clínica, à nota baixa e a não estar resolvida', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: [{ id: ID }], error: null }))
    const ok = await createEquipeDeps(admin).marcarResolvida(CLINICA, ID, USUARIO, AGORA)
    expect(ok).toBe(true)
    const calls = queries[0].calls
    expect(calls).toContainEqual(['update', { resolved_at: AGORA.toISOString(), resolved_by: USUARIO }])
    expect(calls).toContainEqual(['eq', 'id', ID])
    expect(calls).toContainEqual(['eq', 'clinic_id', CLINICA])
    expect(calls).toContainEqual(['lte', 'rating', 3])
    expect(calls).toContainEqual(['is', 'resolved_at', null])
  })

  it('situacao busca por id e clínica', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: null, error: null }))
    expect(await createEquipeDeps(admin).situacao(CLINICA, ID)).toBeNull()
    expect(queries[0].calls).toContainEqual(['eq', 'id', ID])
    expect(queries[0].calls).toContainEqual(['eq', 'clinic_id', CLINICA])
  })
})
