// B4 — Confirmar, remarcar e mudar a situação (Ajuda: Agenda). Altera duas consultas da clínica demo. Não exclui nada.
import { consultasDaClinica, hojeSaoPaulo } from '../preparar.mjs'
import { escolherRemarcacao } from '../agenda.mjs'
import { abrirNaSemana, consulta } from './tela-agenda.mjs'

const ZOOM = 1.6

const popup = (c) => c.pc.locator('div.fixed').filter({ has: c.pc.getByRole('button', { name: 'Editar', exact: true }) }).last()
const situacao = (c) => c.pc.getByLabel('Mudar situação')
const editar = (c) => c.pc.getByRole('button', { name: 'Editar', exact: true })
const janela = (c) => c.pc.getByRole('heading', { name: 'Editar consulta' })
const campo = (c, rotulo, tipo) => c.pc.locator('form').getByText(rotulo, { exact: true }).locator('xpath=..').locator(tipo).first()

export default {
  id: 'b4-confirmar-remarcar',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['agenda'],
  tituloAjuda: 'Confirmar, remarcar e mudar a situação',
  descricao: 'Como confirmar uma consulta, mudar a data e o horário e registrar que o paciente desmarcou, na agenda do Dental.',
  titulo: ['Confirmar e remarcar', 'uma consulta'],
  subtitulo: 'Agenda',
  demonstrativa: false,
  alteraDados: true,
  async preparar(db, clinicId) {
    const hoje = hojeSaoPaulo()
    return escolherRemarcacao(hoje, await consultasDaClinica(db, clinicId, hoje))
  },
  aparelhos: () => ({ pc: '/agenda' }),
  pronto: (c, d) => abrirNaSemana(c, d.remarcar.dia),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a confirmar, remarcar e cancelar uma consulta.',
      legenda: '',
      acao: async (c) => c.caminho(['Agenda']),
    },
    {
      fala: 'Na agenda, clique na consulta. Abre um quadro com os detalhes: o horário, o motivo, o profissional e o telefone.',
      legenda: 'Clique na consulta para ver os detalhes',
      async acao(c, d) {
        const ev = consulta(c, d.remarcar.dia, d.remarcar.paciente)
        await c.zoom('pc', ev, 1.4)
        await c.clicarDestacado(ev)
        await editar(c).waitFor()
        await c.caminho(['Agenda', 'Detalhes da consulta'])
        await c.zoom('pc', popup(c), 1.5)
        await c.pausa(1500)
      },
    },
    {
      fala: 'O paciente confirmou por telefone? Clique em Confirmar consulta. A situação, no alto do quadro, muda para Confirmado.',
      legenda: 'Confirmou por telefone? Confirmar consulta',
      async acao(c) {
        await c.clicarDestacado(c.pc.getByRole('button', { name: 'Confirmar consulta' }))
        await c.pc.getByRole('button', { name: 'Chegou', exact: true }).waitFor()
        const selo = situacao(c).locator('xpath=..')
        const apagar = await c.destacar(selo)
        await c.apontar(selo)
        await c.pausa(1800)
        await apagar()
      },
    },
    {
      fala: 'Para remarcar, clique em Editar.',
      legenda: 'Para remarcar, clique em Editar',
      async acao(c) {
        await c.clicarDestacado(editar(c))
        await janela(c).waitFor()
        await c.caminho(['Agenda', 'Editar consulta'])
        await c.pausa(500)
      },
    },
    {
      fala: 'Escolha a nova data. Depois, clique no início e escolha a hora e os minutos no relógio.',
      legenda: 'Escolha a nova data e o novo início',
      async acao(c, d) {
        const data = campo(c, 'Data', 'input')
        await c.zoom('pc', data, ZOOM)
        await c.preencherData(data, d.destino.dia)
        await c.clicarDestacado(campo(c, 'Início', 'button'))
        const [h, m] = d.destino.hora.split(':')
        // A hora e os minutos ficam num <g> do relógio, com o número escrito por cima.
        const numero = (n) => c.pc.locator('svg g').filter({ hasText: new RegExp(`^${n}$`) }).first()
        await numero(h).waitFor()
        await c.zoom('pc', numero(h), 1.5)
        await c.clicar(numero(h))
        await c.pausa(700)
        await c.clicar(numero(m))
        await numero(m).waitFor({ state: 'detached' })
      },
    },
    {
      fala: 'Agora, confira o fim. Escolha a duração da consulta, e o fim é calculado sozinho.',
      legenda: 'Escolha a duração para acertar o fim',
      async acao(c) {
        const duracao = c.pc.locator('#campo-duracao')
        await c.zoom('pc', duracao, ZOOM)
        await c.escolher(duracao, '60')
        const apagar = await c.destacar(campo(c, 'Fim', 'button'))
        await c.pausa(1400)
        await apagar()
      },
    },
    {
      fala: 'Clique em Salvar alterações. A consulta já aparece no novo dia.',
      legenda: 'Clique em Salvar alterações',
      async acao(c, d) {
        const salvar = c.pc.getByRole('button', { name: 'Salvar alterações' })
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        const nova = consulta(c, d.destino.dia, d.remarcar.paciente)
        await c.semEspera(async () => {
          await janela(c).waitFor({ state: 'detached' })
          await nova.waitFor()
        }, { manter: 0.6 })
        await c.caminho(['Agenda'])
        await c.zoom('pc', nova, 1.5)
        const apagar = await c.destacar(nova)
        await c.pausa(1800)
        await apagar()
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'E se o paciente desmarcou? Clique na consulta dele e, depois, na situação, no alto do quadro.',
      legenda: 'Desmarcou? Clique na situação',
      async acao(c, d) {
        const ev = consulta(c, d.cancelar.dia, d.cancelar.paciente)
        await c.zoom('pc', ev, 1.4)
        await c.clicarDestacado(ev)
        await editar(c).waitFor()
        await c.caminho(['Agenda', 'Detalhes da consulta'])
        await c.zoom('pc', popup(c), 1.5)
        const selo = situacao(c).locator('xpath=..')
        const apagar = await c.destacar(selo)
        await c.apontar(selo)
        await c.pausa(900)
        await apagar()
      },
    },
    {
      fala: 'Escolha Cancelado pelo paciente. Na mesma lista estão Aguardando, Em atendimento, Faltou e as outras situações.',
      legenda: 'Escolha Cancelado pelo paciente',
      async acao(c) {
        await c.escolher(situacao(c), { label: 'Cancelado pelo paciente' })
        await c.pausa(800)
      },
    },
    {
      fala: 'A consulta cancelada continua na agenda, listrada e com o nome riscado. Assim, o histórico do paciente fica guardado.',
      legenda: 'Cancelada: listrada e com o nome riscado',
      async acao(c, d) {
        await c.pc.locator('body').press('Escape')
        await editar(c).waitFor({ state: 'detached' })
        await c.caminho(['Agenda'])
        const ev = consulta(c, d.cancelar.dia, d.cancelar.paciente)
        await c.zoom('pc', ev, ZOOM)
        const apagar = await c.destacar(ev)
        await c.pausa(2200)
        await apagar()
      },
    },
    {
      fala: 'Cuidado com Excluir consulta, no fim da tela de edição: ela apaga a consulta de vez. Use só quando a consulta foi marcada por engano.',
      legenda: 'Excluir apaga de vez: só para consulta marcada por engano',
      async acao(c, d) {
        await c.clicar(consulta(c, d.cancelar.dia, d.cancelar.paciente))
        await c.clicar(editar(c))
        await janela(c).waitFor()
        await c.caminho(['Agenda', 'Editar consulta'])
        const excluir = c.pc.getByRole('button', { name: 'Excluir consulta' })
        await c.zoom('pc', excluir, ZOOM)
        const apagar = await c.destacar(excluir)
        await c.apontar(excluir)
        await c.pausa(2500)
        await apagar()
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
