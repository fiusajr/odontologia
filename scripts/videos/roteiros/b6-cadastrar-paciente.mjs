// B6 — Cadastrar um paciente (Ajuda: Pacientes). Paciente inventado, cadastrado na clínica demo.
import { cpfValido } from '../../demo/dados.mjs'
import { botao, campo, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.6
const PACIENTE = 'Helena Duarte Moraes'
const TELEFONE = '11987650001'

const janela = (c, titulo) => c.pc.getByRole('heading', { name: titulo, exact: true })
const busca = (c) => c.pc.getByPlaceholder('Buscar por nome, telefone ou CPF...')
const linha = (c) => c.pc.getByRole('link', { name: new RegExp(PACIENTE) })

export default {
  id: 'b6-cadastrar-paciente',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['pacientes'],
  tituloAjuda: 'Cadastrar um paciente',
  descricao: 'Como cadastrar um paciente no Dental, encontrá-lo na busca e completar os dados depois.',
  titulo: ['Como cadastrar', 'um paciente'],
  subtitulo: 'Pacientes',
  demonstrativa: false,
  alteraDados: true,
  aparelhos: () => ({ pc: '/pacientes' }),
  pronto: (c) => c.pc.getByText('Maria Silva Santos').waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a cadastrar um paciente.',
      legenda: '',
      acao: async (c) => c.caminho(['Pacientes']),
    },
    {
      fala: 'No menu, abra Pacientes e clique em Cadastrar paciente.',
      legenda: 'Clique em Cadastrar paciente',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Cadastrar paciente'))
        await janela(c, 'Cadastrar paciente').waitFor()
        await c.caminho(['Pacientes', 'Cadastrar paciente'])
        await c.pausa(500)
      },
    },
    {
      fala: 'Só o nome completo é obrigatório. Os outros dados podem ficar para depois.',
      legenda: 'Só o nome é obrigatório',
      async acao(c) {
        const nome = campo(c, 'Nome completo *')
        await c.zoom('pc', nome, ZOOM)
        await c.digitar(nome, PACIENTE)
      },
    },
    {
      fala: 'Se tiver em mãos, informe o CPF e a data de nascimento.',
      legenda: 'CPF e data de nascimento',
      async acao(c) {
        const cpf = campo(c, 'CPF')
        await c.zoom('pc', cpf, ZOOM)
        await c.digitar(cpf, cpfValido('987001234').replace(/\D/g, ''))
        await c.preencherData(campo(c, 'Data de nascimento'), '1992-04-17')
      },
    },
    {
      fala: 'Se o paciente tem convênio, escolha aqui e preencha a carteirinha. Se não tem, deixe Particular.',
      legenda: 'Com convênio? Escolha aqui',
      async acao(c) {
        await c.zoom('pc', campo(c, 'Convênio', 'select'), ZOOM)
        await mostrar(c, campo(c, 'Convênio', 'select'))
        await mostrar(c, campo(c, 'Carteirinha'), 1000)
      },
    },
    {
      fala: 'Informe o telefone e o WhatsApp. É pelo WhatsApp que o paciente recebe os lembretes de consulta.',
      legenda: 'Telefone e WhatsApp',
      async acao(c) {
        const tel = campo(c, 'Telefone')
        await c.zoom('pc', tel, ZOOM)
        await c.digitar(tel, TELEFONE)
        await c.digitar(campo(c, 'WhatsApp'), TELEFONE)
      },
    },
    {
      fala: 'Clique em Cadastrar.',
      legenda: 'Clique em Cadastrar',
      async acao(c) {
        const salvar = botao(c, 'Cadastrar')
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(() => janela(c, 'Cadastrar paciente').waitFor({ state: 'detached' }))
        await c.caminho(['Pacientes'])
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Para encontrar o paciente, digite o nome, o telefone ou o CPF. Depois, clique nele para abrir a ficha.',
      legenda: 'Busque por nome, telefone ou CPF',
      async acao(c) {
        await c.digitar(busca(c), 'helena')
        await linha(c).waitFor()
        await c.pausa(500)
        await c.clicarDestacado(linha(c))
        await c.semEspera(() => fichaDe(c, PACIENTE).waitFor())
        await c.caminho(['Pacientes', 'Ficha do paciente'])
        await c.pausa(800)
      },
    },
    {
      fala: 'Faltou algum dado? Na ficha, clique em Editar.',
      legenda: 'Para completar, clique em Editar',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Editar'))
        await janela(c, 'Editar paciente').waitFor()
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Editar paciente'])
      },
    },
    {
      fala: 'Aqui você completa o e-mail, o endereço e, se outra pessoa paga a conta, o responsável pelo pagamento.',
      legenda: 'E-mail, endereço e responsável pelo pagamento',
      async acao(c) {
        const email = campo(c, 'E-mail')
        await c.zoom('pc', email, ZOOM)
        await c.digitar(email, 'helena.demo@exemplo.com')
        const pagador = campo(c, 'Nome do responsável')
        await c.zoom('pc', pagador, ZOOM)
        await mostrar(c, pagador, 1800)
      },
    },
    {
      fala: 'Para terminar, clique em Salvar alterações. Os dados já aparecem na ficha.',
      legenda: 'Clique em Salvar alterações',
      async acao(c) {
        const salvar = botao(c, 'Salvar alterações')
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(() => c.pc.getByText('Dados salvos!').waitFor())
        await janela(c, 'Editar paciente').waitFor({ state: 'detached' })
        await c.caminho(['Pacientes', 'Ficha do paciente'])
        await c.zoom('pc', null)
        await mostrar(c, c.pc.getByText('helena.demo@exemplo.com'), 1800)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
