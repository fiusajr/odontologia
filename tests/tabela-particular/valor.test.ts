import { describe, it, expect } from 'vitest'
import { lerValor } from '@/lib/tabela-particular/valor'

describe('lerValor', () => {
  it('aceita milhar com ponto e vírgula decimal', () => {
    expect(lerValor('1.500,00')).toBe(1500)
    expect(lerValor('R$ 1.234.567,89')).toBe(1234567.89)
  })
  it('aceita vírgula e ponto decimais', () => {
    expect(lerValor('150,5')).toBe(150.5)
    expect(lerValor('150.5')).toBe(150.5)
    expect(lerValor('150')).toBe(150)
  })
  it('sem vírgula, ponto seguido de grupos de 3 dígitos é milhar', () => {
    expect(lerValor('1.500')).toBe(1500)
    expect(lerValor('R$ 2.000')).toBe(2000)
    expect(lerValor('1.234.567')).toBe(1234567)
    expect(lerValor('1.50')).toBe(1.5)
    expect(lerValor('1.5000')).toBe(1.5)
  })
  it('vazio é null e lixo é inválido', () => {
    expect(lerValor('')).toBeNull()
    expect(lerValor('  ')).toBeNull()
    expect(lerValor('abc')).toBeUndefined()
    expect(lerValor('-5')).toBeUndefined()
  })
  it('acima de 99999999,99 é inválido', () => {
    expect(lerValor('99999999,99')).toBe(99999999.99)
    expect(lerValor('100000000')).toBeUndefined()
  })
})
