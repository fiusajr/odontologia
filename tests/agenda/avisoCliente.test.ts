import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  avisar, idsComFalha, jaAvisado, LOTE_AVISO_CLIENTE, MOTIVO_INTERROMPIDO, lotes, linkTelefone, mesclarResultados, podeReceber, quandoConsulta, resumoAviso, seloAvisado, textoAlertaBloqueio,
} from '@/lib/agenda/avisoCliente'
import { ERRO_ENVIO_EM_ANDAMENTO, type ResultadoAviso } from '@/lib/agenda/aviso-bloqueio'
import type { Bloqueio } from '@/lib/agenda/bloqueios'

const ok = (id: string): ResultadoAviso => ({ id, ok: true })
const falha = (id: string, motivo = 'Falha ao enviar pelo WhatsApp'): ResultadoAviso => ({ id, ok: false, motivo })

describe('resumoAviso', () => {
  it('só sucessos', () => {
    expect(resumoAviso(['a', 'b', 'c', 'd', 'e', 'f'].map(ok))).toBe('6 avisados')
  })
  it('sucessos e falhas', () => {
    expect(resumoAviso([...['a', 'b', 'c', 'd', 'e', 'f'].map(ok), falha('g')])).toBe('6 avisados, 1 falhou')
  })
  it('nenhum sucesso', () => {
    expect(resumoAviso([])).toBe('Nenhum aviso enviado')
    expect(resumoAviso([falha('a'), falha('b')])).toBe('Nenhum aviso enviado, 2 falharam')
  })
  it('singular de avisado', () => {
    expect(resumoAviso([ok('a')])).toBe('1 avisado')
  })
  it('já avisado não conta como falha', () => {
    expect(resumoAviso([ok('a'), falha('b', 'ja_avisado')])).toBe('1 avisado')
  })
})

describe('podeReceber', () => {
  it('opt-out → recusou mensagens', () => {
    expect(podeReceber({ whatsapp: '11987654321', phone: undefined, whatsapp_opt_out: true }))
      .toEqual({ ok: false, motivo: 'recusou mensagens' })
  })
  it('sem número válido → sem WhatsApp', () => {
    expect(podeReceber({ whatsapp: undefined, phone: undefined, whatsapp_opt_out: false }))
      .toEqual({ ok: false, motivo: 'sem WhatsApp' })
    expect(podeReceber({ whatsapp: '', phone: '1133334444', whatsapp_opt_out: false }))
      .toEqual({ ok: false, motivo: 'sem WhatsApp' })
  })
  it('celular no whatsapp ou no telefone → ok', () => {
    expect(podeReceber({ whatsapp: '(11) 98765-4321', phone: undefined, whatsapp_opt_out: false })).toEqual({ ok: true })
    expect(podeReceber({ whatsapp: undefined, phone: '11987654321', whatsapp_opt_out: undefined })).toEqual({ ok: true })
  })
})

describe('seloAvisado', () => {
  const carimbo = '2027-01-10T12:00:00.000Z'
  it('ativa e carimbada → true', () => {
    expect(seloAvisado({ status: 'scheduled', block_notified_at: carimbo })).toBe(true)
    expect(seloAvisado({ status: 'confirmed', block_notified_at: carimbo })).toBe(true)
  })
  it('cancelada com carimbo → false', () => {
    expect(seloAvisado({ status: 'cancelled', block_notified_at: carimbo })).toBe(false)
  })
  it('sem carimbo → false', () => {
    expect(seloAvisado({ status: 'scheduled', block_notified_at: null })).toBe(false)
    expect(seloAvisado({ status: 'scheduled' })).toBe(false)
  })
  it('em atendimento ou concluída → false', () => {
    expect(seloAvisado({ status: 'in_progress', block_notified_at: carimbo })).toBe(false)
    expect(seloAvisado({ status: 'completed', block_notified_at: carimbo })).toBe(false)
  })
})

describe('mesclarResultados', () => {
  it('troca o resultado dos ids reenviados e mantém a ordem', () => {
    expect(mesclarResultados([ok('a'), falha('b'), falha('c')], [ok('b')]))
      .toEqual([ok('a'), ok('b'), falha('c')])
  })
})

describe('quandoConsulta', () => {
  it('dia/mês e hora no fuso da clínica', () => {
    expect(quandoConsulta('2027-01-13T12:00:00.000Z', 'America/Sao_Paulo')).toBe('13/01 09:00')
  })
})

describe('avisar', () => {
  afterEach(() => vi.unstubAllGlobals())

  const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })
  const ecoa = vi.fn(async (_url: string, init: RequestInit) => {
    const { consultaIds } = JSON.parse(init.body as string) as { consultaIds: string[] }
    return resposta({ resultados: consultaIds.map(ok) })
  })
  const tamanhos = (f: ReturnType<typeof vi.fn>) =>
    f.mock.calls.map(([, init]) => (JSON.parse((init as RequestInit).body as string) as { consultaIds: string[] }).consultaIds.length)
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `a${i}`)
  const interrompido = (id: string): ResultadoAviso => ({ id, ok: false, motivo: MOTIVO_INTERROMPIDO })

  it('POST na rota do bloqueio e devolve os resultados', async () => {
    const fetchMock = vi.fn().mockResolvedValue(resposta({ resultados: [ok('a1')] }))
    vi.stubGlobal('fetch', fetchMock)
    const esperar = vi.fn(async () => {})
    await expect(avisar('b1', ['a1'], 'Olá {paciente}', { esperar })).resolves.toEqual({ resultados: [ok('a1')], erro: null })
    expect(fetchMock).toHaveBeenCalledWith('/api/agenda/bloqueios/b1/avisar', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ consultaIds: ['a1'], modelo: 'Olá {paciente}' }),
    }))
    expect(esperar).not.toHaveBeenCalled()
  })

  it('lotes pequenos, um depois do outro, com pausa entre eles e o progresso', async () => {
    expect(LOTE_AVISO_CLIENTE).toBe(5)
    ecoa.mockClear()
    vi.stubGlobal('fetch', ecoa)
    const esperar = vi.fn(async (ms: number) => { expect(ms).toBeGreaterThanOrEqual(3000); expect(ms).toBeLessThanOrEqual(6000) })
    const aoProgredir = vi.fn()
    const r = await avisar('b1', ids(12), 'x', { esperar, aoProgredir })
    expect(tamanhos(ecoa)).toEqual([5, 5, 2])
    expect(esperar).toHaveBeenCalledTimes(2)
    expect(r).toEqual({ resultados: ids(12).map(ok), erro: null })
    expect(aoProgredir.mock.calls.map(([p]) => p)).toEqual([
      { feitos: 0, total: 12, aviso: null },
      { feitos: 5, total: 12, aviso: null },
      { feitos: 10, total: 12, aviso: null },
      { feitos: 12, total: 12, aviso: null },
    ])
  })

  it('lote que falha: para, guarda os anteriores e marca o resto como interrompido', async () => {
    let n = 0
    const fetchMock = vi.fn(async (url: string, init: RequestInit) =>
      ++n === 2 ? resposta({ error: 'Erro interno. Tente novamente.' }, 500) : ecoa(url, init))
    vi.stubGlobal('fetch', fetchMock)
    const r = await avisar('b1', ids(12), 'x', { esperar: async () => {} })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(r.erro).toBe('Erro interno. Tente novamente.')
    expect(r.resultados).toEqual([...ids(12).slice(0, 5).map(ok), ...ids(12).slice(5).map(interrompido)])
    expect(idsComFalha(r.resultados)).toEqual(ids(12).slice(5))
  })

  it('resposta sem JSON ou falha de rede: mensagem genérica e nada enviado', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 500 })))
    expect(await avisar('b1', ['a1'], 'x')).toEqual({ resultados: [interrompido('a1')], erro: 'Não foi possível enviar os avisos.' })
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    expect(await avisar('b1', ['a1'], 'x')).toEqual({ resultados: [interrompido('a1')], erro: 'Não foi possível enviar os avisos.' })
  })

  it('envio em andamento (409): avisa, espera ~5 s e tenta o mesmo lote de novo', async () => {
    let n = 0
    const fetchMock = vi.fn(async (url: string, init: RequestInit) =>
      ++n === 1 ? resposta({ error: ERRO_ENVIO_EM_ANDAMENTO }, 409) : ecoa(url, init))
    vi.stubGlobal('fetch', fetchMock)
    const esperar = vi.fn(async () => {})
    const aoProgredir = vi.fn()
    const r = await avisar('b1', ['a1', 'a2'], 'x', { esperar, aoProgredir })
    expect(r).toEqual({ resultados: [ok('a1'), ok('a2')], erro: null })
    expect(tamanhos(fetchMock)).toEqual([2, 2])
    expect(esperar).toHaveBeenCalledWith(5000)
    expect(aoProgredir).toHaveBeenCalledWith({ feitos: 0, total: 2, aviso: ERRO_ENVIO_EM_ANDAMENTO })
  })

  it('409 três vezes seguidas depois da primeira: desiste com a mensagem', async () => {
    const fetchMock = vi.fn(async () => resposta({ error: ERRO_ENVIO_EM_ANDAMENTO }, 409))
    vi.stubGlobal('fetch', fetchMock)
    const esperar = vi.fn(async () => {})
    const r = await avisar('b1', ['a1'], 'x', { esperar })
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(esperar).toHaveBeenCalledTimes(3)
    expect(r).toEqual({ resultados: [interrompido('a1')], erro: ERRO_ENVIO_EM_ANDAMENTO })
  })
})

describe('jaAvisado', () => {
  it('qualquer carimbo conta, de qualquer bloqueio', () => {
    expect(jaAvisado({ block_id: 'b-outro', block_notified_at: '2027-01-10T12:00:00.000Z' })).toBe(true)
    expect(jaAvisado({ block_id: null, block_notified_at: '2027-01-10T12:00:00.000Z' })).toBe(true)
    expect(jaAvisado({ block_id: 'b1', block_notified_at: null })).toBe(false)
    expect(jaAvisado({})).toBe(false)
  })
})

describe('idsComFalha', () => {
  it('só as falhas de envio, sem os já avisados', () => {
    expect(idsComFalha([ok('a'), falha('b'), falha('c', 'ja_avisado'), falha('d', 'fora_do_bloqueio')])).toEqual(['b', 'd'])
  })
})

describe('textoAlertaBloqueio', () => {
  const b = (o: Partial<Bloqueio>): Bloqueio => ({
    id: 'b1', clinic_id: 'c1', professional_id: null, start_time: '2027-01-12T11:00:00.000Z',
    end_time: '2027-01-12T21:00:00.000Z', all_day: false, reason: 'ferias', notes: null, ...o,
  })
  it('bloqueio do profissional', () => {
    expect(textoAlertaBloqueio(b({ professional_id: 'p1' }), 'Dra. Teste')).toBe('A agenda de Dra. Teste está bloqueada neste horário: Férias')
  })
  it('bloqueio da clínica toda', () => {
    expect(textoAlertaBloqueio(b({ reason: 'evento' }), 'Dra. Teste')).toBe('A clínica está bloqueada neste horário: Evento')
  })
})

describe('lotes', () => {
  it('corta em pedaços de até n', () => {
    expect(lotes(['a', 'b', 'c', 'd', 'e'], 2)).toEqual([['a', 'b'], ['c', 'd'], ['e']])
    expect(lotes([], 2)).toEqual([])
  })
})

describe('linkTelefone', () => {
  it('não duplica o 55', () => {
    expect(linkTelefone('5511987654321')).toBe('tel:+5511987654321')
    expect(linkTelefone('(11) 98765-4321')).toBe('tel:+5511987654321')
  })
  it('fixo também liga', () => {
    expect(linkTelefone('1133334444')).toBe('tel:+551133334444')
    expect(linkTelefone('551133334444')).toBe('tel:+551133334444')
  })
  it('número inválido → null', () => {
    expect(linkTelefone('123')).toBeNull()
  })
})
