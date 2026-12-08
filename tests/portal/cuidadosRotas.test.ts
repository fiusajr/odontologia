import { describe, it, expect, vi } from 'vitest'
import type { GuiaCuidado } from '@/lib/portal/cuidados/regras'
import { salvarGuia, enviarPelaEquipe, type GuiasDeps, type CuidadosDeps } from '@/lib/portal/cuidados/envio'
import { fakeAdmin } from '../fakeSupabase'
import { listarGuiasAtivos } from '@/lib/portal/cuidados/repo'

const G1 = '44444444-4444-4444-8444-444444444444'
const P1 = '55555555-5555-4555-8555-555555555555'
const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'

const corpo = { titulo: 'Extração', palavras_chave: ['extração'], exclusoes: [], corpo: 'Repouso.', ativo: false }
const salvo = (id: string, g: Omit<GuiaCuidado, 'id'>): GuiaCuidado => ({ id, ...g })

function guiasDeps(over: Partial<GuiasDeps> = {}) {
  return {
    inserirGuia: vi.fn(async (_c: string, g: Omit<GuiaCuidado, 'id'>): Promise<GuiaCuidado | 'duplicado'> => salvo(G1, g)),
    atualizarGuia: vi.fn(async (_c: string, id: string, g: Omit<GuiaCuidado, 'id'>): Promise<GuiaCuidado | 'duplicado' | null> => salvo(id, g)),
    ...over,
  } satisfies GuiasDeps
}

describe('salvarGuia', () => {
  it('POST ok → 200 com o guia', async () => {
    const d = guiasDeps()
    const r = await salvarGuia({ clinicId: 'c1', id: null, body: corpo }, d)
    expect(r).toEqual({ status: 200, body: { guia: { id: G1, ...corpo } } })
    expect(d.inserirGuia).toHaveBeenCalledWith('c1', corpo)
  })

  it('PATCH de guia de outra clínica → 404', async () => {
    const d = guiasDeps({ atualizarGuia: vi.fn(async () => null) })
    const r = await salvarGuia({ clinicId: 'c1', id: G1, body: corpo }, d)
    expect(r).toEqual({ status: 404, body: { error: 'Guia não encontrado.' } })
    expect(d.atualizarGuia).toHaveBeenCalledWith('c1', G1, corpo)
  })

  it('PATCH com id que não é UUID → 404 sem tocar no banco', async () => {
    const d = guiasDeps()
    const r = await salvarGuia({ clinicId: 'c1', id: 'abc', body: corpo }, d)
    expect(r.status).toBe(404)
    expect(d.atualizarGuia).not.toHaveBeenCalled()
  })

  it('título repetido → 409', async () => {
    const d = guiasDeps({
      inserirGuia: vi.fn(async () => 'duplicado' as const),
      atualizarGuia: vi.fn(async () => 'duplicado' as const),
    })
    const msg = { status: 409, body: { error: 'Já existe um guia com esse título.' } }
    expect(await salvarGuia({ clinicId: 'c1', id: null, body: corpo }, d)).toEqual(msg)
    expect(await salvarGuia({ clinicId: 'c1', id: G1, body: corpo }, d)).toEqual(msg)
  })

  it('guia inválido → 422', async () => {
    const d = guiasDeps()
    const r = await salvarGuia({ clinicId: 'c1', id: null, body: { ...corpo, titulo: '' } }, d)
    expect(r).toEqual({ status: 422, body: { error: 'Informe o título.' } })
    expect(d.inserirGuia).not.toHaveBeenCalled()
  })
})

function cuidadosDeps() {
  const guia: GuiaCuidado = { id: G1, titulo: 'Extração', palavras_chave: ['extração'], exclusoes: [], corpo: 'Repouso.', ativo: true }
  return {
    tratamentosConcluidos: vi.fn(async () => [
      { id: T1, patient_id: P1, procedure: 'Extração' },
      { id: T2, patient_id: 'outro-paciente', procedure: 'Extração' },
    ]),
    guiasAtivos: vi.fn(async () => [guia]),
    guia: vi.fn(async () => guia),
    jaEnviados: vi.fn(async () => new Set<string>()),
    paciente: vi.fn(async () => ({ id: P1, name: 'Maria', birthdate: '1990-01-01' })),
    portalAtivo: vi.fn(async () => ({
      ligado: true, automatico: false, clinicaNome: 'Clínica', tz: 'America/Sao_Paulo', modeloCare: null,
    })),
    gravarEnvio: vi.fn(async () => {}),
    garantirLink: vi.fn(async () => 'https://x.test/p/t'),
    mandarWhatsApp: vi.fn(async () => ({ ok: true as const })),
  } satisfies CuidadosDeps
}

describe('enviarPelaEquipe', () => {
  const base = { clinicId: 'c1', actorId: 'u1' }

  it('grava só os tratamentos concluídos da clínica e do paciente', async () => {
    const d = cuidadosDeps()
    const r = await enviarPelaEquipe({ ...base, body: { patient_id: P1, guide_id: G1, treatment_ids: [T1, T2], via: 'aviso' } }, d)
    expect(r).toEqual({ status: 200, body: { resultado: 'enviado' } })
    expect(d.gravarEnvio).toHaveBeenCalledWith(expect.objectContaining({ treatment_ids: [T1], via: 'aviso', sent_by: 'u1' }))
  })

  it('manual sem treatment_ids grava lista vazia', async () => {
    const d = cuidadosDeps()
    await enviarPelaEquipe({ ...base, body: { patient_id: P1, guide_id: G1, via: 'manual' } }, d)
    expect(d.tratamentosConcluidos).not.toHaveBeenCalled()
    expect(d.gravarEnvio).toHaveBeenCalledWith(expect.objectContaining({ treatment_ids: [], via: 'manual' }))
  })

  it('via automatico não é aceita pela equipe → 422', async () => {
    const d = cuidadosDeps()
    const r = await enviarPelaEquipe({ ...base, body: { patient_id: P1, guide_id: G1, via: 'automatico' } }, d)
    expect(r.status).toBe(422)
    expect(d.gravarEnvio).not.toHaveBeenCalled()
  })

  it('ids que não são UUID → 404', async () => {
    const d = cuidadosDeps()
    expect((await enviarPelaEquipe({ ...base, body: { patient_id: 'x', guide_id: G1, via: 'manual' } }, d)).status).toBe(404)
    expect((await enviarPelaEquipe({ ...base, body: { patient_id: P1, guide_id: 'x', via: 'manual' } }, d)).status).toBe(404)
    expect(d.gravarEnvio).not.toHaveBeenCalled()
  })

  it('treatment_ids inválido → 422', async () => {
    const d = cuidadosDeps()
    const r = await enviarPelaEquipe({ ...base, body: { patient_id: P1, guide_id: G1, treatment_ids: 'x', via: 'aviso' } }, d)
    expect(r).toEqual({ status: 422, body: { error: 'Lista de tratamentos inválida.' } })
  })
})

describe('listarGuiasAtivos', () => {
  it('só os ativos da clínica, por título, com id e título', async () => {
    const { admin, queries } = fakeAdmin(() => ({ data: [{ id: G1, titulo: 'Extração' }], error: null }))
    expect(await listarGuiasAtivos(admin, 'c1')).toEqual([{ id: G1, titulo: 'Extração' }])
    expect(queries[0].table).toBe('care_guides')
    expect(queries[0].calls).toEqual([
      ['select', 'id, titulo'],
      ['eq', 'clinic_id', 'c1'],
      ['eq', 'ativo', true],
      ['order', 'titulo'],
    ])
  })
})
