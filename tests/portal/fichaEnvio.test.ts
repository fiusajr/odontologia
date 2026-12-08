import { describe, it, expect, vi } from 'vitest'
import type { AnamnesisTemplate } from '@/types'
import { enviarFicha, montarTelaFicha, type FichaDeps, type CadastroPortal } from '@/lib/portal/ficha/envio'
import type { EventoPortal } from '@/lib/portal/repo'
import type { SessaoPortal } from '@/lib/portal/contexto'
import { linkFalso } from './fakeDeps'

const T1 = '11111111-1111-4111-8111-111111111111'
const ULT = '22222222-2222-4222-8222-222222222222'
const OUTRA = '33333333-3333-4333-8333-333333333333'
const AGORA = new Date('2026-12-08T15:00:00Z')

const modelo: AnamnesisTemplate = {
  id: T1, clinic_id: 'cli-1', name: 'Padrão', is_default: true, created_at: '2025-01-01T00:00:00Z',
  questions: [
    { id: 'q1', text: 'Alergia?', type: 'yesno' },
    { id: 'q2', text: 'Remédios', type: 'text' },
  ],
}
const cadastro: CadastroPortal = {
  name: 'Maria Silva', cpf: '12345678901', birthdate: '1990-02-15', whatsapp: '11999990000',
  phone: '11999990000', email: null, address: null, insurance_plan_id: null,
  insurance_card: null, insurance_card_valid_until: null,
}

function sessao(over: { ficha?: boolean; somenteLeitura?: boolean } = {}): SessaoPortal {
  const c = linkFalso().clinic
  return {
    linkId: 'link-1', clinicId: 'cli-1', patientId: 'pac-1', primeiroNome: 'Maria',
    clinica: { ...c, portal_config: { ...c.portal_config, ficha_saude: over.ficha ?? true } },
    somenteLeitura: over.somenteLeitura ?? false,
  }
}

type Ultima = Awaited<ReturnType<FichaDeps['ultimaAnamnese']>>
function ultima(over: Partial<NonNullable<Ultima>> = {}): NonNullable<Ultima> {
  return {
    id: ULT, template_id: T1, answers: { q1: 'Sim', q2: 'Losartana' }, notes: 'obs antiga', created_at: '2026-10-01T12:00:00Z',
    source: 'clinica', unchanged_from: null, ...over,
  }
}

function deps(o: { modelos?: AnamnesisTemplate[]; ultima?: Ultima; salvar?: FichaDeps['salvar']; evento?: FichaDeps['registrarEvento'] } = {}) {
  const eventos: EventoPortal[] = []
  const d = {
    modelos: vi.fn(async () => o.modelos ?? [modelo]),
    ultimaAnamnese: vi.fn(async () => o.ultima ?? null),
    cadastro: vi.fn(async () => cadastro),
    convenios: vi.fn(async () => [{ id: OUTRA, name: 'Unimed' }]),
    salvar: vi.fn(o.salvar ?? (async () => 'nova-id')),
    registrarEvento: vi.fn(o.evento ?? (async (e: EventoPortal) => { eventos.push(e) })),
  } satisfies FichaDeps
  return { d: d as FichaDeps & typeof d, eventos }
}

function corpo(over: { answers?: Record<string, string>; nada_mudou?: boolean; revisada_id?: string | null } = {}, extra: Record<string, unknown> = {}) {
  return {
    dados: { phone: '(11) 99999-0000', email: '', address: null, insurance_plan_id: null },
    ficha: { template_id: T1, answers: over.answers ?? { q1: 'Sim' }, nada_mudou: over.nada_mudou ?? false, revisada_id: over.revisada_id ?? null },
    ...extra,
  }
}

describe('montarTelaFicha', () => {
  it('ficha_saude desligada: indisponivel', async () => {
    const { d } = deps()
    expect(await montarTelaFicha(sessao({ ficha: false }), AGORA, d)).toEqual({ kind: 'indisponivel' })
  })
  it('somente leitura: indisponivel', async () => {
    const { d } = deps()
    expect(await montarTelaFicha(sessao({ somenteLeitura: true }), AGORA, d)).toEqual({ kind: 'indisponivel' })
  })
  it('sem modelos: indisponivel', async () => {
    const { d } = deps({ modelos: [] })
    expect(await montarTelaFicha(sessao(), AGORA, d)).toEqual({ kind: 'indisponivel' })
  })
  it('sem anamnese: nova com respostas vazias', async () => {
    const { d } = deps()
    const t = await montarTelaFicha(sessao(), AGORA, d)
    expect(t).toMatchObject({ kind: 'nova', respostas: {}, revisadaId: null, modelo, cadastro })
    expect(d.ultimaAnamnese).toHaveBeenCalledWith('cli-1', 'pac-1')
  })
  it('anamnese de 7 meses: revisar com respostas levadas e revisadaId', async () => {
    const { d } = deps({ ultima: ultima({ created_at: '2026-05-01T12:00:00Z' }) })
    const t = await montarTelaFicha(sessao(), AGORA, d)
    expect(t).toMatchObject({ kind: 'revisar', respostas: { q1: 'Sim', q2: 'Losartana' }, revisadaId: ULT })
  })
  it('anamnese de 2 meses: em_dia, ainda com respostas e revisadaId', async () => {
    const { d } = deps({ ultima: ultima({ created_at: '2026-10-08T12:00:00Z' }) })
    const t = await montarTelaFicha(sessao(), AGORA, d)
    expect(t).toMatchObject({ kind: 'em_dia', respostas: { q1: 'Sim', q2: 'Losartana' }, revisadaId: ULT })
    if (t.kind !== 'indisponivel') expect(t.convenios).toEqual([{ id: OUTRA, name: 'Unimed' }])
  })
  it('usa o modelo da última ficha quando existe', async () => {
    const outro: AnamnesisTemplate = { ...modelo, id: OUTRA, is_default: false, questions: [{ id: 'q1', text: 'x', type: 'text' }] }
    const { d } = deps({ modelos: [modelo, outro], ultima: ultima({ template_id: OUTRA }) })
    const t = await montarTelaFicha(sessao(), AGORA, d)
    expect(t.kind !== 'indisponivel' && t.modelo.id).toBe(OUTRA)
  })
})

describe('enviarFicha', () => {
  it('envio válido usa clinicId/patientId da sessão, ignorando ids no corpo', async () => {
    const { d } = deps()
    const r = await enviarFicha(corpo({}, { clinic_id: 'x', patient_id: 'y', ficha_extra: 1 }), sessao(), AGORA, d)
    expect(r).toEqual({ status: 200, body: { ok: true } })
    expect(d.salvar).toHaveBeenCalledTimes(1)
    expect(d.salvar).toHaveBeenCalledWith(expect.objectContaining({
      clinicId: 'cli-1', patientId: 'pac-1', templateId: T1, answers: { q1: 'Sim' }, notes: null, unchangedFrom: null,
    }))
    expect(d.salvar.mock.calls[0][0].dados.phone).toBe('11999990000')
  })
  it('Nada mudou com respostas iguais grava unchangedFrom e notes da anterior', async () => {
    const { d } = deps({ ultima: ultima() })
    const r = await enviarFicha(corpo({ answers: { q1: 'Sim', q2: 'Losartana' }, nada_mudou: true, revisada_id: ULT }), sessao(), AGORA, d)
    expect(r.status).toBe(200)
    expect(d.salvar).toHaveBeenCalledWith(expect.objectContaining({ unchangedFrom: ULT, notes: 'obs antiga' }))
  })
  it('Nada mudou com respostas diferentes: 422 sem salvar', async () => {
    const { d } = deps({ ultima: ultima() })
    const r = await enviarFicha(corpo({ answers: { q1: 'Não', q2: 'Losartana' }, nada_mudou: true, revisada_id: ULT }), sessao(), AGORA, d)
    expect(r).toEqual({ status: 422, body: { error: 'Confira os dados e tente de novo.' } })
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('Nada mudou com revisada_id diferente da última: 422', async () => {
    const { d } = deps({ ultima: ultima() })
    const r = await enviarFicha(corpo({ answers: { q1: 'Sim', q2: 'Losartana' }, nada_mudou: true, revisada_id: OUTRA }), sessao(), AGORA, d)
    expect(r.status).toBe(422)
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('Nada mudou sem ficha anterior: 422', async () => {
    const { d } = deps()
    const r = await enviarFicha(corpo({ nada_mudou: true, revisada_id: ULT }), sessao(), AGORA, d)
    expect(r.status).toBe(422)
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('modelo alterado (pergunta apagada): Nada mudou com o conjunto levado passa', async () => {
    const novo: AnamnesisTemplate = { ...modelo, questions: [{ id: 'q1', text: 'Alergia?', type: 'yesno' }] }
    const { d } = deps({ modelos: [novo], ultima: ultima() })
    const r = await enviarFicha(corpo({ answers: { q1: 'Sim' }, nada_mudou: true, revisada_id: ULT }), sessao(), AGORA, d)
    expect(r.status).toBe(200)
    expect(d.salvar).toHaveBeenCalledWith(expect.objectContaining({ unchangedFrom: ULT, answers: { q1: 'Sim' } }))
  })
  it('template de outra clínica (fora dos modelos): 422', async () => {
    const { d } = deps()
    const b = corpo()
    b.ficha.template_id = OUTRA
    const r = await enviarFicha(b, sessao(), AGORA, d)
    expect(r.status).toBe(422)
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('salvar lança ficha_invalida: 422', async () => {
    const { d } = deps({ salvar: async () => { throw new Error('ficha_invalida') } })
    const r = await enviarFicha(corpo(), sessao(), AGORA, d)
    expect(r).toEqual({ status: 422, body: { error: 'Confira os dados e tente de novo.' } })
  })
  it('outro erro do salvar propaga', async () => {
    const { d } = deps({ salvar: async () => { throw new Error('boom') } })
    await expect(enviarFicha(corpo(), sessao(), AGORA, d)).rejects.toThrow('boom')
  })
  it('ficha_saude desligada: 403', async () => {
    const { d } = deps()
    const r = await enviarFicha(corpo(), sessao({ ficha: false }), AGORA, d)
    expect(r).toEqual({ status: 403, body: { error: 'A ficha de saúde não está disponível agora' } })
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('sem modelo: 403', async () => {
    const { d } = deps({ modelos: [] })
    const r = await enviarFicha(corpo(), sessao(), AGORA, d)
    expect(r.status).toBe(403)
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('corpo inválido: 422', async () => {
    const { d } = deps()
    expect((await enviarFicha(null, sessao(), AGORA, d)).status).toBe(422)
  })
  it('registra o evento ficha_enviada, sem conteúdo', async () => {
    const { d, eventos } = deps()
    await enviarFicha(corpo(), sessao(), AGORA, d)
    expect(eventos).toEqual([{ clinic_id: 'cli-1', patient_id: 'pac-1', link_id: 'link-1', kind: 'ficha_enviada' }])
  })
  it('não registra evento quando falha', async () => {
    const { d, eventos } = deps({ salvar: async () => { throw new Error('ficha_invalida') } })
    await enviarFicha(corpo(), sessao(), AGORA, d)
    expect(eventos).toEqual([])
  })
  it('falha ao registrar o evento depois de gravar: 200, loga só a mensagem', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { d } = deps({ evento: async () => { throw new Error('rede caiu') } })
    const r = await enviarFicha(corpo(), sessao(), AGORA, d)
    expect(r).toEqual({ status: 200, body: { ok: true } })
    expect(d.salvar).toHaveBeenCalledTimes(1)
    expect(err).toHaveBeenCalledWith('[portal/ficha] evento:', 'rede caiu')
    err.mockRestore()
  })
  it('modelo da clínica que não é o da ficha desta sessão: 422', async () => {
    const outro: AnamnesisTemplate = { ...modelo, id: OUTRA, is_default: false, created_at: '2026-01-01T00:00:00Z' }
    const { d } = deps({ modelos: [modelo, outro] })
    const b = corpo()
    b.ficha.template_id = OUTRA
    const r = await enviarFicha(b, sessao(), AGORA, d)
    expect(r.status).toBe(422)
    expect(d.salvar).not.toHaveBeenCalled()
  })
})

describe('enviarFicha: "Nada mudou" repetido (spec §6.8.6)', () => {
  const COPIA = '44444444-4444-4444-8444-444444444444'
  const nadaMudou = corpo({ answers: { q1: 'Sim', q2: 'Losartana' }, nada_mudou: true, revisada_id: ULT })
  const copia = (over: Partial<NonNullable<Ultima>> = {}) => ultima({
    id: COPIA, source: 'paciente', unchanged_from: ULT, created_at: '2026-12-08T14:59:00Z', ...over,
  })

  it('a cópia acabou de ser gravada (menos de 2 min): 200 sem gravar outra', async () => {
    const { d, eventos } = deps({ ultima: copia() })
    const r = await enviarFicha(nadaMudou, sessao(), AGORA, d)
    expect(r).toEqual({ status: 200, body: { ok: true } })
    expect(d.salvar).not.toHaveBeenCalled()
    expect(eventos).toEqual([])
  })
  it('cópia com mais de 2 minutos: 422 (a revisada já não é a mais recente)', async () => {
    const { d } = deps({ ultima: copia({ created_at: '2026-12-08T14:57:59Z' }) })
    expect((await enviarFicha(nadaMudou, sessao(), AGORA, d)).status).toBe(422)
    expect(d.salvar).not.toHaveBeenCalled()
  })
  it('última da clínica, de outra revisada ou com respostas diferentes: 422', async () => {
    for (const u of [
      copia({ source: 'clinica' }),
      copia({ unchanged_from: OUTRA }),
      copia({ unchanged_from: null }),
      copia({ answers: { q1: 'Não', q2: 'Losartana' } }),
    ]) {
      const { d } = deps({ ultima: u })
      expect((await enviarFicha(nadaMudou, sessao(), AGORA, d)).status).toBe(422)
      expect(d.salvar).not.toHaveBeenCalled()
    }
  })
})
