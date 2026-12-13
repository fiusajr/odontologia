// B7 — Anamnese (Ajuda: Pacientes). Preenche a ficha de saúde de um paciente da demo que ainda não tem.
import { pacientePorNome } from '../preparar.mjs'
import { botao, campo, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.6
const PACIENTE = 'Carlos Eduardo Lima'
const MODELO = 'Anamnese Geral'
const ALERGIA = 'Tem alergia a algum medicamento ou material?'

const janela = (c) => c.pc.getByRole('heading', { name: 'Nova anamnese', exact: true })
const pergunta = (c, texto) => c.pc.locator('label').filter({ hasText: texto }).locator('xpath=..')
const opcao = (c, texto, valor) => pergunta(c, texto).getByRole('button', { name: valor, exact: true })
const ficha = (c) => c.pc.getByRole('button', { name: new RegExp(`^${MODELO}`) })

export default {
  id: 'b7-anamnese',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['pacientes'],
  tituloAjuda: 'Preencher a anamnese',
  descricao: 'Como preencher a anamnese (ficha de saúde) do paciente no Dental e consultar as respostas depois.',
  titulo: ['Como preencher', 'a anamnese'],
  subtitulo: 'Pacientes',
  demonstrativa: false,
  alteraDados: true,
  async preparar(db, clinicId) {
    const id = await pacientePorNome(db, clinicId, PACIENTE)
    const { data, error } = await db.from('anamneses').select('id').eq('clinic_id', clinicId).eq('patient_id', id)
    if (error) throw new Error(`conferir anamneses: ${error.message}`)
    if (data.length) throw new Error(`${PACIENTE} já tem anamnese — rode npm run demo`)
    return { id }
  },
  aparelhos: (d) => ({ pc: `/pacientes/${d.id}` }),
  pronto: (c) => fichaDe(c, PACIENTE).waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a preencher a anamnese, a ficha de saúde do paciente.',
      legenda: '',
      acao: async (c) => c.caminho(['Pacientes', 'Ficha do paciente']),
    },
    {
      fala: 'Abra a ficha do paciente e clique na aba Anamneses.',
      legenda: 'Clique na aba Anamneses',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Anamneses'))
        await botao(c, 'Nova anamnese').waitFor()
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Anamneses'])
      },
    },
    {
      fala: 'Clique em Nova anamnese.',
      legenda: 'Clique em Nova anamnese',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Nova anamnese'))
        await janela(c).waitFor()
        await c.pausa(500)
      },
    },
    {
      fala: 'Escolha o modelo de perguntas. Há um geral, e outros para crianças, ortodontia e cirurgia.',
      legenda: 'Escolha o modelo de perguntas',
      async acao(c) {
        const modelo = campo(c, 'Modelo', 'select')
        await c.zoom('pc', modelo, ZOOM)
        await c.escolher(modelo, { label: MODELO })
      },
    },
    {
      fala: 'Faça as perguntas ao paciente e marque as respostas. Nas de sim ou não, é só clicar.',
      legenda: 'Marque Sim ou Não',
      async acao(c) {
        await c.zoom('pc', opcao(c, ALERGIA, 'Sim'), 1.5)
        await c.clicar(opcao(c, 'Está em tratamento médico atualmente?', 'Não'))
        await c.clicarDestacado(opcao(c, ALERGIA, 'Sim'))
        await c.clicar(opcao(c, 'Tem pressão alta?', 'Não'))
      },
    },
    {
      fala: 'Nas perguntas abertas, escreva a resposta.',
      legenda: 'Nas perguntas abertas, escreva a resposta',
      async acao(c) {
        const motivo = pergunta(c, 'Qual o motivo da consulta?').locator('textarea')
        await c.zoom('pc', motivo, ZOOM)
        await c.digitar(motivo, 'Dor ao mastigar')
      },
    },
    {
      fala: 'Em Observações gerais, anote o que for importante. Aqui, qual é a alergia.',
      legenda: 'Anote os detalhes em Observações gerais',
      async acao(c) {
        const obs = campo(c, 'Observações gerais', 'textarea')
        await c.zoom('pc', obs, ZOOM)
        await c.digitar(obs, 'Alergia a dipirona.')
      },
    },
    {
      fala: 'Clique em Salvar anamnese.',
      legenda: 'Clique em Salvar anamnese',
      async acao(c) {
        const salvar = botao(c, 'Salvar anamnese')
        await c.zoom('pc', salvar, ZOOM)
        await c.clicarDestacado(salvar)
        await c.semEspera(async () => {
          await janela(c).waitFor({ state: 'detached' })
          await ficha(c).waitFor()
        })
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'A ficha fica guardada nesta aba, com a data. Clique nela para ver as respostas.',
      legenda: 'Clique na ficha para ver as respostas',
      async acao(c) {
        await c.clicarDestacado(ficha(c))
        await c.pc.getByText(ALERGIA).waitFor()
        await c.pausa(500)
      },
    },
    {
      fala: 'As respostas Sim aparecem em destaque, para chamar a atenção antes do atendimento.',
      legenda: 'As respostas Sim ficam em destaque',
      async acao(c) {
        const bloco = c.pc.getByText(ALERGIA).locator('xpath=..')
        await c.zoom('pc', bloco.getByText('Sim', { exact: true }), ZOOM)
        await mostrar(c, bloco.getByText('Sim', { exact: true }), 2000)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Quando algo mudar na saúde do paciente, faça uma nova anamnese. As anteriores continuam guardadas.',
      legenda: 'Algo mudou? Faça uma nova anamnese',
      acao: (c) => mostrar(c, botao(c, 'Nova anamnese'), 1800),
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
