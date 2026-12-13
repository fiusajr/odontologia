import { describe, expect, test } from 'vitest'
import { lerArgumentos, planoExecucao, resumirExecucao, variaveisFaltando } from '../../scripts/videos/execucao.mjs'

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

  const b3 = { id: 'b3', alteraDados: true, serie: 'B', modos: ['deitado'] }
  test('sem modo pedido, grava os modos de cada roteiro', () => {
    expect(planoExecucao([r('a8', false), b3], [], null).map((p) => `${p.id}:${p.modo}`)).toEqual(['a8:deitado', 'a8:em-pe', 'b3:deitado'])
  })
  test('filtra por série (sem série no roteiro = A)', () => {
    expect(planoExecucao([r('a8', false), b3], [], null, { serie: 'B' }).map((p) => p.id)).toEqual(['b3'])
    expect(planoExecucao([r('a8', false), b3], [], ['deitado'], { serie: 'A' }).map((p) => p.id)).toEqual(['a8'])
  })
  test('modo pedido para todos pula quem não tem', () => {
    expect(planoExecucao([r('a8', false), b3], [], ['em-pe']).map((p) => p.id)).toEqual(['a8'])
  })
  test('modo que o vídeo pedido não tem, ou nada a gravar, é erro', () => {
    expect(() => planoExecucao([b3], ['b3'], ['em-pe'])).toThrow('b3 não tem a versão em-pe')
    expect(() => planoExecucao([b3], [], ['em-pe'])).toThrow('nenhum vídeo para gravar')
    expect(() => planoExecucao([b3], ['b3'], null, { serie: 'A' })).toThrow('nenhum vídeo para gravar')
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

describe('lerArgumentos', () => {
  test('lê ids, modo e série', () => {
    expect(lerArgumentos(['b3', '--modo=deitado', '--serie=B'])).toEqual({ ids: ['b3'], modo: 'deitado', serie: 'B' })
    expect(lerArgumentos([])).toEqual({ ids: [], modo: null, serie: null })
  })
  test('recusa valor ou opção inválida', () => {
    expect(() => lerArgumentos(['--modo=lado'])).toThrow('--modo deve ser deitado ou em-pe')
    expect(() => lerArgumentos(['--serie=C'])).toThrow('--serie deve ser A ou B')
    expect(() => lerArgumentos(['--seri=B'])).toThrow('opção desconhecida: --seri=B')
  })
})
