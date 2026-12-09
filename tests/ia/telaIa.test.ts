import { describe, it, expect } from 'vitest'
import { abrirChavePropria, faixaFranquia, textoUsoFranquia } from '@/lib/ia/telaIa'

const franquia = (p: Partial<{ incluida: boolean; percentual: number; evolucoesRestantes: number; esgotada: boolean; agenteParado: boolean }> = {}) => ({
  incluida: true, percentual: 10, evolucoesRestantes: 100, esgotada: false, agenteParado: false, ...p,
})

describe('faixaFranquia', () => {
  it('chave própria ou franquia nula: sem faixa', () => {
    expect(faixaFranquia({ chavePropria: true, franquia: franquia({ percentual: 100 }) })).toBeNull()
    expect(faixaFranquia({ chavePropria: false, franquia: null })).toBeNull()
  })
  it('abaixo de 80%: sem faixa', () => {
    expect(faixaFranquia({ chavePropria: false, franquia: franquia({ percentual: 79 }) })).toBeNull()
  })
  it('80%: atenção', () => {
    expect(faixaFranquia({ chavePropria: false, franquia: franquia({ percentual: 80 }) }))
      .toEqual({ nivel: 'atencao', texto: 'IA incluída no plano: 80% usada este mês' })
  })
  it('100%: esgotada', () => {
    expect(faixaFranquia({ chavePropria: false, franquia: franquia({ percentual: 100, esgotada: true }) }))
      .toEqual({ nivel: 'esgotada', texto: 'A IA incluída no plano acabou este mês — volta no dia 1º' })
  })
  it('agente parado: aviso do agente', () => {
    expect(faixaFranquia({ chavePropria: false, franquia: franquia({ percentual: 110, esgotada: true, agenteParado: true }) }))
      .toEqual({ nivel: 'agente', texto: 'A IA do plano acabou — o agente do WhatsApp está pausado até o dia 1º' })
  })
  it('não incluída: sem faixa', () => {
    expect(faixaFranquia({ chavePropria: false, franquia: franquia({ incluida: false, percentual: 100 }) })).toBeNull()
  })
})

describe('abrirChavePropria', () => {
  it('só abre de início com a franquia esgotada e sem chave própria', () => {
    expect(abrirChavePropria({ chavePropria: false, franquia: franquia({ percentual: 100, esgotada: true }) })).toBe(true)
    expect(abrirChavePropria({ chavePropria: false, franquia: franquia({ percentual: 99 }) })).toBe(false)
    expect(abrirChavePropria({ chavePropria: true, franquia: null })).toBe(false)
    expect(abrirChavePropria({ chavePropria: false, franquia: null })).toBe(false)
  })
})

describe('textoUsoFranquia', () => {
  it('incluída', () => {
    expect(textoUsoFranquia(franquia({ percentual: 40, evolucoesRestantes: 375 })))
      .toBe('40% usada · dá para cerca de 375 evoluções ditadas')
  })
  it('não incluída', () => {
    expect(textoUsoFranquia(franquia({ incluida: false }))).toBe('A IA não está incluída no seu plano.')
  })
  it('esgotada ou agente parado: volta no dia 1º e aponta para a chave própria', () => {
    const texto = 'Acabou este mês; volta no dia 1º. Para continuar agora, use sua própria chave abaixo.'
    expect(textoUsoFranquia(franquia({ percentual: 100, esgotada: true, evolucoesRestantes: 0 }))).toBe(texto)
    expect(textoUsoFranquia(franquia({ percentual: 110, esgotada: true, agenteParado: true, evolucoesRestantes: 0 }))).toBe(texto)
  })
})
