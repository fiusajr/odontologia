import { describe, expect, test } from 'vitest'
import { caixaRealce, textoCaminho } from '../../scripts/videos/motor.mjs'

describe('textoCaminho', () => {
  test('junta as telas com a seta', () => {
    expect(textoCaminho(['Agenda', 'Nova consulta'])).toBe('Agenda › Nova consulta')
    expect(textoCaminho(['Agenda'])).toBe('Agenda')
  })
})

describe('caixaRealce', () => {
  test('contorna o elemento com folga', () => {
    expect(caixaRealce({ x: 100, y: 50, width: 80, height: 30 })).toEqual({ left: 94, top: 44, width: 92, height: 42 })
  })
})
