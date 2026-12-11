import { describe, expect, test } from 'vitest'
import CONFIG from '../../scripts/videos/config.mjs'
import { htmlPalco } from '../../scripts/videos/palco.mjs'

const base = {
  modo: 'deitado' as const,
  titulo: ['Orçamento aprovado', 'pelo celular'] as [string, string],
  subtitulo: 'sem o paciente voltar à clínica',
  demonstrativa: false,
  aparelhos: { pc: '/orcamentos', cel: '/orcamento/abc' },
  config: CONFIG,
}

describe('htmlPalco', () => {
  test('escapa texto do título e do contato', () => {
    const h = htmlPalco({ ...base, titulo: ['A <b>', 'x & "y"'], config: { ...CONFIG, contato: '<script>' } })
    expect(h).not.toContain('A <b>')
    expect(h).toContain('A &lt;b&gt;')
    expect(h).toContain('x &amp; &quot;y&quot;')
    expect(h).not.toContain('<script>')
  })

  test('selo só nos demonstrativos', () => {
    expect(htmlPalco({ ...base, demonstrativa: true })).toContain('Cena demonstrativa')
    expect(htmlPalco(base)).not.toContain('Cena demonstrativa')
  })

  test('cartão final traz CTA, contato e crédito', () => {
    const h = htmlPalco(base)
    expect(h).toContain('Peça uma demonstração')
    expect(h).toContain(CONFIG.contato)
    expect(h).toContain(CONFIG.credito)
    expect(h).toContain(CONFIG.slogan)
  })

  test('layout em pé usa 1080x1920 e deitado 1920x1080', () => {
    expect(htmlPalco({ ...base, modo: 'em-pe' })).toContain('width:1080px;height:1920px')
    expect(htmlPalco(base)).toContain('width:1920px;height:1080px')
  })

  test('aparelho ausente não gera iframe', () => {
    const h = htmlPalco({ ...base, aparelhos: { pc: '/relatorios' } })
    expect(h).toContain('id="fpc"')
    expect(h).not.toContain('id="fcel"')
  })

  test('iframes com o tamanho fixo de computador e celular', () => {
    const h = htmlPalco(base)
    expect(h).toContain('id="fpc" src="/orcamentos" width="1280" height="720"')
    expect(h).toContain('id="fcel" src="/orcamento/abc" width="390" height="844"')
  })

  test('tem os elementos que o motor usa', () => {
    const h = htmlPalco(base)
    for (const id of ['pc', 'cel', 'leg', 'abre', 'fecha', 'cursor']) expect(h).toContain(`id="${id}"`)
  })
})
