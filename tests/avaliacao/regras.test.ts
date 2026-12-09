import { describe, expect, it } from 'vitest'
import {
  escolherCandidatos,
  googleUrlValida,
  janelaConsultas,
  modeloValido,
  notaBaixa,
  resumo,
  type ConsultaConcluida,
  type PedidoAnterior,
} from '@/lib/avaliacao/regras'

const TZ = 'America/Sao_Paulo'
const AGORA = new Date('2026-12-08T12:00:00Z')

// hora local de Sao Paulo (UTC-3)
const c = (id: string, p: string, dia: string, hhmm: string): ConsultaConcluida => ({
  id,
  patient_id: p,
  professional_id: 'pro1',
  start_time: new Date(`${dia}T${hhmm}:00-03:00`).toISOString(),
})
const ant = (p: string, over: Partial<PedidoAnterior> = {}): PedidoAnterior => ({
  patient_id: p,
  created_at: '2026-10-08T12:00:00Z',
  answered_at: null,
  enviada: true,
  ...over,
})

describe('janelaConsultas', () => {
  it('vai de 05/12 00:00 a 08/12 00:00 local', () => {
    const { inicio, fim } = janelaConsultas(AGORA, TZ)
    expect(inicio.toISOString()).toBe('2026-12-05T03:00:00.000Z')
    expect(fim.toISOString()).toBe('2026-12-08T03:00:00.000Z')
  })
})

describe('escolherCandidatos', () => {
  it('inclui consulta de ontem, exclui hoje e antes da janela', () => {
    const r = escolherCandidatos(
      [c('a', 'p1', '2026-12-07', '15:00'), c('b', 'p2', '2026-12-08', '09:00'), c('d', 'p3', '2026-12-04', '10:00')],
      [],
      AGORA,
      TZ,
    )
    expect(r.map((x) => x.appointmentId)).toEqual(['a'])
  })

  it('duas consultas no mesmo dia: fica a das 09:00', () => {
    const r = escolherCandidatos([c('tarde', 'p1', '2026-12-07', '15:00'), c('manha', 'p1', '2026-12-07', '09:00')], [], AGORA, TZ)
    expect(r).toHaveLength(1)
    expect(r[0].appointmentId).toBe('manha')
    expect(r[0].dedupeKey).toBe('review:p1:2026-12-07')
    expect(r[0].dia).toBe('2026-12-07')
    expect(r[0].patientId).toBe('p1')
    expect(r[0].professionalId).toBe('pro1')
  })

  it('pedido enviado há 2 meses exclui o paciente', () => {
    const r = escolherCandidatos([c('a', 'p1', '2026-12-07', '09:00')], [ant('p1', { created_at: '2026-10-08T12:00:00Z' })], AGORA, TZ)
    expect(r).toEqual([])
  })

  it('pedido com mais de 3 meses não exclui', () => {
    const r = escolherCandidatos([c('a', 'p1', '2026-12-07', '09:00')], [ant('p1', { created_at: '2026-08-01T12:00:00Z' })], AGORA, TZ)
    expect(r).toHaveLength(1)
  })

  it('pedido não enviado e não respondido não exclui', () => {
    const r = escolherCandidatos([c('a', 'p1', '2026-12-07', '09:00')], [ant('p1', { enviada: false })], AGORA, TZ)
    expect(r).toHaveLength(1)
  })

  it('pedido respondido mesmo com enviada false exclui', () => {
    const r = escolherCandidatos(
      [c('a', 'p1', '2026-12-07', '09:00')],
      [ant('p1', { enviada: false, answered_at: '2026-11-20T12:00:00Z' })],
      AGORA,
      TZ,
    )
    expect(r).toEqual([])
  })

  it('pedido de outro paciente não exclui', () => {
    const r = escolherCandidatos([c('a', 'p1', '2026-12-07', '09:00')], [ant('p2')], AGORA, TZ)
    expect(r).toHaveLength(1)
  })

  it('paciente com 05/12 e 07/12 fica só com 07/12', () => {
    const r = escolherCandidatos([c('a', 'p1', '2026-12-05', '09:00'), c('b', 'p1', '2026-12-07', '09:00')], [], AGORA, TZ)
    expect(r.map((x) => x.dedupeKey)).toEqual(['review:p1:2026-12-07'])
  })
})

describe('notaBaixa', () => {
  it('3 é baixa, 4 não', () => {
    expect(notaBaixa(3)).toBe(true)
    expect(notaBaixa(4)).toBe(false)
  })
})

describe('googleUrlValida', () => {
  it('aceita https válido', () => {
    expect(googleUrlValida('https://g.page/r/abc/review')).toBe(true)
  })
  it('recusa inválidos', () => {
    expect(googleUrlValida('http://x')).toBe(false)
    expect(googleUrlValida('javascript:alert(1)')).toBe(false)
    expect(googleUrlValida('https://' + 'a'.repeat(493))).toBe(false) // 501
    expect(googleUrlValida('https://')).toBe(false)
    expect(googleUrlValida(42)).toBe(false)
  })
})

describe('modeloValido', () => {
  it('exige {avaliacao}', () => {
    expect(modeloValido('Oi, avalie')).toBe(false)
    expect(modeloValido('Oi, avalie: {avaliacao}')).toBe(true)
  })
})

describe('resumo', () => {
  it('calcula média, respostas, taxa, google e paraRetornar', () => {
    const r = resumo([
      { rating: 5, enviada: true, google_clicked_at: '2026-12-01T00:00:00Z', resolved_at: null },
      { rating: 2, enviada: true, google_clicked_at: null, resolved_at: null },
      { rating: null, enviada: true, google_clicked_at: null, resolved_at: null },
      { rating: null, enviada: false, google_clicked_at: null, resolved_at: null },
      { rating: 3, enviada: true, google_clicked_at: null, resolved_at: '2026-12-02T00:00:00Z' },
    ])
    expect(r).toEqual({ media: 3.3, respostas: 3, taxa: 0.75, google: 1, paraRetornar: 1 })
  })
  it('sem dados devolve nulos', () => {
    expect(resumo([])).toEqual({ media: null, respostas: 0, taxa: null, google: 0, paraRetornar: 0 })
  })
})
