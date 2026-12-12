import { describe, expect, test } from 'vitest'
import { eventoFala, filaRespostas, CONEXAO_SIMULADA } from '../../scripts/videos/simulacoes.mjs'

describe('eventoFala', () => {
  test('é um resultado final com a frase no formato do Chrome', () => {
    const e = eventoFala('Ok Dental, salvar')
    expect(e.resultIndex).toBe(0)
    expect(e.results[0].isFinal).toBe(true)
    expect(e.results[0][0].transcript).toBe('Ok Dental, salvar')
    expect(e.results.length).toBe(1)
  })
})

describe('filaRespostas', () => {
  test('devolve na ordem e depois repete a última', () => {
    const proxima = filaRespostas(['a', 'b'])
    expect([proxima(), proxima(), proxima()]).toEqual(['a', 'b', 'b'])
  })
  test('fila vazia devolve undefined', () => {
    expect(filaRespostas([])()).toBeUndefined()
  })
})

describe('CONEXAO_SIMULADA', () => {
  test('liga a IA e o Ok Dental', () => {
    expect(CONEXAO_SIMULADA.conectado).toBe(true)
    expect(CONEXAO_SIMULADA.vozComando).toBe(true)
  })
})

describe('respostaOrganizar', () => {
  test('monta o texto com os títulos do sistema e omite seções vazias', async () => {
    const { respostaOrganizar } = await import('../../scripts/videos/simulacoes.mjs')
    const r = respostaOrganizar({ motivo: 'Dor', procedimentos: 'Restauração', observacoes: '', proximos_passos: null })
    expect(r.texto).toBe('Motivo\nDor\n\nProcedimentos realizados\nRestauração')
    expect(r.sugestoes).toEqual([])
  })
})
