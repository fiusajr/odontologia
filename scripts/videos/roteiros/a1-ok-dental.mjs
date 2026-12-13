// A1 — Ok Dental (comando de voz). Cena demonstrativa: o reconhecimento de voz e a IA são simulados.
import { usuarioDemo } from '../preparar.mjs'
import { instalarFalaFalsa, simularIA, dizer, respostaOrganizar } from '../simulacoes.mjs'

const PACIENTE = 'Maria Silva Santos'
const DENTISTA = { nome: 'pt-BR-AntonioNeural', taxa: '+0%' }
const DITADO = 'Restauração em resina na oclusal do 36, sem intercorrências. Retorno em seis meses.'
const ZOOM = { deitado: 1.7, 'em-pe': 1.45 }

/** O dentista fala (voz e legenda entre aspas) e o sistema "ouve". */
async function dentista(c, frase) {
  await c.esperarFala()
  await c.legenda(frase, { citacao: true })
  await c.falaExtra(frase, DENTISTA)
  await dizer(c.page, frase)
}

const campoEvolucao = (c) => c.pc.getByText('Descreva a evolução', { exact: false }).first()

export default {
  id: 'a1-ok-dental',
  titulo: ['Ok Dental', 'comando de voz'],
  subtitulo: 'o prontuário que obedece à sua voz',
  demonstrativa: true,
  alteraDados: true,
  async preparar(db, clinicId, env) {
    return { clinicId, userId: await usuarioDemo(db, env.MANUAL_EMAIL) }
  },
  async simular(ctx, d) {
    await instalarFalaFalsa(ctx)
    await simularIA(ctx, {
      comando: [{ acao: 'registrar_evolucao', paciente: PACIENTE, modelo: null, dentista: null, dataAlvo: null, periodo: null }],
      organizar: respostaOrganizar({
        motivo: 'Restauração do dente 36.',
        procedimentos: 'Restauração em resina composta na face oclusal do dente 36.',
        observacoes: 'Procedimento sem intercorrências.',
        proximos_passos: 'Retorno em 6 meses para revisão.',
      }),
    })
    await ctx.addInitScript((chave) => localStorage.setItem(chave, '1'), `okdental:${d.clinicId}:${d.userId}`)
  },
  aparelhos: () => ({ pc: '/agenda' }),
  async pronto(c) {
    await c.pc.getByRole('button', { name: 'Pausar Ok Dental' }).waitFor()
  },
  cenas: [
    {
      fala: 'De luvas, no meio do atendimento? Use o sistema só com a voz.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'É só dizer Ok Dental e o que você precisa.',
      legenda: 'Diga “Ok Dental” e o que você precisa',
      async acao(c) {
        await dentista(c, `Ok Dental, registrar evolução da ${PACIENTE}`)
        const painel = c.pc.getByRole('dialog', { name: 'Ok Dental' })
        await painel.waitFor()
        await c.zoom('pc', painel, ZOOM[c.modo])
        await c.pausa(400)
        await dentista(c, 'Confirma')
        // O prontuário leva alguns segundos para abrir: a espera sai do vídeo.
        await c.semEspera(() => campoEvolucao(c).waitFor(), { manter: 0.6 })
        await c.pausa(300)
        await c.zoom('pc', campoEvolucao(c), ZOOM[c.modo])
      },
    },
    {
      fala: 'A evolução abre. Agora, é só ditar.',
      legenda: 'Você dita, o sistema escreve',
      async acao(c) {
        await dentista(c, DITADO)
        await c.pc.getByText('sem intercorrências', { exact: false }).first().waitFor()
        await c.pausa(600)
      },
    },
    {
      fala: 'Diga salvar: a inteligência artificial organiza, e você confere.',
      legenda: 'A IA organiza; você confere e salva',
      async acao(c) {
        await dentista(c, 'Ok Dental, salvar')
        await c.pc.getByText('Procedimentos realizados', { exact: false }).first().waitFor()
        await c.pausa(1200)
        await dentista(c, 'Ok Dental, salvar')
        await campoEvolucao(c).waitFor({ state: 'detached' })
        await c.zoom('pc', null)
        await c.pausa(600)
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
