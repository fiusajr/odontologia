import { describe, it, expect, vi } from 'vitest'
import {
  avisarAfetados, avisarComTrava, textoAviso, ERRO_ENVIO_EM_ANDAMENTO, validarCorpoAviso, MAX_CONSULTAS_AVISO, TEXTO_AVISO_BLOQUEIO, TEXTO_SEM_PORTAL,
  type ConsultaAviso, type DepsAviso,
} from '@/lib/agenda/aviso-bloqueio'
import type { Bloqueio } from '@/lib/agenda/bloqueios'
import { LOTE_AVISO_CLIENTE } from '@/lib/agenda/avisoCliente'
import { MAX_MANUAL_LENGTH } from '@/lib/messaging/manual'

const agora = new Date('2027-01-10T12:00:00.000Z')
const bloq = (o: Partial<Bloqueio> = {}): Bloqueio => ({
  id: 'b1', clinic_id: 'c1', professional_id: null,
  start_time: '2027-01-12T11:00:00.000Z', end_time: '2027-01-12T21:00:00.000Z',
  all_day: false, reason: 'ferias', notes: 'Viagem secreta', ...o,
})
const consulta = (o: Partial<ConsultaAviso> = {}): ConsultaAviso => ({
  id: 'a1', patient_id: 'p1', professional_id: 'pr1',
  start_time: '2027-01-12T13:00:00.000Z', end_time: '2027-01-12T14:00:00.000Z',
  status: 'scheduled', block_id: null, block_notified_at: null,
  patient: { name: 'Maria Teste Silva', birthdate: '1990-05-01' }, professional_name: 'Dra. Ana',
  ...o,
})

function deps(cs: ConsultaAviso[], o: Partial<DepsAviso> = {}) {
  const d = {
    consultas: vi.fn(async (_c: string, ids: string[]) => cs.filter((c) => ids.includes(c.id))),
    portalLigado: vi.fn(async () => true),
    linkPortal: vi.fn(async (_c: string, p: string) => `https://app.exemplo/p/tok-${p}`),
    clinica: vi.fn(async () => ({ name: 'Clínica Exemplo', timezone: 'America/Sao_Paulo' })),
    enviar: vi.fn(async () => ({ status: 200, body: { id: 'm1' } as unknown })),
    carimbar: vi.fn(async () => {}),
    esperar: vi.fn(async () => {}),
    reservar: vi.fn(async () => 'trava-1'),
    liberar: vi.fn(async () => {}),
    ...o,
  }
  return d
}

const input = (ids: string[], b = bloq(), modelo = TEXTO_AVISO_BLOQUEIO) => ({
  clinicId: 'c1', bloqueio: b, consultaIds: ids, modelo, agora,
})

describe('avisarAfetados', () => {
  it('envia só para consultas ativas, futuras, sobrepostas e do profissional do bloqueio', async () => {
    const cs = [
      consulta({ id: 'ok' }),
      consulta({ id: 'cancelada', status: 'cancelled' }),
      consulta({ id: 'falta', status: 'no_show' }),
      consulta({ id: 'passada', start_time: '2027-01-09T13:00:00.000Z', end_time: '2027-01-12T14:00:00.000Z' }),
      consulta({ id: 'fora', start_time: '2027-01-13T13:00:00.000Z', end_time: '2027-01-13T14:00:00.000Z' }),
      consulta({ id: 'outro-prof', professional_id: 'pr2' }),
    ]
    const d = deps(cs)
    const r = await avisarAfetados(
      input(['ok', 'cancelada', 'falta', 'passada', 'fora', 'outro-prof', 'sumiu'], bloq({ professional_id: 'pr1' })),
      d,
    )
    expect(r).toEqual([
      { id: 'ok', ok: true },
      { id: 'cancelada', ok: false, motivo: 'fora_do_bloqueio' },
      { id: 'falta', ok: false, motivo: 'fora_do_bloqueio' },
      { id: 'passada', ok: false, motivo: 'fora_do_bloqueio' },
      { id: 'fora', ok: false, motivo: 'fora_do_bloqueio' },
      { id: 'outro-prof', ok: false, motivo: 'fora_do_bloqueio' },
      { id: 'sumiu', ok: false, motivo: 'nao_encontrada' },
    ])
    expect(d.enviar).toHaveBeenCalledTimes(1)
    expect(d.carimbar).toHaveBeenCalledTimes(1)
  })

  it('bloqueio de todos vale para qualquer profissional', async () => {
    const d = deps([consulta({ id: 'x', professional_id: 'pr9' })])
    expect(await avisarAfetados(input(['x']), d)).toEqual([{ id: 'x', ok: true }])
  })

  it('já avisado por outro bloqueio também conta como ja_avisado', async () => {
    const d = deps([consulta({ block_id: 'b-outro', block_notified_at: '2027-01-09T10:00:00.000Z' })])
    expect(await avisarAfetados(input(['a1']), d)).toEqual([{ id: 'a1', ok: false, motivo: 'ja_avisado' }])
    expect(d.enviar).not.toHaveBeenCalled()
    expect(d.carimbar).not.toHaveBeenCalled()
  })

  it('carimbo sem block_id (bloqueio excluído no meio) também conta como já avisado', async () => {
    const d = deps([consulta({ block_id: null, block_notified_at: '2027-01-09T10:00:00.000Z' })])
    expect(await avisarAfetados(input(['a1']), d)).toEqual([{ id: 'a1', ok: false, motivo: 'ja_avisado' }])
  })

  it('espera 3 a 6 s entre um envio e o próximo; nunca antes do primeiro nem por pulados', async () => {
    const ordem: string[] = []
    const d = deps(
      [
        consulta({ id: 'a1' }),
        consulta({ id: 'pulada', block_notified_at: '2027-01-09T10:00:00.000Z' }),
        consulta({ id: 'a2', patient_id: 'p2' }),
        consulta({ id: 'a3', patient_id: 'p3' }),
      ],
      {
        enviar: vi.fn(async (_c: string, p: string) => { ordem.push(`enviar ${p}`); return { status: 200, body: {} as unknown } }),
        esperar: vi.fn(async (ms: number) => { ordem.push('esperar'); expect(ms).toBeGreaterThanOrEqual(3000); expect(ms).toBeLessThanOrEqual(6000) }),
      },
    )
    await avisarAfetados(input(['sumiu', 'a1', 'pulada', 'a2', 'a3']), d)
    expect(ordem).toEqual(['enviar p1', 'esperar', 'enviar p2', 'esperar', 'enviar p3'])
  })

  it('um só envio → nenhuma espera', async () => {
    const d = deps([consulta()])
    await avisarAfetados(input(['a1']), d)
    expect(d.esperar).not.toHaveBeenCalled()
  })

  it('já avisado deste bloqueio → ja_avisado, sem envio', async () => {
    const d = deps([consulta({ block_id: 'b1', block_notified_at: '2027-01-09T10:00:00.000Z' })])
    expect(await avisarAfetados(input(['a1']), d)).toEqual([{ id: 'a1', ok: false, motivo: 'ja_avisado' }])
    expect(d.enviar).not.toHaveBeenCalled()
    expect(d.carimbar).not.toHaveBeenCalled()
  })

  it('portal ligado e paciente com nascimento → texto com o link', async () => {
    const d = deps([consulta()])
    await avisarAfetados(input(['a1']), d)
    const [clinicId, patientId, body] = vi.mocked(d.enviar).mock.calls[0] as unknown as [string, string, string]
    expect(clinicId).toBe('c1')
    expect(patientId).toBe('p1')
    expect(body).toBe(
      'Olá, Maria! Sua consulta de terça, 12/01 às 10:00 com Dra. Ana precisará ser remarcada, pois não haverá atendimento nesse horário.\n' +
        'Escolha um novo horário pelo portal: https://app.exemplo/p/tok-p1',
    )
    expect(d.linkPortal).toHaveBeenCalledWith('c1', 'p1')
  })

  it('portal ligado e paciente sem nascimento → sem link e linkPortal não é chamado', async () => {
    const d = deps([consulta({ patient: { name: 'Maria', birthdate: null } })])
    await avisarAfetados(input(['a1']), d)
    const body = (vi.mocked(d.enviar).mock.calls[0] as unknown as [string, string, string])[2]
    expect(body.endsWith(`\n${TEXTO_SEM_PORTAL}`)).toBe(true)
    expect(body).not.toContain('portal:')
    expect(d.linkPortal).not.toHaveBeenCalled()
  })

  it('portal desligado → texto termina em TEXTO_SEM_PORTAL', async () => {
    const d = deps([consulta()], { portalLigado: vi.fn(async () => false) })
    await avisarAfetados(input(['a1']), d)
    const body = (vi.mocked(d.enviar).mock.calls[0] as unknown as [string, string, string])[2]
    expect(body.endsWith(`\n${TEXTO_SEM_PORTAL}`)).toBe(true)
    expect(d.linkPortal).not.toHaveBeenCalled()
  })

  it('envio recusado → ok:false com o erro e sem carimbo; ok → carimba uma vez', async () => {
    const d = deps([consulta({ id: 'a1' }), consulta({ id: 'a2', patient_id: 'p2' })], {
      enviar: vi.fn(async (_c: string, p: string) =>
        p === 'p1'
          ? { status: 422, body: { error: 'Paciente sem WhatsApp válido' } as unknown }
          : { status: 200, body: { id: 'm2' } as unknown },
      ),
    })
    expect(await avisarAfetados(input(['a1', 'a2']), d)).toEqual([
      { id: 'a1', ok: false, motivo: 'Paciente sem WhatsApp válido' },
      { id: 'a2', ok: true },
    ])
    expect(d.carimbar).toHaveBeenCalledTimes(1)
    expect(d.carimbar).toHaveBeenCalledWith('c1', 'b1', 'a2', agora)
  })

  it('o texto não leva o motivo nem as observações do bloqueio', async () => {
    const d = deps([consulta()])
    await avisarAfetados(input(['a1']), d)
    const body = (vi.mocked(d.enviar).mock.calls[0] as unknown as [string, string, string])[2]
    expect(body).not.toContain('Viagem secreta')
    expect(body).not.toMatch(/férias|ferias/i)
  })

  it('linkPortal falha em uma consulta → só ela volta com erro; a outra é enviada', async () => {
    const d = deps([consulta({ id: 'a1' }), consulta({ id: 'a2', patient_id: 'p2' })], {
      linkPortal: vi.fn(async (_c: string, p: string) => {
        if (p === 'p1') throw new Error('RPC fora do ar')
        return `https://app.exemplo/p/tok-${p}`
      }),
    })
    expect(await avisarAfetados(input(['a1', 'a2']), d)).toEqual([
      { id: 'a1', ok: false, motivo: 'RPC fora do ar' },
      { id: 'a2', ok: true },
    ])
    expect(d.enviar).toHaveBeenCalledTimes(1)
    expect(d.carimbar).toHaveBeenCalledTimes(1)
  })

  it('carimbar falha depois do envio → ok:true e sem reenvio', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps([consulta()], { carimbar: vi.fn(async () => { throw new Error('banco fora') }) })
    expect(await avisarAfetados(input(['a1']), d)).toEqual([{ id: 'a1', ok: true }])
    expect(d.enviar).toHaveBeenCalledTimes(1)
    expect(erro.mock.calls[0][0]).toContain('[agenda/avisar]')
    erro.mockRestore()
  })

  it('ids repetidos viram um só envio', async () => {
    const d = deps([consulta()])
    expect(await avisarAfetados(input(['a1', 'a1']), d)).toEqual([{ id: 'a1', ok: true }])
    expect(d.enviar).toHaveBeenCalledTimes(1)
  })
})

describe('avisarComTrava', () => {
  it('outro envio em andamento → emAndamento, sem enviar e sem soltar a trava alheia', async () => {
    const d = deps([consulta()], { reservar: vi.fn(async () => null) })
    expect(await avisarComTrava(input(['a1']), d)).toEqual({ emAndamento: true })
    expect(d.reservar).toHaveBeenCalledWith('c1', 'b1', agora)
    expect(d.consultas).not.toHaveBeenCalled()
    expect(d.enviar).not.toHaveBeenCalled()
    expect(d.liberar).not.toHaveBeenCalled()
    expect(ERRO_ENVIO_EM_ANDAMENTO).toBe('Já há um envio de avisos em andamento para este bloqueio. Aguarde.')
  })

  it('trava livre → envia e solta a trava no fim', async () => {
    const d = deps([consulta()])
    expect(await avisarComTrava(input(['a1']), d)).toEqual({ emAndamento: false, resultados: [{ id: 'a1', ok: true }] })
    // Solta só a própria trava: se ela venceu e outro envio reservou, a dele fica.
    expect(d.liberar).toHaveBeenCalledWith('c1', 'b1', 'trava-1')
    expect(vi.mocked(d.liberar).mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(d.enviar).mock.invocationCallOrder[0])
  })

  it('erro no meio → solta a trava e repassa o erro', async () => {
    const d = deps([consulta()], { consultas: vi.fn(async () => { throw new Error('banco fora') }) })
    await expect(avisarComTrava(input(['a1']), d)).rejects.toThrow('banco fora')
    expect(d.liberar).toHaveBeenCalledTimes(1)
    expect(d.liberar).toHaveBeenCalledWith('c1', 'b1', 'trava-1')
  })

  it('falha ao soltar a trava não esconde os resultados (ela vence sozinha)', async () => {
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {})
    const d = deps([consulta()], { liberar: vi.fn(async () => { throw new Error('banco fora') }) })
    expect(await avisarComTrava(input(['a1']), d)).toEqual({ emAndamento: false, resultados: [{ id: 'a1', ok: true }] })
    expect(erro).toHaveBeenCalled()
    erro.mockRestore()
  })
})

describe('textoAviso', () => {
  it('sem {portal} no modelo e sem link → não acrescenta nada', () => {
    expect(textoAviso('Olá, {paciente}!', { paciente: 'Maria' })).toBe('Olá, Maria!')
  })
  it('com {portal} e sem link → troca a linha pelo texto sem portal', () => {
    expect(textoAviso('Olá, {paciente}!\nLink: {portal}', { paciente: 'Maria' })).toBe(`Olá, Maria!\n${TEXTO_SEM_PORTAL}`)
  })
})

describe('validarCorpoAviso', () => {
  const uuid = '11111111-1111-4111-8111-111111111111'
  it('limite por chamada é pequeno: o envio inteiro cabe com folga na validade da trava', () => {
    expect(MAX_CONSULTAS_AVISO).toBe(10)
    expect(MAX_CONSULTAS_AVISO).toBeGreaterThanOrEqual(LOTE_AVISO_CLIENTE)
    expect(validarCorpoAviso({ consultaIds: Array(MAX_CONSULTAS_AVISO).fill(uuid), modelo: 'Oi' }).ok).toBe(true)
  })
  it('aceita corpo válido', () => {
    expect(validarCorpoAviso({ consultaIds: [uuid], modelo: 'Oi' })).toEqual({ ok: true, consultaIds: [uuid], modelo: 'Oi' })
  })
  it('recusa ids inválidos, demais ids e modelo vazio ou longo', () => {
    expect(validarCorpoAviso(null).ok).toBe(false)
    expect(validarCorpoAviso({ consultaIds: ['x'], modelo: 'Oi' }).ok).toBe(false)
    expect(validarCorpoAviso({ consultaIds: [], modelo: 'Oi' }).ok).toBe(false)
    expect(validarCorpoAviso({ consultaIds: Array(MAX_CONSULTAS_AVISO + 1).fill(uuid), modelo: 'Oi' }).ok).toBe(false)
    expect(validarCorpoAviso({ consultaIds: [uuid], modelo: '   ' }).ok).toBe(false)
    expect(validarCorpoAviso({ consultaIds: [uuid], modelo: 'a'.repeat(MAX_MANUAL_LENGTH + 1) }).ok).toBe(false)
  })
})
