import { describe, it, expect } from 'vitest'
import { parseValor, valorParaTexto } from '@/lib/convenios/valor'

describe('parseValor', () => {
  it('aceita milhar com ponto e vírgula decimal', () => {
    expect(parseValor('1.500,00')).toBe(1500)
    expect(parseValor('R$ 1.234,56')).toBe(1234.56)
  })
  it('sem vírgula, ponto seguido de grupos de 3 dígitos é milhar', () => {
    expect(parseValor('1.500')).toBe(1500)
    expect(parseValor('R$ 2.000')).toBe(2000)
    expect(parseValor('1.234.567')).toBe(1234567)
  })
  it('sem vírgula, outro ponto é decimal', () => {
    expect(parseValor('150.5')).toBe(150.5)
    expect(parseValor('1.50')).toBe(1.5)
    expect(parseValor('150')).toBe(150)
  })
  it('vazio e lixo viram NaN', () => {
    expect(parseValor('')).toBeNaN()
    expect(parseValor('abc')).toBeNaN()
    expect(parseValor('-5')).toBeNaN()
  })
})

describe('valorParaTexto', () => {
  it('duas casas com vírgula', () => {
    expect(valorParaTexto(1500)).toBe('1500,00')
  })
})
