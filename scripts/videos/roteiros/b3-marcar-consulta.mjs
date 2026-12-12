// B3 — Marcar uma consulta (Ajuda: Agenda). Marca de verdade na clínica demo, num horário vazio para todos.
import { hojeSaoPaulo, horarioLivreDaClinica, pacientePorNome } from '../preparar.mjs'
import { mesmaSemana } from '../agenda.mjs'

const CANDIDATOS = ['Ana Carolina Souza', 'Maria Silva Santos', 'João Pedro Oliveira']
const DENTISTA = 'Dra. Ana Beatriz Costa'
const ZOOM = 1.6

const semAcento = (t) => t.split(' ').slice(0, 2).join(' ')
const coluna = (c, d) => c.pc.locator(`td.fc-timegrid-col[data-date="${d.dia}"]`)
const nova = (c, d) => coluna(c, d).locator('.fc-event').filter({ hasText: semAcento(d.paciente) }).first()
const janela = (c) => c.pc.getByRole('heading', { name: 'Nova consulta' })
const campo = (c, rotulo, tipo) => c.pc.locator('form div').filter({ has: c.pc.getByText(rotulo, { exact: true }) }).locator(tipo).last()

export default {
  id: 'b3-marcar-consulta',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['agenda'],
  tituloAjuda: 'Marcar uma consulta',
  descricao: 'Como marcar uma consulta na agenda do Dental: escolher o horário, o paciente, o profissional e a duração, e salvar.',
  titulo: ['Como marcar', 'uma consulta'],
  subtitulo: 'Agenda',
  demonstrativa: false,
  alteraDados: true,
  async preparar(db, clinicId) {
    const { dia, hora, pacientesDoDia } = await horarioLivreDaClinica(db, clinicId, { duracao: 60 })
    for (const paciente of CANDIDATOS) {
      if (!pacientesDoDia.includes(await pacientePorNome(db, clinicId, paciente))) {
        return { dia, hora, paciente, outraSemana: !mesmaSemana(hojeSaoPaulo(), dia) }
      }
    }
    throw new Error(`todos os pacientes do roteiro já têm consulta em ${dia}`)
  },
  aparelhos: () => ({ pc: '/agenda' }),
  async pronto(c) {
    await c.pc.locator('.fc-event').first().waitFor()
  },
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a marcar uma consulta na agenda.',
      legenda: '',
      acao: async (c) => c.caminho(['Agenda']),
    },
    {
      fala: 'No menu, abra a Agenda. Ela mostra as consultas da semana. Para ver outra semana, use as setas.',
      legenda: 'Use as setas para mudar de semana',
      async acao(c, d) {
        await c.clicarDestacado(c.pc.getByRole('button', { name: 'Próximo' }))
        await c.pausa(1200)
        if (!d.outraSemana) await c.clicar(c.pc.getByRole('button', { name: 'Anterior' }))
        await coluna(c, d).waitFor()
        await c.pausa(600)
      },
    },
    {
      fala: 'Agora, clique no horário vazio em que o paciente será atendido. A data e a hora já vêm preenchidas.',
      legenda: 'Clique no horário vazio',
      async acao(c, d) {
        const linha = c.pc.locator(`td.fc-timegrid-slot-lane[data-time="${d.hora}:00"]`)
        await c.zoom('pc', linha, 1.45)
        const l = await linha.boundingBox(), col = await coluna(c, d).boundingBox()
        // Metade de cima da linha de 30 min: o primeiro quarto de hora.
        await c.clicarEm({ x: col.x + col.width / 2, y: l.y + l.height / 4 })
        await janela(c).waitFor()
        await c.caminho(['Agenda', 'Nova consulta'])
        await c.pausa(1500)
      },
    },
    {
      fala: 'Em Paciente, digite o começo do nome e escolha na lista.',
      legenda: 'Paciente: digite o nome e escolha na lista',
      async acao(c, d) {
        const p = c.pc.locator('#campo-paciente')
        await c.zoom('pc', p, ZOOM)
        await c.digitar(p, semAcento(d.paciente))
        const opcao = c.pc.getByRole('button', { name: new RegExp(`^${d.paciente}`) })
        await opcao.waitFor()
        await c.pausa(500)
        await c.clicarDestacado(opcao)
        await c.pausa(500)
      },
    },
    {
      fala: 'Escolha o profissional que vai atender. O convênio já vem do cadastro do paciente, e dá para trocar aqui.',
      legenda: 'Escolha o profissional e confira o convênio',
      async acao(c) {
        const prof = campo(c, 'Profissional', 'select')
        await c.zoom('pc', prof, ZOOM)
        await c.escolher(prof, { label: DENTISTA })
        const apagar = await c.destacar(campo(c, 'Convênio', 'select'))
        await c.apontar(campo(c, 'Convênio', 'select'))
        await c.pausa(1200)
        await apagar()
      },
    },
    {
      fala: 'Confira a data e o início. Se a consulta for mais longa, mude a duração, e o fim é calculado sozinho.',
      legenda: 'Mude a duração: o fim é calculado sozinho',
      async acao(c) {
        const duracao = c.pc.locator('#campo-duracao')
        await c.zoom('pc', duracao, ZOOM)
        await c.escolher(duracao, '60')
        const apagar = await c.destacar(campo(c, 'Fim', 'button'))
        await c.pausa(1500)
        await apagar()
      },
    },
    {
      fala: 'Se quiser, escreva o motivo da consulta. É uma anotação que aparece na agenda.',
      legenda: 'Motivo da consulta: opcional',
      async acao(c) {
        const motivo = campo(c, 'Motivo da consulta', 'input')
        await c.zoom('pc', motivo, ZOOM)
        await c.digitar(motivo, 'Avaliação')
        await c.pausa(600)
      },
    },
    {
      fala: 'Para terminar, clique em Salvar consulta.',
      legenda: 'Clique em Salvar consulta',
      async acao(c) {
        const salvar = c.pc.getByRole('button', { name: 'Salvar consulta' })
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(() => c.pc.getByText('Consulta agendada!').waitFor(), { manter: 0.6 })
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Pronto: a consulta já está na agenda. O contorno tracejado quer dizer agendado, ainda sem confirmação.',
      legenda: 'Contorno tracejado: ainda sem confirmação',
      async acao(c, d) {
        await nova(c, d).waitFor()
        await janela(c).waitFor({ state: 'detached' })
        await c.caminho(['Agenda'])
        await c.zoom('pc', nova(c, d), ZOOM)
        const apagar = await c.destacar(nova(c, d))
        await c.pausa(2000)
        await apagar()
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'E se o paciente ainda não tem cadastro? Clique em Nova consulta e digite o nome. No fim da lista, aparece a opção de cadastrar na hora, só com nome e telefone.',
      legenda: 'Paciente novo? Cadastre na hora',
      async acao(c) {
        await c.clicarDestacado(c.pc.getByRole('button', { name: 'Nova consulta' }))
        await janela(c).waitFor()
        await c.caminho(['Agenda', 'Nova consulta'])
        const p = c.pc.locator('#campo-paciente')
        await c.zoom('pc', p, ZOOM)
        await c.digitar(p, 'Paulo Henrique Lima')
        const novo = c.pc.getByRole('button', { name: /como paciente novo$/ })
        await c.clicarDestacado(novo)
        const tel = c.pc.getByLabel('Telefone do paciente novo')
        await tel.waitFor()
        const apagar = await c.destacar(tel)
        await c.pausa(1800)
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
