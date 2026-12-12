import { describe, expect, test } from 'vitest'
import CONFIG from '../../scripts/videos/config.mjs'
import { textoPublicacao } from '../../scripts/videos/publicar.mjs'

const roteiros = [
  { id: 'a5-orcamento', titulo: ['x', 'y'] },
  { id: 'b3-marcar-consulta', serie: 'B', tituloAjuda: 'Marcar uma consulta', capitulos: ['agenda'], descricao: 'Do horário livre à consulta salva.' },
]

describe('textoPublicacao', () => {
  const t = textoPublicacao(roteiros, CONFIG)
  test('traz arquivo, título, descrição, crédito e visibilidade de cada vídeo da Série B', () => {
    expect(t).toContain('b3-marcar-consulta-deitado.mp4')
    expect(t).toContain('Marcar uma consulta | Dental')
    expect(t).toContain('Do horário livre à consulta salva.')
    expect(t).toContain(CONFIG.credito)
    expect(t).toContain('Visibilidade: Não listado')
  })
  test('deixa a Série A de fora', () => {
    expect(t).not.toContain('a5-orcamento')
  })
})
