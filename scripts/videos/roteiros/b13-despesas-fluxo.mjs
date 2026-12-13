// B13 — Despesas e fluxo de caixa (Ajuda: Financeiro). Lança uma despesa de hoje na clínica demo, marca como paga e
// mostra a saída no dia a dia do fluxo.
import { hojeSaoPaulo } from '../preparar.mjs'
import { botao, campo, mostrar } from './tela.mjs'

const ZOOM = 1.5
const DESPESA = 'Conserto do compressor'

const janela = (c) => c.pc.getByRole('heading', { name: 'Nova despesa', exact: true })
/** Linha da despesa na lista (bloco com o valor e os botões). */
const linha = (c) => c.pc.getByText(DESPESA, { exact: true }).locator('xpath=ancestor::div[contains(@class,"space-y-2")][1]')
const cartao = (c, rotulo) => c.pc.getByText(rotulo, { exact: true }).locator('xpath=..')

export default {
  id: 'b13-despesas-fluxo',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['financeiro'],
  tituloAjuda: 'Despesas e fluxo de caixa',
  descricao: 'Como lançar e pagar as despesas da clínica e ver o saldo previsto dos próximos meses, no Financeiro do Dental.',
  titulo: ['Despesas e', 'fluxo de caixa'],
  subtitulo: 'Financeiro',
  demonstrativa: false,
  alteraDados: true,
  preparar: async () => ({ hoje: hojeSaoPaulo() }),
  aparelhos: () => ({ pc: '/financeiro' }),
  pronto: (c) => botao(c, 'Despesas').waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a lançar as despesas da clínica e a ver o saldo dos próximos meses.',
      legenda: '',
      acao: async (c) => c.caminho(['Financeiro']),
    },
    {
      fala: 'No Financeiro, clique em Despesas e, depois, em Nova despesa.',
      legenda: 'Despesas, Nova despesa',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Despesas'))
        await c.caminho(['Financeiro', 'Despesas'])
        const nova = botao(c, 'Nova despesa')
        await c.semEspera(() => nova.waitFor())
        await c.clicarDestacado(nova)
        await janela(c).waitFor()
        await c.caminho(['Financeiro', 'Despesas', 'Nova despesa'])
      },
    },
    {
      fala: 'Preencha a descrição, o valor e a categoria. A categoria é usada no livro-caixa.',
      legenda: 'Descrição, valor e categoria',
      async acao(c) {
        await c.zoom('pc', campo(c, 'Valor (R$)'), ZOOM)
        await c.digitar(campo(c, 'Descrição'), DESPESA)
        await c.digitar(campo(c, 'Valor (R$)'), '320')
        await c.escolher(campo(c, 'Categoria', 'select'), { label: 'Manutenção e limpeza' })
      },
    },
    {
      fala: 'Informe o vencimento. Se a conta já foi paga, marque Já foi paga.',
      legenda: 'Informe o vencimento',
      async acao(c, d) {
        const vencimento = campo(c, 'Vencimento')
        await c.zoom('pc', vencimento, ZOOM)
        await mostrar(c, c.pc.locator('label').filter({ hasText: 'Já foi paga' }), 1000)
        await c.preencherData(vencimento, d.hoje)
      },
    },
    {
      fala: 'Para uma conta fixa, como o aluguel, marque Repete todo mês. O sistema cria as próximas sozinho.',
      legenda: 'Conta fixa: Repete todo mês',
      async acao(c) {
        await mostrar(c, c.pc.locator('label').filter({ hasText: 'Repete todo mês' }), 2800)
      },
    },
    {
      fala: 'Clique em Salvar. A despesa entra na lista do mês, como A pagar.',
      legenda: 'Clique em Salvar',
      async acao(c) {
        const salvar = botao(c, 'Salvar')
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(async () => {
          await janela(c).waitFor({ state: 'detached' })
          await linha(c).waitFor()
        })
        await c.caminho(['Financeiro', 'Despesas'])
        await c.zoom('pc', linha(c), 1.4)
        await mostrar(c, linha(c), 1300)
      },
    },
    {
      fala: 'Quando pagar, clique em Marcar como paga, confira a data e confirme.',
      legenda: 'Pagou? Marcar como paga',
      async acao(c) {
        await c.clicarDestacado(linha(c).getByRole('button', { name: 'Marcar como paga' }))
        await c.pausa(700)
        await c.clicarDestacado(linha(c).getByRole('button', { name: 'Confirmar' }))
        const paga = linha(c).getByText('Paga', { exact: true })
        await c.semEspera(() => paga.waitFor())
        await mostrar(c, linha(c), 1200)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Agora, clique em Fluxo de caixa. Aqui você vê o saldo de hoje e o saldo previsto para os próximos meses.',
      legenda: 'Aba Fluxo de caixa',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Fluxo de caixa'))
        await c.semEspera(() => cartao(c, 'Saldo hoje').waitFor())
        await c.caminho(['Financeiro', 'Fluxo de caixa'])
        await mostrar(c, cartao(c, 'Saldo hoje'), 1400)
        await mostrar(c, c.pc.getByText(/^Saldo previsto em/).locator('xpath=..'), 1600)
      },
    },
    {
      fala: 'O menor saldo previsto avisa, com antecedência, em que dia o caixa fica mais apertado.',
      legenda: 'Menor saldo previsto',
      async acao(c) {
        await mostrar(c, cartao(c, 'Menor saldo previsto'), 2600)
      },
    },
    {
      fala: 'Para a conta bater, clique em Informar saldo e digite quanto havia na conta da clínica, no fim de um dia.',
      legenda: 'Informar saldo: o valor da conta',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Informar saldo'))
        const valor = campo(c, 'Saldo no fim do dia (R$)')
        await valor.waitFor()
        await c.zoom('pc', valor, ZOOM)
        await mostrar(c, valor, 1800)
        await c.clicar(botao(c, 'Cancelar'))
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Na tabela, clique no mês para ver o dia a dia. A despesa que pagamos já aparece como saída.',
      legenda: 'Clique no mês para ver o dia a dia',
      async acao(c) {
        // Janela do fluxo: dois meses para trás; o terceiro é o mês atual.
        const mes = c.pc.locator('tbody tr').nth(2)
        await c.zoom('pc', mes, 1.3)
        await c.clicarDestacado(mes.locator('button'))
        const saida = c.pc.locator('li').filter({ hasText: DESPESA })
        await saida.waitFor()
        await c.pausa(900)
        await c.zoom('pc', saida, ZOOM)
        await mostrar(c, saida, 1800)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
