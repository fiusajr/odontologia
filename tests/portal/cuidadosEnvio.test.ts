import { describe, it, expect, vi } from 'vitest'
import type { GuiaCuidado } from '@/lib/portal/cuidados/regras'
import { enviarCuidado, processarConcluidos, type CuidadosDeps } from '@/lib/portal/cuidados/envio'

const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'
const T3 = '33333333-3333-4333-8333-333333333333'

type Linha = Parameters<CuidadosDeps['gravarEnvio']>[0]

function guiaFalso(over: Partial<GuiaCuidado> = {}): GuiaCuidado {
  return {
    id: 'g-ext', titulo: 'Extração', palavras_chave: ['extração', 'exodontia'], exclusoes: [],
    corpo: 'Não faça bochechos nas primeiras 24 horas.', ativo: true, ...over,
  }
}

function depsFalsas(over: Partial<CuidadosDeps> = {}) {
  const ordem: string[] = []
  const linhas: Linha[] = []
  const guias: GuiaCuidado[] = [guiaFalso(), guiaFalso({ id: 'g-imp', titulo: 'Implante', palavras_chave: ['implante'] })]
  const deps = {
    tratamentosConcluidos: vi.fn(async () => [
      { id: T1, patient_id: 'p1', procedure: 'Extração do 38' },
      { id: T2, patient_id: 'p1', procedure: 'Exodontia do 48' },
    ]),
    guiasAtivos: vi.fn(async () => guias),
    guia: vi.fn(async (_c: string, id: string) => guias.find((g) => g.id === id) ?? null),
    jaEnviados: vi.fn(async () => new Set<string>()),
    paciente: vi.fn(async () => ({ id: 'p1', name: 'Maria Souza', birthdate: '1990-03-05' })),
    portalAtivo: vi.fn(async () => ({
      ligado: true, automatico: false, clinicaNome: 'Clínica Sorriso', tz: 'America/Sao_Paulo',
      modeloCare: { enabled: true, template: '' },
    })),
    gravarEnvio: vi.fn(async (row: Linha) => { ordem.push('gravarEnvio'); linhas.push(row) }),
    garantirLink: vi.fn(async () => 'https://x.test/p/t'),
    mandarWhatsApp: vi.fn(async (): Promise<{ ok: true } | { ok: false; error: string }> => {
      ordem.push('mandarWhatsApp')
      return { ok: true }
    }),
    ...over,
  } satisfies CuidadosDeps
  return { deps, ordem, linhas, guias }
}

const envio = { clinicId: 'c1', patientId: 'p1', guideId: 'g-ext', treatmentIds: [T1], via: 'aviso' as const, actorId: 'u1' }

describe('enviarCuidado', () => {
  it('grava cópia do título e do corpo', async () => {
    const { deps, linhas, guias } = depsFalsas()
    const r = await enviarCuidado(envio, deps)
    expect(r).toEqual({ status: 200, body: { resultado: 'enviado' } })
    guias[0].titulo = 'Outro título'
    guias[0].corpo = 'Texto editado depois'
    expect(linhas).toEqual([{
      clinic_id: 'c1', patient_id: 'p1', guide_id: 'g-ext', treatment_ids: [T1],
      titulo: 'Extração', corpo: 'Não faça bochechos nas primeiras 24 horas.', via: 'aviso', sent_by: 'u1',
    }])
  })

  it('grava antes de enviar', async () => {
    const { deps, ordem } = depsFalsas()
    await enviarCuidado(envio, deps)
    expect(ordem).toEqual(['gravarEnvio', 'mandarWhatsApp'])
  })

  it('manda o texto do modelo care com o link do portal', async () => {
    const { deps } = depsFalsas()
    await enviarCuidado(envio, deps)
    expect(deps.mandarWhatsApp).toHaveBeenCalledWith(
      'c1', 'p1', 'Olá, Maria! Seguem os cuidados após seu procedimento na Clínica Sorriso: https://x.test/p/t',
    )
  })

  it('falha do WhatsApp mantém a linha', async () => {
    const { deps, linhas } = depsFalsas({
      mandarWhatsApp: vi.fn(async () => ({ ok: false as const, error: 'WhatsApp da clínica desconectado' })),
    })
    const r = await enviarCuidado(envio, deps)
    expect(r).toEqual({
      status: 200,
      body: {
        resultado: 'salvo_sem_whatsapp',
        aviso: 'Cuidados salvos no portal, mas o WhatsApp não foi enviado. WhatsApp da clínica desconectado',
        link: 'https://x.test/p/t',
      },
    })
    expect(linhas).toHaveLength(1)
  })

  it('modelo care desligado não manda WhatsApp', async () => {
    const { deps, linhas } = depsFalsas({
      portalAtivo: vi.fn(async () => ({
        ligado: true, automatico: false, clinicaNome: 'Clínica Sorriso', tz: 'America/Sao_Paulo',
        modeloCare: { enabled: false, template: '' },
      })),
    })
    const r = await enviarCuidado(envio, deps)
    expect(r.body).toMatchObject({ resultado: 'salvo_sem_whatsapp', link: 'https://x.test/p/t' })
    expect(deps.mandarWhatsApp).not.toHaveBeenCalled()
    expect(linhas).toHaveLength(1)
  })

  it('paciente sem data de nascimento', async () => {
    const { deps } = depsFalsas({ paciente: vi.fn(async () => ({ id: 'p1', name: 'Maria Souza', birthdate: null })) })
    const r = await enviarCuidado(envio, deps)
    expect(r).toEqual({
      status: 200,
      body: { resultado: 'sem_acesso', titulo: 'Extração', corpo: 'Não faça bochechos nas primeiras 24 horas.' },
    })
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
    expect(deps.mandarWhatsApp).not.toHaveBeenCalled()
  })

  it('portal desligado → sem_acesso, nada gravado', async () => {
    const { deps } = depsFalsas({
      portalAtivo: vi.fn(async () => ({
        ligado: false, automatico: false, clinicaNome: 'Clínica Sorriso', tz: 'America/Sao_Paulo', modeloCare: null,
      })),
    })
    const r = await enviarCuidado(envio, deps)
    expect(r.body).toMatchObject({ resultado: 'sem_acesso' })
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
  })

  it('guia de outra clínica ou inexistente → 404', async () => {
    const { deps } = depsFalsas({ guia: vi.fn(async () => null) })
    const r = await enviarCuidado(envio, deps)
    expect(r.status).toBe(404)
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
  })

  it('paciente de outra clínica → 404', async () => {
    const { deps } = depsFalsas({ paciente: vi.fn(async () => null) })
    const r = await enviarCuidado(envio, deps)
    expect(r.status).toBe(404)
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
  })

  it('aviso já coberto → enviado, sem gravar nem mandar de novo', async () => {
    const { deps } = depsFalsas({ jaEnviados: vi.fn(async () => new Set([T1])) })
    const r = await enviarCuidado(envio, deps)
    expect(deps.jaEnviados).toHaveBeenCalledWith('c1', 'g-ext', [T1])
    expect(r).toEqual({ status: 200, body: { resultado: 'enviado' } })
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
    expect(deps.mandarWhatsApp).not.toHaveBeenCalled()
  })

  it('automático em parte coberto → grava só os que faltam', async () => {
    const { deps, linhas } = depsFalsas({ jaEnviados: vi.fn(async () => new Set([T1])) })
    const r = await enviarCuidado({ ...envio, treatmentIds: [T1, T2], via: 'automatico', actorId: null }, deps)
    expect(r).toEqual({ status: 200, body: { resultado: 'enviado' } })
    expect(linhas).toEqual([expect.objectContaining({ treatment_ids: [T2], via: 'automatico' })])
    expect(deps.mandarWhatsApp).toHaveBeenCalledTimes(1)
  })

  it('manual reenvia mesmo já coberto', async () => {
    const { deps, linhas } = depsFalsas({ jaEnviados: vi.fn(async () => new Set([T1])) })
    const r = await enviarCuidado({ ...envio, via: 'manual' }, deps)
    expect(r).toEqual({ status: 200, body: { resultado: 'enviado' } })
    expect(linhas).toEqual([expect.objectContaining({ treatment_ids: [T1], via: 'manual' })])
    expect(deps.mandarWhatsApp).toHaveBeenCalledTimes(1)
  })
})

describe('processarConcluidos', () => {
  const pedido = { clinicId: 'c1', treatmentIds: [T1, T2, T3], actorId: 'u1' }

  it('ignora tratamento de outra clínica ou não concluído (usa só o que a dependência devolve)', async () => {
    const { deps } = depsFalsas({
      tratamentosConcluidos: vi.fn(async () => [{ id: T1, patient_id: 'p1', procedure: 'Extração do 38' }]),
    })
    const r = await processarConcluidos(pedido, deps)
    expect(deps.tratamentosConcluidos).toHaveBeenCalledWith('c1', [T1, T2, T3])
    expect(r).toEqual({
      status: 200,
      body: { modo: 'aviso', sugestoes: [{ patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g-ext', titulo: 'Extração', treatment_ids: [T1] }] },
    })
  })

  it('agrupa por paciente e por guia', async () => {
    const { deps } = depsFalsas({
      tratamentosConcluidos: vi.fn(async () => [
        { id: T1, patient_id: 'p1', procedure: 'Extração do 38' },
        { id: T2, patient_id: 'p1', procedure: 'Extração do 48' },
        { id: T3, patient_id: 'p1', procedure: 'Implante do 36' },
      ]),
    })
    const r = await processarConcluidos(pedido, deps)
    expect(r.body).toEqual({
      modo: 'aviso',
      sugestoes: [
        { patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g-ext', titulo: 'Extração', treatment_ids: [T1, T2] },
        { patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g-imp', titulo: 'Implante', treatment_ids: [T3] },
      ],
    })
  })

  it('não repete guia já enviado para o tratamento', async () => {
    const { deps } = depsFalsas({ jaEnviados: vi.fn(async () => new Set([T1])) })
    const r = await processarConcluidos(pedido, deps)
    expect(deps.jaEnviados).toHaveBeenCalledWith('c1', 'g-ext', [T1, T2])
    expect(r.body).toEqual({
      modo: 'aviso',
      sugestoes: [{ patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g-ext', titulo: 'Extração', treatment_ids: [T2] }],
    })

    const tudo = depsFalsas({ jaEnviados: vi.fn(async () => new Set([T1, T2])) })
    const r2 = await processarConcluidos(pedido, tudo.deps)
    expect(r2.body).toEqual({ modo: 'aviso', sugestoes: [] })
  })

  it('portal desligado → lista vazia', async () => {
    const { deps } = depsFalsas({
      portalAtivo: vi.fn(async () => ({
        ligado: false, automatico: true, clinicaNome: 'Clínica Sorriso', tz: 'America/Sao_Paulo', modeloCare: null,
      })),
    })
    const r = await processarConcluidos(pedido, deps)
    expect(r).toEqual({ status: 200, body: { modo: 'aviso', sugestoes: [] } })
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
  })

  it('modo aviso não chama gravarEnvio', async () => {
    const { deps } = depsFalsas()
    await processarConcluidos(pedido, deps)
    expect(deps.gravarEnvio).not.toHaveBeenCalled()
    expect(deps.mandarWhatsApp).not.toHaveBeenCalled()
  })

  it('modo automático grava com via automatico e sent_by null', async () => {
    const { deps, linhas } = depsFalsas({
      portalAtivo: vi.fn(async () => ({
        ligado: true, automatico: true, clinicaNome: 'Clínica Sorriso', tz: 'America/Sao_Paulo',
        modeloCare: { enabled: true, template: '' },
      })),
    })
    const r = await processarConcluidos(pedido, deps)
    expect(linhas).toEqual([expect.objectContaining({ via: 'automatico', sent_by: null, treatment_ids: [T1, T2] })])
    expect(r.body).toEqual({
      modo: 'automatico',
      enviados: [{
        patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g-ext', titulo: 'Extração', treatment_ids: [T1, T2],
        resultado: 'enviado',
      }],
    })
  })

  it('modo automático: falha num guia não impede os outros', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { deps, linhas } = depsFalsas({
      tratamentosConcluidos: vi.fn(async () => [
        { id: T1, patient_id: 'p1', procedure: 'Extração do 38' },
        { id: T3, patient_id: 'p1', procedure: 'Implante do 36' },
      ]),
      portalAtivo: vi.fn(async () => ({
        ligado: true, automatico: true, clinicaNome: 'Clínica Sorriso', tz: 'America/Sao_Paulo',
        modeloCare: { enabled: true, template: '' },
      })),
    })
    const gravar = deps.gravarEnvio
    deps.gravarEnvio = vi.fn(async (row: Linha) => {
      if (row.guide_id === 'g-ext') throw new Error('banco fora')
      await gravar(row)
    })
    const r = await processarConcluidos(pedido, deps)
    expect(r.status).toBe(200)
    expect(linhas).toEqual([expect.objectContaining({ guide_id: 'g-imp', treatment_ids: [T3] })])
    expect(r.body).toEqual({
      modo: 'automatico',
      enviados: [{
        patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g-imp', titulo: 'Implante', treatment_ids: [T3],
        resultado: 'enviado',
      }],
    })
    expect(erro).toHaveBeenCalled()
    erro.mockRestore()
  })

  it('treatment_ids inválido → 422', async () => {
    const { deps } = depsFalsas()
    const msg = { error: 'Lista de tratamentos inválida.' }
    expect(await processarConcluidos({ ...pedido, treatmentIds: 'x' }, deps)).toEqual({ status: 422, body: msg })
    expect((await processarConcluidos({ ...pedido, treatmentIds: [] }, deps)).status).toBe(422)
    expect((await processarConcluidos({ ...pedido, treatmentIds: ['nao-uuid'] }, deps)).status).toBe(422)
    const muitos = Array.from({ length: 51 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
    expect((await processarConcluidos({ ...pedido, treatmentIds: muitos }, deps)).status).toBe(422)
    expect(deps.tratamentosConcluidos).not.toHaveBeenCalled()
  })
})
