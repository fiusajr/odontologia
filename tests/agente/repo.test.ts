import { describe, it, expect, vi } from 'vitest'
import { fakeAdmin } from '../fakeSupabase'

const mocks = vi.hoisted(() => ({
  createAiDeps: vi.fn(() => ({ marker: 'aiDeps' })),
  obterIa: vi.fn(async () => ({ ok: false, motivo: 'sem_ia' })),
}))
vi.mock('@/lib/ia/repo', () => ({ createAiDeps: mocks.createAiDeps, recordUsage: vi.fn() }))
vi.mock('@/lib/ia/conexao', () => ({ obterIa: mocks.obterIa }))

import { createAgentDeps, upsertConversation } from '@/lib/agente/repo'

describe('upsertConversation', () => {
  it('trata conflito do índice único relendo', async () => {
    const updates: Record<string, unknown>[] = []
    const existing = { id: 'c9', patient_id: null }
    const admin = {
      from: vi.fn(() => ({
        insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: '23505', message: 'dup' } }) }) }),
        select: () => ({ eq: () => ({ eq: () => ({ single: async () => ({ data: existing, error: null }) }) }) }),
        update: (v: Record<string, unknown>) => {
          updates.push(v)
          return { eq: async () => ({ error: null }) }
        },
      })),
    }
    const at = new Date('2026-11-06T15:00:00Z')
    const id = await upsertConversation(admin as never, 'k1', '5511999990000', 'p1', at)
    expect(id).toBe('c9')
    expect(updates[0]).toEqual({ last_message_at: at.toISOString(), unread: true, patient_id: 'p1' })
  })

  it('insere nova conversa sem atualizar', async () => {
    const update = vi.fn()
    const admin = {
      from: () => ({
        insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'new' }, error: null }) }) }),
        update,
      }),
    }
    expect(await upsertConversation(admin as never, 'k1', '55', null, new Date())).toBe('new')
    expect(update).not.toHaveBeenCalled()
  })
})

describe('createAgentDeps', () => {
  it('reservarAvisoPausa só atualiza se o mês ainda não foi avisado', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: [{ id: 'c1' }], error: null }))
    expect(await createAgentDeps(admin).reservarAvisoPausa('c1', '2026-11')).toBe(true)
    const calls = queries[0].calls
    expect(calls).toContainEqual(['update', { ai_paused_notice_month: '2026-11' }])
    expect(calls).toContainEqual(['or', 'ai_paused_notice_month.is.null,ai_paused_notice_month.neq.2026-11'])
  })
  it('reservarAvisoPausa devolve false quando nenhuma linha muda', async () => {
    const { admin } = fakeAdmin(() => ({ data: [], error: null }))
    expect(await createAgentDeps(admin).reservarAvisoPausa('c1', '2026-11')).toBe(false)
  })

  it('liberarAvisoPausa zera o mês só se ainda for o reservado', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: null, error: null }))
    await createAgentDeps(admin).liberarAvisoPausa('c1', '2026-11')
    const calls = queries[0].calls
    expect(calls).toContainEqual(['update', { ai_paused_notice_month: null }])
    expect(calls).toContainEqual(['eq', 'id', 'c1'])
    expect(calls).toContainEqual(['eq', 'ai_paused_notice_month', '2026-11'])
  })

  it('getAi usa timeout de 20 s e sem novas tentativas', async () => {
    const { admin } = fakeAdmin()
    await createAgentDeps(admin).getAi('k1')
    expect(mocks.createAiDeps).toHaveBeenCalledWith(admin, { timeoutMs: 20_000, maxRetries: 0 })
    expect(mocks.obterIa).toHaveBeenCalledWith('k1', { marker: 'aiDeps' }, 'whatsapp')
  })

  it('history mascara cobranças e orçamentos', async () => {
    const rows = [
      { direction: 'out', type: 'charge', body: 'Pague R$ 300' },
      { direction: 'in', type: 'incoming', body: 'oi' },
    ]
    const { admin } = fakeAdmin(() => ({ data: rows, error: null }))
    expect(await createAgentDeps(admin).history('k1', '5511')).toEqual([
      { role: 'paciente', body: 'oi' },
      { role: 'automatica', body: '[mensagem automática de cobrança ou orçamento]' },
    ])
  })

  it('lastActivityBefore considera só mensagens enviadas ou recebidas', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: { created_at: '2026-11-06T10:00:00Z' }, error: null }))
    expect(await createAgentDeps(admin).lastActivityBefore('k1', '5511', 'm1')).toBe('2026-11-06T10:00:00Z')
    expect(queries[0].calls).toContainEqual(['in', 'status', ['sent', 'received']])
    expect(queries[0].calls).toContainEqual(['neq', 'id', 'm1'])
  })
})
