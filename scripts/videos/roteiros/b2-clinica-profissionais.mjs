// B2 — Dados da clínica e profissionais (Ajuda: Dados da clínica; Profissionais). O preparo esvazia o telefone e o
// endereço da clínica demo; o vídeo preenche de novo e cadastra um dentista. O npm run demo desfaz tudo.
import { prepararClinicaIncompleta } from '../preparar.mjs'
import { botao, campo, mostrar } from './tela.mjs'

const ZOOM = 1.5
const DENTISTA = { nome: 'Dr. Rafael Nogueira', cro: 'CRO-SP 45678', especialidade: 'Periodontia', comissao: '40' }

const menu = (c, rota) => c.pc.locator(`a[href="${rota}"]:visible`).first()
const titulo = (c, nome) => c.pc.getByRole('heading', { name: nome, exact: true })

export default {
  id: 'b2-clinica-profissionais',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['clinica', 'profissionais'],
  tituloAjuda: 'Dados da clínica e profissionais',
  descricao: 'Como preencher os dados da clínica e cadastrar os dentistas, com cor na agenda e comissão, nas Configurações do Dental.',
  titulo: ['Dados da clínica', 'e profissionais'],
  subtitulo: 'Configurações',
  demonstrativa: false,
  alteraDados: true,
  preparar: prepararClinicaIncompleta,
  aparelhos: () => ({ pc: '/agenda' }),
  pronto: (c) => c.pc.locator('.fc-event').first().waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a preencher os dados da clínica e a cadastrar os dentistas.',
      legenda: '',
      acao: async (c) => c.caminho(['Agenda']),
    },
    {
      fala: 'No menu, clique em Configurações e, depois, em Configurações da clínica.',
      legenda: 'Configurações da clínica',
      async acao(c) {
        await c.clicarDestacado(menu(c, '/configuracoes'))
        const cartao = menu(c, '/configuracoes/clinica')
        await c.semEspera(() => cartao.waitFor())
        await c.caminho(['Configurações'])
        await c.clicarDestacado(cartao)
        await c.semEspera(() => campo(c, 'Telefone').waitFor())
        await c.caminho(['Configurações', 'Configurações da clínica'])
      },
    },
    {
      fala: 'Confira o nome, porque ele aparece para o paciente nos orçamentos. Depois, preencha o telefone e o endereço.',
      legenda: 'Nome, telefone e endereço',
      async acao(c, d) {
        await c.zoom('pc', campo(c, 'Telefone'), ZOOM)
        await mostrar(c, campo(c, 'Nome da clínica *'), 1200)
        await c.digitar(campo(c, 'Telefone'), d.telefone.replace(/\D/g, ''))
        await c.digitar(campo(c, 'Endereço', 'textarea'), d.endereco, { atraso: 45 })
      },
    },
    {
      fala: 'A validade diz por quantos dias um orçamento vale, depois de enviado. Se não mudar nada, são trinta dias.',
      legenda: 'Validade padrão dos orçamentos',
      async acao(c) {
        const validade = campo(c, 'Validade padrão dos orçamentos (dias)')
        await c.zoom('pc', validade, ZOOM)
        await mostrar(c, validade, 2600)
      },
    },
    {
      fala: 'Para terminar, clique em Salvar alterações.',
      legenda: 'Clique em Salvar alterações',
      async acao(c) {
        const salvar = botao(c, 'Salvar alterações')
        await c.zoom('pc', salvar, 1.4)
        await c.clicarDestacado(salvar)
        await c.pc.getByText('Salvo com sucesso').waitFor()
        await c.pausa(1300)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Agora, os dentistas. Volte a Configurações, abra Gestão de profissionais e clique em Novo profissional.',
      legenda: 'Gestão de profissionais, Novo profissional',
      async acao(c) {
        await c.clicarDestacado(menu(c, '/configuracoes'))
        const cartao = menu(c, '/configuracoes/profissionais')
        await c.semEspera(() => cartao.waitFor())
        await c.caminho(['Configurações'])
        await c.clicarDestacado(cartao)
        const novo = botao(c, 'Novo profissional')
        await c.semEspera(() => novo.waitFor())
        await c.caminho(['Configurações', 'Gestão de profissionais'])
        await c.clicarDestacado(novo)
        await titulo(c, 'Novo profissional').waitFor()
      },
    },
    {
      fala: 'Preencha o nome, o CRO e a especialidade.',
      legenda: 'Nome, CRO e especialidade',
      async acao(c) {
        await c.zoom('pc', campo(c, 'CRO'), ZOOM)
        await c.digitar(campo(c, 'Nome *'), DENTISTA.nome)
        await c.digitar(campo(c, 'CRO'), DENTISTA.cro)
        await c.digitar(campo(c, 'Especialidade'), DENTISTA.especialidade)
      },
    },
    {
      fala: 'Se o dentista recebe comissão, informe a porcentagem. Ela é calculada sobre o que o paciente pagou.',
      legenda: 'Comissão: sobre o que o paciente pagou',
      async acao(c) {
        await c.digitar(campo(c, '% comissão particular'), DENTISTA.comissao)
        const desde = c.pc.getByLabel('Comissão a partir de')
        await mostrar(c, desde, 1500)
      },
    },
    {
      fala: 'Escolha a cor dele na agenda e clique em Criar.',
      legenda: 'Escolha a cor e clique em Criar',
      async acao(c) {
        const cores = campo(c, 'Cor na agenda', 'div')
        await c.zoom('pc', cores, ZOOM)
        await c.clicarDestacado(cores.locator('button').nth(2))
        await c.pausa(500)
        const criar = botao(c, 'Criar')
        await c.zoom('pc', criar, ZOOM)
        await c.clicarDestacado(criar)
        await c.semEspera(() => titulo(c, 'Novo profissional').waitFor({ state: 'detached' }))
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'O dentista já está na lista. Para mudar alguma coisa, clique no lápis.',
      legenda: 'Para mudar, clique no lápis',
      async acao(c) {
        const linha = c.pc.getByText(DENTISTA.nome, { exact: true }).locator('xpath=../..')
        await linha.waitFor()
        await mostrar(c, linha, 1300)
        await mostrar(c, linha.locator('button').first(), 1300)
      },
    },
    {
      fala: 'Na Agenda, o nome dele aparece no alto. Clique para ver só as consultas desse dentista.',
      legenda: 'Na Agenda: filtre por dentista',
      async acao(c) {
        await c.clicarDestacado(c.pc.locator('nav a[href="/agenda"]:visible').first())
        const nome = c.pc.locator(`button[title="${DENTISTA.nome}"]:visible`).first()
        await c.semEspera(() => nome.waitFor())
        await c.caminho(['Agenda'])
        await c.clicarDestacado(nome)
        await c.pausa(1500)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
