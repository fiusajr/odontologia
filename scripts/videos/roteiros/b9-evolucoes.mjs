// B9 — Evoluções (Ajuda: Pacientes). Registra uma evolução digitada numa consulta já atendida da clínica demo.
// A gravação por voz só é citada: nenhuma rota de IA que gera texto é chamada.
import { consultasDaClinica, hojeSaoPaulo } from '../preparar.mjs'
import { ultimaAtendida } from '../agenda.mjs'
import { abrirNaSemana, consulta } from './tela-agenda.mjs'
import { botao, campo, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.6
const TEXTO = 'Paciente sem queixas. Feitas profilaxia e aplicação de flúor. Orientado sobre o uso do fio dental.'
// O texto digitado fala de limpeza: a consulta escolhida tem esse motivo.
const MOTIVO = 'Limpeza e profilaxia'
// Já têm evoluções no seed; a Maria também tem material pendente, que abriria a baixa do estoque.
const FORA = ['Maria Silva Santos', 'João Pedro Oliveira']

const texto = (c) => c.pc.getByPlaceholder(/^Ex: Paciente compareceu/)

export default {
  id: 'b9-evolucoes',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['pacientes'],
  tituloAjuda: 'Registrar a evolução do atendimento',
  descricao: 'Como registrar a evolução do atendimento pela agenda do Dental e consultar as evoluções na ficha do paciente.',
  titulo: ['Como registrar', 'a evolução'],
  subtitulo: 'Pacientes',
  demonstrativa: false,
  alteraDados: true,
  async preparar(db, clinicId) {
    const hoje = hojeSaoPaulo()
    const consultas = await consultasDaClinica(db, clinicId, '2000-01-01', hoje)
    return ultimaAtendida(hoje, consultas.filter((c) => c.procedimento === MOTIVO), FORA)
  },
  aparelhos: () => ({ pc: '/agenda' }),
  pronto: (c, d) => abrirNaSemana(c, d.dia),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a registrar a evolução: o que foi feito em cada atendimento.',
      legenda: '',
      acao: async (c) => c.caminho(['Agenda']),
    },
    {
      fala: 'Na agenda, clique na consulta do paciente. Depois, clique em Adicionar evolução.',
      legenda: 'Clique na consulta e em Adicionar evolução',
      async acao(c, d) {
        const ev = consulta(c, d.dia, d.paciente)
        await c.zoom('pc', ev, 1.4)
        await c.clicarDestacado(ev)
        const adicionar = botao(c, 'Adicionar evolução')
        await adicionar.waitFor()
        await c.zoom('pc', adicionar, 1.5)
        await c.clicarDestacado(adicionar)
        await c.semEspera(() => texto(c).waitFor())
        await c.caminho(['Agenda', 'Evolução clínica'])
      },
    },
    {
      fala: 'O dentista e a data já vêm preenchidos. É só conferir.',
      legenda: 'Confira o dentista e a data',
      async acao(c) {
        const data = campo(c, 'Data')
        await c.zoom('pc', data, 1.5)
        await mostrar(c, data, 1500)
      },
    },
    {
      fala: 'Escreva o que foi feito, com as suas palavras: o estado do paciente, o procedimento e as orientações.',
      legenda: 'Escreva o que foi feito',
      async acao(c) {
        await c.zoom('pc', texto(c), ZOOM)
        await c.digitar(texto(c), TEXTO, { atraso: 45 })
        await c.pausa(500)
      },
    },
    {
      fala: 'Se preferir falar, use o botão acima do texto: o sistema escreve por você. E, se tiver fotos ou radiografias, clique em Adicionar imagem.',
      legenda: 'Você também pode falar ou anexar imagens',
      async acao(c) {
        await mostrar(c, c.pc.getByRole('button', { name: /^(Gravar|Ditar)/ }).first(), 2200)
        await mostrar(c, botao(c, 'Adicionar imagem'), 1800)
      },
    },
    {
      fala: 'Para terminar, clique em Salvar.',
      legenda: 'Clique em Salvar',
      async acao(c) {
        const salvar = botao(c, 'Salvar')
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(() => c.pc.getByText('Evolução registrada!').waitFor())
        await c.zoom('pc', null)
        await texto(c).waitFor({ state: 'detached' })
        await c.caminho(['Agenda'])
      },
    },
    {
      fala: 'Para ler depois, abra a ficha do paciente: clique na consulta e em Prontuário.',
      legenda: 'Clique na consulta e em Prontuário',
      async acao(c, d) {
        await c.clicarDestacado(consulta(c, d.dia, d.paciente))
        const ficha = c.pc.getByRole('link', { name: 'Prontuário', exact: true })
        await ficha.waitFor()
        await c.clicarDestacado(ficha)
        await c.semEspera(() => fichaDe(c, d.paciente).waitFor())
        await c.caminho(['Pacientes', 'Ficha do paciente'])
      },
    },
    {
      fala: 'Na aba Evoluções ficam todos os registros, do mais novo para o mais antigo, com a data e o nome do dentista.',
      legenda: 'Aba Evoluções: todos os registros',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Evoluções'))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Evoluções'])
        const registro = c.pc.getByText(TEXTO)
        await registro.waitFor()
        await c.zoom('pc', registro, 1.4)
        await mostrar(c, registro, 2500)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Aqui também dá para registrar sem passar pela agenda: use o botão Nova evolução.',
      legenda: 'Ou use Nova evolução, na ficha',
      acao: (c) => mostrar(c, botao(c, 'Nova evolução'), 1800),
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
