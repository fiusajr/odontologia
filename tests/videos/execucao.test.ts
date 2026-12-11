import { describe, expect, test } from 'vitest'
import { planoExecucao, resumirExecucao, variaveisFaltando } from '../../scripts/videos/execucao.mjs'

const r = (id: string, alteraDados: boolean) => ({ id, alteraDados })

describe('planoExecucao', () => {
  test('reseta a demo antes de cada passada de roteiro que altera dados', () => {
    expect(planoExecucao([r('a5', true), r('a8', false)], [], ['deitado', 'em-pe'])).toEqual([
      { id: 'a5', modo: 'deitado', resetarDemo: true },
      { id: 'a5', modo: 'em-pe', resetarDemo: true },
      { id: 'a8', modo: 'deitado', resetarDemo: false },
      { id: 'a8', modo: 'em-pe', resetarDemo: false },
    ])
  })
  test('filtra por id, na ordem dos roteiros', () => {
    expect(planoExecucao([r('a5', true), r('a8', false)], ['a8'], ['deitado'])).toEqual([
      { id: 'a8', modo: 'deitado', resetarDemo: false },
    ])
  })
  test('recusa id desconhecido', () => {
    expect(() => planoExecucao([r('a5', true)], ['zz'], ['deitado'])).toThrow('roteiro desconhecido: zz')
  })
})

describe('resumirExecucao', () => {
  test('lista falhas e marca falhou', () => {
    const s = resumirExecucao([
      { id: 'a5', modo: 'deitado', arquivo: 'videos/a5-deitado.mp4' },
      { id: 'a5', modo: 'em-pe', erro: 'cena 3: tempo esgotado' },
    ])
    expect(s.falhou).toBe(true)
    expect(s.texto).toContain('1 vídeos ok, 1 falharam')
    expect(s.texto).toContain('- a5 (em-pe): cena 3: tempo esgotado')
  })
  test('tudo ok', () => {
    expect(resumirExecucao([{ id: 'a8', modo: 'deitado', arquivo: 'x' }])).toEqual({ texto: '1 vídeos ok, 0 falharam', falhou: false })
  })
})

describe('variaveisFaltando', () => {
  const roteiros = [{ id: 'a4', exige: ['PORTAL_SECRET'] }, { id: 'a8' }]
  test('lista as variáveis exigidas pelos roteiros do plano que estão vazias', () => {
    expect(variaveisFaltando(roteiros, [{ id: 'a4' }, { id: 'a4' }, { id: 'a8' }], { PORTAL_SECRET: '' })).toEqual(['PORTAL_SECRET'])
  })
  test('nada falta quando a variável existe ou o roteiro não está no plano', () => {
    expect(variaveisFaltando(roteiros, [{ id: 'a4' }], { PORTAL_SECRET: 'x' })).toEqual([])
    expect(variaveisFaltando(roteiros, [{ id: 'a8' }], {})).toEqual([])
  })
})
