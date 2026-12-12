import { describe, expect, test } from 'vitest'
import CONFIG from '../../scripts/videos/config.mjs'
import { htmlPalco, inteiroNaJanela } from '../../scripts/videos/palco.mjs'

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

describe('zoomTransform', () => {
  test('leva o ponto escolhido para o alvo, na escala pedida', async () => {
    const { zoomTransform } = await import('../../scripts/videos/palco.mjs')
    const pos = { x: 70, y: 150 }
    const atual = { tx: 0, ty: 0, S: 0.95 }
    const P = { x: 70 + 0.95 * 640, y: 150 + 0.95 * 400 } // ponto local (640, 400)
    const z = zoomTransform({ pos, atual, P, alvo: { x: 960, y: 520 }, S: 1.9 })
    expect(z.S).toBe(1.9)
    // o ponto local (640, 400) cai no alvo
    expect(pos.x + z.tx + z.S * 640).toBeCloseTo(960)
    expect(pos.y + z.ty + z.S * 400).toBeCloseTo(520)
  })
  test('funciona a partir de um zoom já aplicado', async () => {
    const { zoomTransform } = await import('../../scripts/videos/palco.mjs')
    const pos = { x: 70, y: 150 }
    const atual = { tx: -300, ty: -100, S: 1.5 }
    const P = { x: 70 - 300 + 1.5 * 200, y: 150 - 100 + 1.5 * 100 } // ponto local (200, 100)
    const z = zoomTransform({ pos, atual, P, alvo: { x: 500, y: 500 }, S: 2 })
    expect(pos.x + z.tx + 2 * 200).toBeCloseTo(500)
    expect(pos.y + z.ty + 2 * 100).toBeCloseTo(500)
  })
})

describe('conversa no celular', () => {
  const comConversa = { ...base, aparelhos: { pc: '/agenda' }, conversa: { nome: 'Clínica Demonstração' } }
  test('desenha o celular com a conversa no lugar do iframe', () => {
    const h = htmlPalco(comConversa)
    expect(h).toContain('id="cel"')
    expect(h).toContain('id="conversa"')
    expect(h).toContain('Clínica Demonstração')
    expect(h).not.toContain('id="fcel"')
  })
  test('não usa marca nem nome do WhatsApp', () => {
    expect(htmlPalco(comConversa)).not.toMatch(/whatsapp/i)
  })
  test('sem conversa não há área de conversa', () => {
    expect(htmlPalco(base)).not.toContain('id="conversa"')
  })
})

describe('htmlPalco — rolagem', () => {
  test('o palco não rola nem por script (rolar um elemento do aparelho não tira logo e legenda do quadro)', () => {
    const h = htmlPalco({ modo: 'em-pe', titulo: ['a', 'b'], subtitulo: '', demonstrativa: false, aparelhos: { pc: '/x' }, config: CONFIG })
    expect(h).toMatch(/html,body\{[^}]*overflow:clip/)
  })
})

describe('inteiroNaJanela', () => {
  test('dentro da altura visível', () => {
    expect(inteiroNaJanela({ top: 10, bottom: 300 }, 720)).toBe(true)
  })
  test('cortado embaixo ou em cima', () => {
    expect(inteiroNaJanela({ top: 600, bottom: 900 }, 720)).toBe(false)
    expect(inteiroNaJanela({ top: -20, bottom: 200 }, 720)).toBe(false)
  })
})

describe('Série B no palco', () => {
  const B = htmlPalco({ ...base, aparelhos: { pc: '/agenda' }, serie: 'B' })
  test('fecha com a Ajuda e o crédito, sem pedir demonstração nem contato vazio', () => {
    expect(B).toContain('Dúvidas?')
    expect(B).toContain('Consulte a Ajuda, no menu do sistema')
    expect(B).toContain('CC BY 4.0')
    expect(B).not.toContain('Peça uma demonstração')
    expect(B).not.toContain('contato a definir')
    expect(B).not.toContain('class="contato"')
  })
  test('mostra o contato de suporte, escapado, quando preenchido', () => {
    expect(htmlPalco({ ...base, serie: 'B', config: { ...CONFIG, contatoSuporte: '<b>(11)' } })).toContain('&lt;b&gt;(11)')
  })
  test('só a Série B tem o caminho no alto', () => {
    expect(B).toContain('id="caminho"')
    expect(htmlPalco(base)).not.toContain('id="caminho"')
    expect(htmlPalco(base)).toContain('Peça uma demonstração')
  })
  test('a música da Série B é mais baixa', () => {
    expect(CONFIG.series.A.volume).toBe(0.5)
    expect(CONFIG.series.B.volume).toBeLessThan(CONFIG.series.A.volume)
  })
})
