// A2 — IA no prontuário (Gravar → transcrição → organizar). Cena demonstrativa: a transcrição e a IA são simuladas.
import { pacientePorNome } from '../preparar.mjs'
import { simularIA, respostaOrganizar } from '../simulacoes.mjs'

const PACIENTE = 'Maria Silva Santos'
const DENTISTA = { nome: 'pt-BR-AntonioNeural', taxa: '+0%' }
// O que o dentista fala na gravação (informal) — e o que a transcrição devolve.
const RELATO = 'Sensibilidade no 46. Fiz resina na oclusal, cor A2, com isolamento relativo. Volta em seis meses.'
const ZOOM = { deitado: 1.6, 'em-pe': 1.45 }

const campo = (c) => c.pc.getByText('Descreva a evolução', { exact: false }).first()

export default {
  id: 'a2-ia-prontuario',
  titulo: ['IA no prontuário', 'você fala, ela escreve'],
  subtitulo: 'evolução pronta em segundos',
  demonstrativa: true,
  alteraDados: true,
  async preparar(db, clinicId) {
    return { pacienteId: await pacientePorNome(db, clinicId, PACIENTE) }
  },
  async simular(ctx) {
    await simularIA(ctx, {
      transcrever: [RELATO],
      organizar: respostaOrganizar({
        motivo: 'Sensibilidade no dente 46.',
        procedimentos: 'Restauração em resina composta na face oclusal do dente 46, cor A2, com isolamento relativo.',
        observacoes: null,
        proximos_passos: 'Retorno em 6 meses.',
      }),
    })
  },
  aparelhos: (d) => ({ pc: `/pacientes/${d.pacienteId}?aba=evolucoes` }),
  async pronto(c) {
    await c.pc.getByRole('button', { name: 'Nova evolução' }).waitFor()
  },
  cenas: [
    {
      fala: 'Chega de digitar o prontuário depois do expediente. Com a IA do Dental, você fala e ela escreve.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'Na evolução, clique em gravar e fale do seu jeito.',
      legenda: 'Grave a consulta com um clique',
      async acao(c) {
        await c.clicar(c.pc.getByRole('button', { name: 'Nova evolução' }))
        await campo(c).waitFor()
        await c.pausa(300)
        await c.zoom('pc', campo(c), ZOOM[c.modo])
        await c.clicar(c.pc.getByRole('button', { name: 'Gravar' }))
        await c.pc.getByRole('button', { name: /^Parar/ }).waitFor()
        await c.esperarFala()
        await c.legenda(RELATO, { citacao: true })
        await c.falaExtra(RELATO, DENTISTA)
        await c.clicar(c.pc.getByRole('button', { name: /^Parar/ }))
      },
    },
    {
      fala: 'A transcrição entende os termos da odontologia.',
      legenda: 'Transcrição com termos de odontologia',
      async acao(c) {
        await c.pc.getByText('isolamento relativo', { exact: false }).first().waitFor()
        await c.pausa(800)
      },
    },
    {
      fala: 'Com um clique, a IA organiza tudo em seções. É só conferir e salvar.',
      legenda: 'Organizada em seções, pronta para salvar',
      async acao(c) {
        await c.clicar(c.pc.getByRole('button', { name: 'Organizar com IA' }))
        await c.pc.getByText('Procedimentos realizados', { exact: false }).first().waitFor()
        await c.pausa(1500)
        // Salva no fim da fala: logo depois o sistema abre a "Baixa de material", que fica fora do vídeo.
        await c.esperarFala()
        await c.clicar(c.pc.getByRole('button', { name: 'Salvar', exact: true }))
        await c.pc.getByText('Evolução registrada!').waitFor()
        await c.pausa(300)
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
