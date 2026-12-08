import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  avisar, idsComFalha, lotes, linkTelefone, mesclarResultados, podeReceber, quandoConsulta, resumoAviso, seloAvisado, textoAlertaBloqueio,
} from '@/lib/agenda/avisoCliente'
import type { ResultadoAviso } from '@/lib/agenda/aviso-bloqueio'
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

  it('POST na rota do bloqueio e devolve os resultados', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ resultados: [ok('a1')] }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)
    await expect(avisar('b1', ['a1'], 'Olá {paciente}')).resolves.toEqual([ok('a1')])
    expect(fetchMock).toHaveBeenCalledWith('/api/agenda/bloqueios/b1/avisar', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ consultaIds: ['a1'], modelo: 'Olá {paciente}' }),
    }))
  })

  it('erro da rota vira exceção com a mensagem dela', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'Texto vazio' }), { status: 422 }),
    ))
    await expect(avisar('b1', ['a1'], ' ')).rejects.toThrow('Texto vazio')
  })

  it('mais de 200 ids: envia em lotes, um depois do outro, e junta os resultados', async () => {
    const ids = Array.from({ length: 450 }, (_, i) => `a${i}`)
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const { consultaIds } = JSON.parse(init.body as string) as { consultaIds: string[] }
      return new Response(JSON.stringify({ resultados: consultaIds.map(ok) }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    const rs = await avisar('b1', ids, 'x')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls.map(([, init]) => (JSON.parse(init.body as string) as { consultaIds: string[] }).consultaIds.length))
      .toEqual([200, 200, 50])
    expect(rs.map((r) => r.id)).toEqual(ids)
  })

  it('resposta sem JSON vira exceção genérica', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('boom', { status: 500 })))
    await expect(avisar('b1', ['a1'], 'x')).rejects.toThrow('Não foi possível enviar os avisos.')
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
