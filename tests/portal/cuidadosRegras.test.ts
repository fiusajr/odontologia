import { describe, it, expect } from 'vitest'
import { casaGuia, acharGuias, validarGuia, type GuiaCuidado } from '@/lib/portal/cuidados/regras'

const guia = (over: Partial<GuiaCuidado>): GuiaCuidado => ({
  id: 'g', titulo: 'G', palavras_chave: [], exclusoes: [], corpo: 'x', ativo: true, ...over,
})
const extracao = guia({ id: 'ext', titulo: 'Extração', palavras_chave: ['extração', 'exodontia', 'exo'] })
const implante = guia({ id: 'imp', titulo: 'Implante', palavras_chave: ['implante'], exclusoes: ['remoção', 'explante'] })

describe('casaGuia', () => {
  it.each(['Exo 48', 'EXTRAÇÃO do 38', 'exodontia'])('Extração casa com %s', (p) => {
    expect(casaGuia(p, extracao)).toBe(true)
  })
  it.each(['exótico', 'Endo'])('Extração não casa com %s', (p) => {
    expect(casaGuia(p, extracao)).toBe(false)
  })
  it('implante e exclusões', () => {
    expect(casaGuia('Implante 36', implante)).toBe(true)
    expect(casaGuia('Remoção de implante', implante)).toBe(false)
    expect(casaGuia('Explante', implante)).toBe(false)
  })
  it('termo de várias palavras exige sequência', () => {
    const g = guia({ palavras_chave: ['dente siso'] })
    expect(casaGuia('extração dente siso 18', g)).toBe(true)
    expect(casaGuia('siso dente', g)).toBe(false)
  })
  it('guia inativo nunca casa', () => {
    expect(casaGuia('Exo 48', { ...extracao, ativo: false })).toBe(false)
  })
})

describe('acharGuias', () => {
  it('agrupa por guia, na ordem dos guias, sem guias vazios', () => {
    const outro = guia({ id: 'outro', palavras_chave: ['clareamento'] })
    const r = acharGuias(
      [{ id: 'a', procedure: 'Exo 18' }, { id: 'b', procedure: 'Exo 28' }, { id: 'c', procedure: 'Implante 36' }],
      [implante, outro, extracao],
    )
    expect(r.map((x) => [x.guia.id, x.treatment_ids])).toEqual([['imp', ['c']], ['ext', ['a', 'b']]])
  })
})

describe('validarGuia', () => {
  it('normaliza título e termos', () => {
    const r = validarGuia({ titulo: ' Siso ', palavras_chave: 'siso, siso, ', corpo: 'x' })
    expect(r).toEqual({ ok: true, guia: { titulo: 'Siso', palavras_chave: ['siso'], exclusoes: [], corpo: 'x', ativo: true } })
  })
  it('aceita array', () => {
    const r = validarGuia({ titulo: 'a', palavras_chave: ['a', 'b'], exclusoes: ['c'], corpo: 'x', ativo: false })
    expect(r.ok && r.guia.ativo).toBe(false)
  })
  it('erros', () => {
    expect(validarGuia({ titulo: '', palavras_chave: 'a', corpo: 'x' })).toEqual({ ok: false, error: 'Informe o título.' })
    expect(validarGuia({ titulo: 'a', palavras_chave: ' , ', corpo: 'x' })).toEqual({ ok: false, error: 'Informe ao menos uma palavra-chave.' })
    const longo = validarGuia({ titulo: 'a', palavras_chave: 'a', corpo: 'x'.repeat(4001) })
    expect(longo).toEqual({ ok: false, error: 'Texto dos cuidados vazio ou muito longo.' })
    expect(validarGuia(null).ok).toBe(false)
  })
})
