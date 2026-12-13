// B1 — Primeiros passos (Ajuda: Checklist de implantação). O preparo faz o cartão voltar à Agenda da clínica demo, no
// meio da implantação: faltam os valores da tabela particular e o WhatsApp. Não clica em Dispensar.
import { prepararPrimeirosPassos } from '../preparar.mjs'
import { mostrar } from './tela.mjs'

const ZOOM = 1.4
const PROCEDIMENTO = 'Profilaxia (limpeza)'

const cartao = (c) => c.pc.getByRole('region', { name: 'Primeiros passos' })
const item = (c, texto) => cartao(c).locator('li').filter({ hasText: texto })
const menu = (c, rota) => c.pc.locator(`a[href="${rota}"]:visible`).first()
const valor = (c) => c.pc.getByLabel(`Valor de ${PROCEDIMENTO}`, { exact: true })

export default {
  id: 'b1-primeiros-passos',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['checklist'],
  tituloAjuda: 'Primeiros passos',
  descricao: 'Como deixar uma clínica nova pronta no Dental: o cartão Primeiros passos, as Configurações e a ordem recomendada.',
  titulo: ['Primeiros', 'passos'],
  subtitulo: 'Começando',
  demonstrativa: false,
  alteraDados: true,
  preparar: async (db, clinicId) => { await prepararPrimeirosPassos(db, clinicId); return {} },
  aparelhos: () => ({ pc: '/agenda' }),
  async pronto(c) {
    await c.pc.locator('.fc-event').first().waitFor()
    await cartao(c).waitFor()
  },
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a deixar a clínica pronta para usar o sistema, passo a passo.',
      legenda: '',
      acao: async (c) => c.caminho(['Agenda']),
    },
    {
      fala: 'Em uma clínica nova, o dono vê, no alto da Agenda, o cartão Primeiros passos.',
      legenda: 'Agenda: cartão Primeiros passos',
      async acao(c) {
        await mostrar(c, cartao(c), 2800)
      },
    },
    {
      fala: 'A barra mostra quanto já foi feito. O que está pronto aparece riscado, e o sistema marca sozinho.',
      legenda: 'O que está pronto aparece riscado',
      async acao(c) {
        await c.zoom('pc', c.pc.getByRole('heading', { level: 1 }), 1.25) // logo abaixo do cartão: enquadra sem sobra em cima
        await mostrar(c, cartao(c).getByText(/^\d de \d$/), 1400)
        await mostrar(c, item(c, 'Complete os dados da clínica'), 1800)
      },
    },
    {
      fala: 'Os itens marcados como opcional não contam. A clínica decide se quer usar aquele recurso.',
      legenda: 'Os itens opcionais não contam',
      async acao(c) {
        await mostrar(c, item(c, 'Convide sua equipe'), 2400)
      },
    },
    {
      fala: 'Para fazer um passo, clique nele. O sistema abre a tela certa. Aqui, a tabela particular.',
      legenda: 'Clique no passo para abrir a tela',
      async acao(c) {
        await c.clicarDestacado(cartao(c).getByRole('link', { name: 'Defina os valores da sua tabela particular' }))
        await c.semEspera(() => valor(c).waitFor())
        await c.caminho(['Configurações', 'Tabela particular'])
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Os procedimentos já vêm prontos. Digite o valor de cada um, e ele é salvo quando você sai do campo.',
      legenda: 'Digite o valor de cada procedimento',
      async acao(c) {
        await c.zoom('pc', valor(c), ZOOM)
        await c.digitar(valor(c), '180')
        const salvou = c.page.waitForResponse((r) => r.url().includes('private_procedures') && r.request().method() !== 'GET')
        await valor(c).press('Tab')
        await salvou
        await c.pausa(900)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'De volta à Agenda, o passo já aparece como feito. Quando os obrigatórios terminam, o cartão some.',
      legenda: 'O passo feito aparece riscado',
      async acao(c) {
        await c.clicarDestacado(c.pc.locator('nav a[href="/agenda"]:visible').first())
        const feito = item(c, 'Defina os valores da sua tabela particular')
        await c.semEspera(() => feito.waitFor())
        await c.caminho(['Agenda'])
        await mostrar(c, feito, 2000)
      },
    },
    {
      fala: 'Se quiser tirar o cartão da tela antes disso, use Dispensar. Mas atenção: ele não volta.',
      legenda: 'Dispensar: o cartão não volta',
      async acao(c) {
        await mostrar(c, cartao(c).getByRole('button', { name: 'Dispensar' }), 2400)
      },
    },
    {
      fala: 'Todas as telas de ajuste ficam em Configurações, no menu. Você pode voltar a elas quando quiser.',
      legenda: 'Menu Configurações: todos os ajustes',
      async acao(c) {
        await c.clicarDestacado(menu(c, '/configuracoes'))
        const primeira = menu(c, '/configuracoes/clinica')
        await c.semEspera(() => primeira.waitFor())
        await c.caminho(['Configurações'])
        await mostrar(c, primeira, 1000)
        await mostrar(c, menu(c, '/configuracoes/profissionais'), 1000)
      },
    },
    {
      fala: 'E a ordem recomendada está na Ajuda, no capítulo Checklist de implantação. Cada item leva à explicação da tela.',
      legenda: 'Ajuda: Checklist de implantação',
      async acao(c) {
        await c.clicarDestacado(menu(c, '/ajuda'))
        const capitulo = c.pc.getByRole('navigation', { name: 'Índice do manual' }).getByRole('link', { name: 'Checklist de implantação' })
        await c.semEspera(() => capitulo.waitFor())
        await c.caminho(['Ajuda'])
        await c.clicarDestacado(capitulo)
        await c.caminho(['Ajuda', 'Checklist de implantação'])
        await c.pausa(900)
        await mostrar(c, c.pc.locator('#checklist ol').first(), 2400)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
