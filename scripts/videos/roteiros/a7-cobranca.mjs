// A7 — Cobrança automática e Receita Saúde. Sem envio externo: o preparo marca parcelas do seed como
// carnê/cobrança avulsa e grava lembretes já enviados (ver prepararCobranca). "Baixar pacote do
// contador" só é apontado.
import { prepararCobranca } from '../preparar.mjs'

const ZOOM = { deitado: 1.45, 'em-pe': 1.4 }
// Em pé a escala é do pc inteiro (1280 px): acima de ~0.9 o quadro passa da largura do vídeo.
const ZOOM_QUADRO = { deitado: 1.25, 'em-pe': 0.9 }

const aba = (c, nome) => c.pc.getByRole('button', { name: nome, exact: true })
const grupo = (c, titulo) => c.pc.getByRole('heading', { name: new RegExp(`^${titulo} ·`) })

export default {
  id: 'a7-cobranca',
  titulo: ['Cobrança no automático', 'e o Carnê-Leão em dia'],
  subtitulo: 'boleto, Pix e lembrete pelo WhatsApp; livro-caixa pronto',
  demonstrativa: false,
  alteraDados: false,
  async preparar(db, clinicId) {
    await prepararCobranca(db, clinicId)
    return {}
  },
  aparelhos: () => ({ pc: '/financeiro' }),
  async pronto(c) {
    await aba(c, 'A receber').waitFor()
  },
  cenas: [
    {
      fala: 'Chega de correr atrás de pagamento. O Dental cobra por você.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'Em A receber, você vê o que está em atraso e o que vence na semana.',
      legenda: 'Em atraso e a vencer, num lugar só',
      async acao(c) {
        await c.clicar(aba(c, 'A receber'))
        await grupo(c, 'Em atraso').waitFor()
        await c.zoom('pc', grupo(c, 'Em atraso'), ZOOM[c.modo])
        await c.pausa(600)
      },
    },
    {
      fala: 'A cobrança sai por boleto ou Pix, e o lembrete vai sozinho pelo WhatsApp.',
      legenda: 'Boleto, Pix e lembrete automático',
      async acao(c) {
        const lembrete = c.pc.getByText(/^Último lembrete:/).first()
        await c.zoom('pc', lembrete, ZOOM[c.modo])
        await c.apontar(lembrete)
        await c.pausa(500)
        await c.zoom('pc', null)
        const tipo = c.pc.getByRole('combobox', { name: 'Tipo' })
        await c.apontar(tipo)
        await tipo.selectOption('boleto')
        await c.pausa(1200)
        await tipo.selectOption('link')
        await c.pausa(1200)
        await tipo.selectOption('todos')
      },
    },
    {
      fala: 'No livro-caixa, receitas e despesas do mês já ficam prontas para o Carnê-Leão.',
      legenda: 'Livro-caixa pronto para o Carnê-Leão',
      async acao(c) {
        await c.semEspera(async () => {
          await c.clicar(aba(c, 'Livro-caixa'))
          await c.pc.getByText('Resultado do mês').waitFor()
        }, { manter: 1 })
        // Centra no quadro dos totais inteiro (rótulos à esquerda, valores à direita).
        const totais = c.pc.locator('div.rounded-xl').filter({ has: c.pc.getByText('Resultado do mês') }).last()
        await c.zoom('pc', totais, ZOOM_QUADRO[c.modo])
        await c.pausa(800)
      },
    },
    {
      fala: 'E os recibos do Receita Saúde aparecem um a um, com um pacote pronto para o contador.',
      legenda: 'Recibos do Receita Saúde',
      async acao(c) {
        // O aviso de recibos pendentes leva até a lista (com "Só pendentes" marcado).
        const aviso = c.pc.getByRole('button', { name: /recibo\(s\) do Receita Saúde/ })
        await c.zoom('pc', aviso, ZOOM[c.modo])
        await c.clicar(aviso)
        await c.pausa(900)
        const lista = c.pc.getByRole('heading', { name: 'Recibos do Receita Saúde' })
        await c.zoom('pc', lista, ZOOM_QUADRO[c.modo])
        await c.pausa(1400)
        const pacote = c.pc.getByRole('button', { name: /Baixar pacote do contador/ })
        await c.zoom('pc', pacote, ZOOM[c.modo])
        await c.apontar(pacote)
        await c.pausa(800)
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
