// A8 — Indicadores. Visão geral (cartões, orçamentos, tendência) e Avaliações. A demo não tem
// avaliações: o preparo cria avaliações fictícias (pedido do dono), ver prepararAvaliacoes.
import { prepararAvaliacoes } from '../preparar.mjs'

// Em pé a escala do zoom é do pc inteiro (1280 px): acima de ~0.9 os quadros largos saem do vídeo.
const ZOOM = { deitado: 1.3, 'em-pe': 0.9 }

const secao = (c, titulo) => c.pc.locator('section').filter({ has: c.pc.getByRole('heading', { name: titulo, exact: true }) }).first()
const cartoes = (c) => c.pc.locator('div.grid').filter({ has: c.pc.getByText('Aprovação de orçamentos', { exact: true }) }).first()

export default {
  id: 'a8-indicadores',
  titulo: ['Indicadores da clínica', 'em uma tela'],
  subtitulo: 'comparecimento, ticket médio, orçamentos e avaliações',
  demonstrativa: false,
  alteraDados: false,
  async preparar(db, clinicId) {
    await prepararAvaliacoes(db, clinicId)
    return {}
  },
  aparelhos: () => ({ pc: '/relatorios' }),
  async pronto(c) {
    await c.pc.getByText('Aprovação de orçamentos', { exact: true }).first().waitFor()
  },
  cenas: [
    {
      fala: 'Como está a sua clínica este mês? O Dental responde em números.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'Comparecimento, faltas, ticket médio e aprovação de orçamentos, sempre comparados com o mês anterior.',
      legenda: 'Os números do mês, comparados',
      async acao(c) {
        await c.zoom('pc', cartoes(c), ZOOM[c.modo])
        for (const t of ['Comparecimento', 'Faltas', 'Ticket médio', 'Aprovação de orçamentos']) {
          await c.apontar(cartoes(c).getByText(t, { exact: true }))
          await c.pausa(300)
        }
      },
    },
    {
      fala: 'Nos orçamentos, você vê quanto foi apresentado, quanto foi aprovado e a taxa de cada dentista.',
      legenda: 'Orçamentos por dentista',
      async acao(c) {
        await c.zoom('pc', secao(c, 'Orçamentos'), ZOOM[c.modo])
        await c.pausa(1500)
      },
    },
    {
      fala: 'E a tendência dos últimos seis meses mostra para onde a clínica está indo.',
      legenda: 'Tendência de seis meses',
      async acao(c) {
        await c.zoom('pc', secao(c, 'Tendência (6 meses)'), ZOOM[c.modo])
        await c.pausa(1500)
      },
    },
    {
      fala: 'E nas avaliações, você vê a nota que os pacientes dão à clínica, e quem precisa de um retorno.',
      legenda: 'Avaliações dos pacientes',
      async acao(c) {
        await c.zoom('pc', null)
        await c.semEspera(async () => {
          await c.clicar(c.pc.getByRole('link', { name: 'Avaliações' }))
          await c.pc.getByText('Nota média', { exact: true }).waitFor()
          await c.pc.getByText(/atrasou quase 40 minutos/).waitFor()
        }, { manter: 1 })
        const grade = c.pc.locator('div.grid').filter({ has: c.pc.getByText('Nota média', { exact: true }) }).first()
        await c.zoom('pc', grade, ZOOM[c.modo])
        await c.apontar(grade.getByText('Nota média', { exact: true }))
        await c.pausa(900)
        const queixa = c.pc.getByText(/atrasou quase 40 minutos/)
        await c.zoom('pc', queixa, ZOOM[c.modo])
        await c.apontar(queixa)
        await c.pausa(1200)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
