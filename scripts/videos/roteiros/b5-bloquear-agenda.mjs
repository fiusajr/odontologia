// B5 — Bloquear a agenda (Ajuda: Agenda). O bloqueio é gravado na clínica demo; os avisos por WhatsApp são
// simulados no navegador (nada é enviado), por isso o selo "cena demonstrativa".
import { consultasDaClinica, exigirSemWhatsApp, hojeSaoPaulo } from '../preparar.mjs'
import { proximaSemanaUtil } from '../agenda.mjs'
import { simularWhatsApp } from '../simulacoes.mjs'
import { abrirNaSemana, coluna, pontoDoHorario } from './tela-agenda.mjs'

const DENTISTA = 'Dra. Ana Beatriz Costa'
const ZOOM = 1.6

const janela = (c) => c.pc.getByRole('dialog', { name: 'Bloquear agenda' })
const faixa = (c, dia) => coluna(c, dia).locator('.ev-bloqueio').first()
const detalhes = (c) => c.pc.getByRole('dialog', { name: /^Bloqueio: / })

export default {
  id: 'b5-bloquear-agenda',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['agenda'],
  tituloAjuda: 'Bloquear a agenda (férias e feriados)',
  descricao: 'Como bloquear a agenda do Dental para férias, ausências e feriados, e avisar os pacientes que já tinham consulta.',
  titulo: ['Bloquear a agenda', 'férias e feriados'],
  subtitulo: 'Agenda',
  demonstrativa: true,
  alteraDados: true,
  async preparar(db, clinicId) {
    await exigirSemWhatsApp(db, clinicId)
    const periodo = proximaSemanaUtil(hojeSaoPaulo())
    const afetadas = (await consultasDaClinica(db, clinicId, periodo.de, periodo.ate))
      .filter((a) => a.dentista === DENTISTA && a.telefone && !['cancelled', 'no_show'].includes(a.status))
    if (afetadas.length < 2) throw new Error(`${DENTISTA} precisa de 2 consultas na próxima semana — rode npm run demo`)
    return periodo
  },
  simular: (ctx) => simularWhatsApp(ctx),
  aparelhos: () => ({ pc: '/agenda' }),
  pronto: (c, d) => abrirNaSemana(c, d.de),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a bloquear a agenda nas férias, nos feriados e nas ausências.',
      legenda: '',
      acao: async (c) => c.caminho(['Agenda']),
    },
    {
      fala: 'Na agenda, clique em Bloquear agenda, no alto da tela.',
      legenda: 'Clique em Bloquear agenda',
      async acao(c) {
        await c.clicarDestacado(c.pc.getByRole('button', { name: 'Bloquear agenda' }))
        await janela(c).waitFor()
        await c.caminho(['Agenda', 'Bloquear agenda'])
        await c.pausa(500)
      },
    },
    {
      fala: 'Escolha o profissional que vai se ausentar. Num feriado, deixe Todos os profissionais, para bloquear a clínica inteira.',
      legenda: 'Escolha o profissional, ou todos',
      async acao(c) {
        const prof = c.pc.locator('#bloqueio-profissional')
        await c.zoom('pc', prof, ZOOM)
        await c.escolher(prof, { label: DENTISTA })
        await c.pausa(600)
      },
    },
    {
      fala: 'Informe o primeiro e o último dia. Para bloquear só algumas horas, desmarque Dia todo e informe o horário.',
      legenda: 'Primeiro e último dia',
      async acao(c, d) {
        const de = c.pc.locator('#bloqueio-de')
        await c.zoom('pc', de, ZOOM)
        await c.preencherData(de, d.de)
        await c.preencherData(c.pc.locator('#bloqueio-ate'), d.ate)
        const diaTodo = janela(c).locator('label').filter({ hasText: 'Dia todo' })
        const apagar = await c.destacar(diaTodo)
        await c.apontar(diaTodo)
        await c.pausa(1500)
        await apagar()
      },
    },
    {
      fala: 'Escolha o motivo: férias, ausência, evento ou outro. Ele é só para a equipe.',
      legenda: 'Escolha o motivo',
      async acao(c) {
        const motivo = c.pc.locator('#bloqueio-motivo')
        await c.zoom('pc', motivo, ZOOM)
        await c.escolher(motivo, { label: 'Férias' })
      },
    },
    {
      fala: 'O sistema lista quem já tem consulta nesse período. Os pacientes marcados recebem um aviso pelo WhatsApp. Se não quiser avisar alguém, desmarque.',
      legenda: 'Quem já tem consulta aparece na lista',
      async acao(c) {
        const lista = c.pc.getByRole('region', { name: 'Pacientes afetados' }).locator('ul')
        await lista.waitFor()
        await c.zoom('pc', lista, 1.5)
        const apagar = await c.destacar(lista)
        await c.apontar(lista.locator('input[type=checkbox]').first())
        await c.pausa(2000)
        await apagar()
      },
    },
    {
      fala: 'Confira a mensagem, e mude o texto se quiser. O nome, a data e o horário de cada paciente entram sozinhos.',
      legenda: 'Confira a mensagem do aviso',
      async acao(c) {
        const msg = c.pc.locator('#bloqueio-mensagem')
        await c.zoom('pc', msg, ZOOM)
        const apagar = await c.destacar(msg)
        await c.apontar(msg)
        await c.pausa(2000)
        await apagar()
      },
    },
    {
      fala: 'Clique em Bloquear e avisar. As mensagens saem uma de cada vez. No fim, o resumo mostra quantos pacientes foram avisados.',
      legenda: 'Clique em Bloquear e avisar',
      async acao(c) {
        const salvar = c.pc.getByRole('button', { name: /^Bloquear e avisar/ })
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        const resumo = c.pc.getByText(/^Bloqueio salvo\./)
        await c.semEspera(() => resumo.waitFor(), { manter: 2 })
        await c.zoom('pc', resumo, ZOOM)
        const apagar = await c.destacar(resumo)
        await c.pausa(1500)
        await apagar()
      },
    },
    {
      fala: 'Na agenda, o período bloqueado aparece com uma faixa listrada. As consultas que já existiam continuam lá, até o paciente remarcar.',
      legenda: 'Faixa listrada: período bloqueado',
      async acao(c, d) {
        // Com o resumo aberto, o "Fechar" do rodapé é o último.
        await c.clicar(c.pc.getByRole('button', { name: 'Fechar', exact: true }).last())
        await c.semEspera(() => faixa(c, d.de).waitFor(), { manter: 0.5 })
        await c.caminho(['Agenda'])
        await c.zoom('pc', null)
        await c.pausa(2500)
      },
    },
    {
      fala: 'Clique na faixa para ver os detalhes. Ali, você pode editar ou excluir o bloqueio, avisar quem ficou sem aviso, ou marcar um encaixe de urgência.',
      legenda: 'Clique na faixa para editar ou excluir',
      async acao(c, d) {
        // Antes da primeira consulta: nada na frente da faixa, e a linha está à vista.
        await c.clicarEm(await pontoDoHorario(c, d.de, '07:30'))
        await detalhes(c).waitFor()
        await c.caminho(['Agenda', 'Detalhes do bloqueio'])
        await c.zoom('pc', detalhes(c), ZOOM)
        for (const nome of ['Editar', 'Excluir', 'Avisar pacientes pendentes', 'Marcar consulta neste horário']) {
          const apagar = await c.destacar(detalhes(c).getByRole('button', { name: nome, exact: true }))
          await c.pausa(1500)
          await apagar()
        }
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Enquanto o bloqueio existir, o atendente do WhatsApp e o portal do paciente não oferecem horários nesse período.',
      legenda: 'WhatsApp e portal não oferecem esses horários',
      async acao(c) {
        await c.pc.locator('body').press('Escape')
        await detalhes(c).waitFor({ state: 'detached' })
        // Tira o mouse da agenda: some o retângulo azul do horário.
        await c.esconderCursor()
        await c.page.mouse.move(5, 5)
        await c.caminho(['Agenda'])
        await c.pausa(800)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
