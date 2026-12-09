import { describe, it, expect } from 'vitest'
import {
  cotacaoDolar,
  custoCentavos,
  limiteCentavos,
  marcosAtingidos,
  percentualUsado,
  evolucoesRestantes,
  mesDe,
} from '@/lib/ia/franquia'

describe('cotacaoDolar', () => {
  it('usa o padrão 6 e aceita valor válido', () => {
    expect(cotacaoDolar({})).toBe(6)
    expect(cotacaoDolar({ IA_COTACAO_DOLAR: '5.5' })).toBe(5.5)
    expect(cotacaoDolar({ IA_COTACAO_DOLAR: 'abc' })).toBe(6)
    expect(cotacaoDolar({ IA_COTACAO_DOLAR: '0' })).toBe(6)
  })
})

describe('custoCentavos', () => {
  it('áudio', () => {
    expect(custoCentavos([{ model: 'gpt-transcribe', audio_seconds: 600, input_tokens: 0, output_tokens: 0 }], 6)).toBe(27)
  })
  it('tokens', () => {
    expect(custoCentavos([{ model: 'gpt-6-luna', audio_seconds: 0, input_tokens: 1_000_000, output_tokens: 1_000_000 }], 6)).toBe(360)
  })
  it('vazio', () => {
    expect(custoCentavos([], 6)).toBe(0)
  })
})

describe('limiteCentavos', () => {
  it('consultório = franquia; whatsapp = +10%', () => {
    expect(limiteCentavos(3000, 'consultorio')).toBe(3000)
    expect(limiteCentavos(3000, 'whatsapp')).toBe(3300)
  })
})

describe('marcosAtingidos', () => {
  it('marcos 80, 100 e 110', () => {
    expect(marcosAtingidos(2399, 3000)).toEqual([])
    expect(marcosAtingidos(2400, 3000)).toEqual([80])
    expect(marcosAtingidos(3000, 3000)).toEqual([80, 100])
    expect(marcosAtingidos(3300, 3000)).toEqual([80, 100, 110])
    expect(marcosAtingidos(500, 0)).toEqual([])
  })
})

describe('percentualUsado', () => {
  it('inteiro limitado a 110', () => {
    expect(percentualUsado(1500, 3000)).toBe(50)
    expect(percentualUsado(9999, 3000)).toBe(110)
    expect(percentualUsado(10, 0)).toBe(0)
    expect(percentualUsado(29, 100)).toBe(29)
  })
})

describe('evolucoesRestantes', () => {
  it('estima pelo custo provisório', () => {
    expect(evolucoesRestantes(0, 3000, 6)).toBe(625)
    expect(evolucoesRestantes(3500, 3000, 6)).toBe(0)
  })
})

describe('mesDe', () => {
  it('mês civil em America/Sao_Paulo', () => {
    expect(mesDe(new Date('2026-12-01T02:00:00Z'))).toBe('2026-11')
    expect(mesDe(new Date('2026-12-01T03:00:00Z'))).toBe('2026-12')
  })
})
