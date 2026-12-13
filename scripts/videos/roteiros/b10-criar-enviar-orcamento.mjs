// B10 — Criar e enviar um orçamento (Ajuda: Orçamentos). O orçamento e o link são gravados na clínica demo; o
// envio pelo WhatsApp é simulado no navegador (nada é enviado), por isso o selo "cena demonstrativa".
import { exigirSemWhatsApp, pacientePorNome } from '../preparar.mjs'
import { simularWhatsApp } from '../simulacoes.mjs'
import { botao, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.6
const PACIENTE = 'Gustavo Henrique Prado'
const ITENS = [
  { busca: 'Tratamento de canal', nome: 'Tratamento de canal – molar', dente: '46', valor: '950' },
  { busca: 'Profilaxia', nome: 'Profilaxia (limpeza)', valor: '180' },
]

const janela = (c) => c.pc.getByRole('heading', { name: 'Novo orçamento', exact: true })
const bloco = (c, n) => c.pc.getByText(`Procedimento ${n}`, { exact: true }).locator('xpath=../..')
const campoItem = (c, n, rotulo) => bloco(c, n).locator('label').filter({ hasText: rotulo }).locator('xpath=..').locator('input')

async function escolherProcedimento(c, n, item) {
  await c.digitar(bloco(c, n).getByPlaceholder('Nome do procedimento'), item.busca)
  const opcao = bloco(c, n).getByRole('button', { name: item.nome })
  await c.semEspera(() => opcao.waitFor())
  await c.pausa(300)
  await c.clicarDestacado(opcao)
}

export default {
  id: 'b10-criar-enviar-orcamento',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['orcamentos'],
  tituloAjuda: 'Criar e enviar um orçamento',
  descricao: 'Como criar um orçamento no Dental, enviar ao paciente pelo WhatsApp e acompanhar a resposta no funil.',
  titulo: ['Criar e enviar', 'um orçamento'],
  subtitulo: 'Orçamentos',
  demonstrativa: true,
  alteraDados: true,
  async preparar(db, clinicId) {
    await exigirSemWhatsApp(db, clinicId)
    const id = await pacientePorNome(db, clinicId, PACIENTE)
    const { data, error } = await db.from('budgets').select('id').eq('clinic_id', clinicId).eq('patient_id', id)
    if (error) throw new Error(`conferir orçamentos: ${error.message}`)
    if (data.length) throw new Error(`${PACIENTE} já tem orçamento — rode npm run demo`)
    return { id }
  },
  async simular(ctx) {
    await simularWhatsApp(ctx)
    // Copiar link: não mexe na área de transferência deste computador.
    await ctx.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => {} }, configurable: true })
    })
  },
  aparelhos: (d) => ({ pc: `/pacientes/${d.id}` }),
  pronto: (c) => fichaDe(c, PACIENTE).waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a criar um orçamento, enviar ao paciente e acompanhar a resposta.',
      legenda: '',
      acao: async (c) => c.caminho(['Pacientes', 'Ficha do paciente']),
    },
    {
      fala: 'Na ficha do paciente, clique na aba Orçamentos e em Novo orçamento.',
      legenda: 'Aba Orçamentos, Novo orçamento',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Orçamentos'))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Orçamentos'])
        await c.clicarDestacado(botao(c, 'Novo orçamento'))
        await janela(c).waitFor()
        await c.caminho(['Ficha do paciente', 'Orçamentos', 'Novo orçamento'])
      },
    },
    {
      fala: 'Digite o começo do nome do procedimento e escolha na lista. Ela vem da sua tabela particular.',
      legenda: 'Digite e escolha o procedimento',
      async acao(c) {
        await c.zoom('pc', bloco(c, 1), ZOOM)
        await escolherProcedimento(c, 1, ITENS[0])
      },
    },
    {
      fala: 'Informe o dente e confira o valor. Se o procedimento está sem preço na tabela, digite aqui.',
      legenda: 'Informe o dente e o valor',
      async acao(c) {
        await c.digitar(campoItem(c, 1, 'Dente'), ITENS[0].dente)
        await c.digitar(campoItem(c, 1, 'Valor un.'), ITENS[0].valor)
        await c.pausa(400)
      },
    },
    {
      fala: 'Para incluir outro item, clique em Adicionar procedimento. O total é somado embaixo.',
      legenda: 'Mais itens: Adicionar procedimento',
      async acao(c) {
        const adicionar = botao(c, 'Adicionar procedimento')
        await c.zoom('pc', adicionar, ZOOM)
        await c.clicarDestacado(adicionar)
        await c.zoom('pc', bloco(c, 2), ZOOM)
        await escolherProcedimento(c, 2, ITENS[1])
        await c.digitar(campoItem(c, 2, 'Valor un.'), ITENS[1].valor)
        const total = c.pc.getByText('Total', { exact: true }).locator('xpath=..')
        await c.zoom('pc', total, ZOOM)
        await mostrar(c, total, 1000)
      },
    },
    {
      fala: 'Clique em Criar orçamento. Ele fica como rascunho: o paciente ainda não recebeu nada.',
      legenda: 'Clique em Criar orçamento',
      async acao(c) {
        const criar = botao(c, 'Criar orçamento')
        await c.clicarDestacado(criar)
        await c.semEspera(async () => {
          await janela(c).waitFor({ state: 'detached' })
          await c.pc.getByText('Rascunho', { exact: true }).waitFor()
        })
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Orçamentos'])
        await c.zoom('pc', null)
        await mostrar(c, c.pc.getByText('Rascunho', { exact: true }), 1200)
      },
    },
    {
      fala: 'Clique no orçamento para abrir. Aqui você pode trocar o dentista e mudar a validade. Sem data, vale o prazo padrão da clínica.',
      legenda: 'Confira o dentista e a validade',
      async acao(c) {
        await c.clicar(c.pc.getByRole('button', { name: /2 procedimento\(s\)/ }))
        const validade = c.pc.getByLabel('Validade')
        await validade.waitFor()
        await c.zoom('pc', validade, 1.4)
        await mostrar(c, c.pc.locator('label').filter({ hasText: 'Dentista' }), 1200)
        await mostrar(c, c.pc.locator('label').filter({ hasText: 'Validade' }), 1500)
      },
    },
    {
      fala: 'Agora, clique em Enviar. O paciente recebe, no WhatsApp, um link para ver e aprovar pelo celular.',
      legenda: 'Clique em Enviar',
      async acao(c) {
        const enviar = botao(c, 'Enviar')
        await c.zoom('pc', enviar, ZOOM)
        await c.clicarDestacado(enviar)
        const aviso = c.pc.getByText('Orçamento enviado.', { exact: true })
        await c.semEspera(() => aviso.waitFor())
        await c.zoom('pc', aviso, 1.5)
        await mostrar(c, aviso, 1800)
      },
    },
    {
      fala: 'Prefere mandar de outro jeito? Clique em Copiar link e cole onde quiser, como no e-mail.',
      legenda: 'Copiar link, para mandar de outro jeito',
      async acao(c) {
        // O da faixa verde: a ficha tem outro "Copiar link", o do portal.
        const faixa = c.pc.getByText('Orçamento enviado.', { exact: true }).locator('xpath=..')
        await c.clicarDestacado(faixa.getByRole('button', { name: 'Copiar link', exact: true }))
        await c.pc.getByText('Link copiado', { exact: true }).waitFor()
        await c.pausa(1200)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Para acompanhar todos os orçamentos, abra Orçamentos, no menu. Em Enviados, estão os que aguardam resposta.',
      legenda: 'Menu Orçamentos, aba Enviados',
      async acao(c) {
        await c.clicarDestacado(c.pc.locator('a[href="/orcamentos"]:visible').first())
        const enviados = c.pc.getByRole('button', { name: /^Enviados/ })
        await c.semEspera(() => enviados.waitFor())
        await c.caminho(['Orçamentos'])
        await c.clicarDestacado(enviados)
        await c.caminho(['Orçamentos', 'Enviados'])
        const linha = c.pc.getByText(PACIENTE, { exact: true })
        await linha.waitFor()
        await c.zoom('pc', linha, 1.4)
        await mostrar(c, linha, 1200)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Em Para ligar, ficam os que estão há dias sem resposta. Quando o paciente aprova, o orçamento passa para Aprovados.',
      legenda: 'Para ligar: quem ainda não respondeu',
      async acao(c) {
        await mostrar(c, c.pc.getByRole('button', { name: /^Para ligar/ }), 2500)
        await mostrar(c, c.pc.getByRole('button', { name: /^Aprovados/ }), 1800)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
