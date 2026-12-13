// B8 — Odontograma e tratamentos (Ajuda: Pacientes). Lança um tratamento particular na clínica demo e muda a
// situação para Em andamento. Não conclui, para não abrir a baixa de material (assunto do capítulo Estoque).
import { pacientePorNome } from '../preparar.mjs'
import { botao, campo, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.6
const PACIENTE = 'Thiago Cardoso Melo'
const DENTISTA = 'Dra. Ana Beatriz Costa'
const PROCEDIMENTO = 'Restauração em resina – 1 face'
const DENTE = 36

const janela = (c) => c.pc.getByRole('heading', { name: 'Novo Tratamento', exact: true })
const dente = (c) => c.pc.getByTitle(`Dente ${DENTE}`, { exact: true })
const etiqueta = (c) => c.pc.getByRole('button', { name: new RegExp(`^Situação de ${PROCEDIMENTO}`) })

export default {
  id: 'b8-odontograma-tratamentos',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['pacientes'],
  tituloAjuda: 'Odontograma e tratamentos',
  descricao: 'Como lançar um tratamento no dente, ver no odontograma e mudar a situação, na ficha do paciente do Dental.',
  titulo: ['Odontograma', 'e tratamentos'],
  subtitulo: 'Pacientes',
  demonstrativa: false,
  alteraDados: true,
  preparar: async (db, clinicId) => ({ id: await pacientePorNome(db, clinicId, PACIENTE) }),
  aparelhos: (d) => ({ pc: `/pacientes/${d.id}` }),
  async pronto(c) {
    await fichaDe(c, PACIENTE).waitFor()
    await dente(c).waitFor()
  },
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a lançar um tratamento e a acompanhar pelo odontograma.',
      legenda: '',
      acao: async (c) => c.caminho(['Pacientes', 'Ficha do paciente']),
    },
    {
      fala: 'Na ficha do paciente, clique na aba Tratamentos e, depois, no botão Tratamento.',
      legenda: 'Aba Tratamentos, botão Tratamento',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Tratamentos'))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Tratamentos'])
        await c.clicarDestacado(botao(c, 'Tratamento'))
        await janela(c).waitFor()
        await c.caminho(['Ficha do paciente', 'Tratamentos', 'Novo tratamento'])
      },
    },
    {
      fala: 'Escolha o profissional. Se o tratamento é pelo convênio, escolha o convênio. Se não, deixe Particular.',
      legenda: 'Escolha o profissional e o convênio',
      async acao(c) {
        const prof = campo(c, 'Profissional', 'select')
        await c.zoom('pc', prof, ZOOM)
        await c.escolher(prof, { label: DENTISTA })
        await mostrar(c, campo(c, 'Convênio', 'select'), 1000)
      },
    },
    {
      fala: 'Em Procedimento, digite o começo do nome e escolha na lista.',
      legenda: 'Digite e escolha o procedimento',
      async acao(c) {
        const proc = campo(c, 'Procedimento *')
        await c.zoom('pc', proc, ZOOM)
        await c.digitar(proc, 'Restauração em resina')
        const item = c.pc.getByRole('button', { name: new RegExp(`^${PROCEDIMENTO}`) })
        await item.waitFor()
        await c.pausa(400)
        await c.clicarDestacado(item)
      },
    },
    {
      fala: 'O valor vem da sua tabela particular. Se o procedimento ainda não tem preço na tabela, digite aqui.',
      legenda: 'Confira ou digite o valor',
      async acao(c) {
        const valor = campo(c, 'Valor (R$)')
        await c.zoom('pc', valor, ZOOM)
        await c.digitar(valor, '280')
        await c.pausa(800)
      },
    },
    {
      fala: 'Agora, clique no dente. Depois, escolha a face: aqui, a letra O, de oclusal.',
      legenda: 'Clique no dente e escolha a face',
      async acao(c) {
        await c.zoom('pc', dente(c), ZOOM)
        await c.clicarDestacado(dente(c))
        const face = c.pc.getByTitle('Oclusal / Incisal', { exact: true })
        await face.waitFor()
        await c.zoom('pc', face, ZOOM)
        await c.clicarDestacado(face)
        await c.pausa(500)
      },
    },
    {
      fala: 'Clique em Salvar tratamento. Ele entra na lista como Planejado.',
      legenda: 'Clique em Salvar tratamento',
      async acao(c) {
        const salvar = botao(c, 'Salvar tratamento')
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(async () => {
          await janela(c).waitFor({ state: 'detached' })
          await etiqueta(c).waitFor()
        })
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Tratamentos'])
        await c.zoom('pc', etiqueta(c), 1.5)
        await mostrar(c, etiqueta(c), 1000)
      },
    },
    {
      fala: 'Quando o tratamento começar, clique na situação e escolha Em andamento. No fim, escolha Concluído e confirme a data.',
      legenda: 'Clique na situação para mudar',
      async acao(c) {
        await c.clicarDestacado(etiqueta(c))
        const opcao = c.pc.getByRole('menuitemradio', { name: 'Em andamento' })
        await opcao.waitFor()
        await c.pausa(800)
        await c.clicarDestacado(opcao)
        await c.semEspera(() => c.pc.getByRole('button', { name: /: Em andamento\. Mudar situação$/ }).waitFor())
        await mostrar(c, etiqueta(c), 1200)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Volte para a aba Visão Geral. No odontograma, o dente já aparece colorido: azul é planejado; laranja, em andamento; e verde, concluído.',
      legenda: 'O dente aparece colorido no odontograma',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Visão Geral'))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Visão Geral'])
        await dente(c).waitFor()
        await c.pausa(600)
        await c.zoom('pc', dente(c), 1.5)
        await mostrar(c, dente(c), 1500)
      },
    },
    {
      fala: 'Clique no dente para ver o procedimento, a situação e a face.',
      legenda: 'Clique no dente para ver os detalhes',
      async acao(c) {
        await c.clicar(dente(c))
        const quadro = c.pc.getByText(`Dente ${DENTE}`, { exact: true })
        await quadro.waitFor()
        await c.zoom('pc', quadro, 1.8)
        await c.pausa(2200)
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
