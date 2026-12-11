// A3 — Agente de IA no WhatsApp. Cena demonstrativa: a conversa é encenada no celular do palco;
// a consulta é gravada de verdade pela mesma função do banco que o agente usa (origem 'whatsapp').
import { pacientePorNome, dentistaPorNome, consultasDoDia, marcarComoAgente, hojeSaoPaulo } from '../preparar.mjs'
import { proximoDiaDeAtendimento, horariosLivres, linhaOferta, quandoLongo, mesmaSemana } from '../agenda.mjs'
import { mensagemConversa } from '../simulacoes.mjs'

const PACIENTE = 'Ana Carolina Souza'
const DENTISTA = 'Dra. Ana Beatriz Costa'
const PROCEDIMENTO = 'Limpeza'
const ESCOLHA = 2
const ZOOM = { deitado: 1.6, 'em-pe': 1.4 }

const eventoNovo = (c) => c.pc.locator('.fc-event')
  .filter({ has: c.pc.locator('[aria-label="Marcada pelo WhatsApp"]') })
  .filter({ hasText: 'Ana Carolina' })
  .first()

export default {
  id: 'a3-agente-whatsapp',
  titulo: ['Agente no WhatsApp', 'marca consulta sozinho'],
  subtitulo: 'atendimento a qualquer hora, direto na sua agenda',
  demonstrativa: true,
  alteraDados: true,
  palco: { conversa: { nome: 'Clínica Demonstração' } },
  async preparar(db, clinicId) {
    const hoje = hojeSaoPaulo()
    const dentista = await dentistaPorNome(db, clinicId, DENTISTA)
    // Primeiro dia de atendimento (a partir de amanhã) com 3 horários livres.
    let dia = hoje, ofertas = []
    for (let tentativa = 0; tentativa < 10 && ofertas.length < 3; tentativa++) {
      dia = proximoDiaDeAtendimento(dia, dentista.working_hours)
      const ocupados = await consultasDoDia(db, clinicId, dentista.id, dia)
      const faixas = dentista.working_hours[String(new Date(`${dia}T12:00:00Z`).getUTCDay())]
      ofertas = horariosLivres({ dia, faixas, duracao: 30, quantos: 3, ocupados })
    }
    if (ofertas.length < 3) throw new Error(`sem 3 horários livres nos próximos dias para ${DENTISTA}`)
    return {
      clinicId, dentista, ofertas, outraSemana: !mesmaSemana(hoje, dia),
      pacienteId: await pacientePorNome(db, clinicId, PACIENTE), db,
    }
  },
  aparelhos: () => ({ pc: '/agenda' }),
  async pronto(c) {
    await c.pc.getByRole('button', { name: 'Próximo' }).waitFor()
  },
  cenas: [
    {
      fala: 'A recepção já fechou? O agente de inteligência artificial do Dental atende o paciente e marca a consulta sozinho.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'O paciente pede um horário, e o agente responde na hora, com os horários livres da sua agenda.',
      legenda: 'O paciente pede; o agente oferece horários livres',
      async acao(c, d) {
        await c.foco('cel')
        // Em pé o celular fica pequeno: aproxima a conversa.
        if (c.modo === 'em-pe') await c.zoom('cel', c.page.locator('#cel'), 1.55)
        await mensagemConversa(c.page, { de: 'paciente', texto: 'Oi! Queria marcar uma limpeza 😊' })
        const lista = d.ofertas.map((o, i) => linhaOferta(i + 1, o.start, d.dentista.name)).join('\n')
        await mensagemConversa(c.page, {
          de: 'clinica', digitando: 1800,
          texto: `Olá, Ana! Claro. Tenho estes horários:\n${lista}\nQual prefere? Responda com o número.`,
        })
      },
    },
    {
      fala: 'Ele escolhe, e pronto: consulta marcada.',
      legenda: 'Escolheu? Está marcado',
      async acao(c, d) {
        await c.pausa(600)
        await mensagemConversa(c.page, { de: 'paciente', texto: String(ESCOLHA) })
        const o = d.ofertas[ESCOLHA - 1]
        await marcarComoAgente(d.db, {
          clinicId: d.clinicId, patientId: d.pacienteId, professionalId: d.dentista.id,
          start: o.start, end: o.end, procedure: PROCEDIMENTO,
        })
        await mensagemConversa(c.page, {
          de: 'clinica', digitando: 1500,
          texto: `Pronto! ${PROCEDIMENTO} marcada para ${quandoLongo(o.start, d.dentista.name)}.`,
        })
      },
    },
    {
      fala: 'Na mesma hora, a consulta aparece na agenda, com a marca de que veio pelo WhatsApp.',
      legenda: 'Já está na sua agenda',
      async acao(c, d) {
        if (c.modo === 'em-pe') await c.zoom('cel', null)
        await c.foco('pc')
        await c.recarregar('pc')
        await c.pc.getByRole('button', { name: 'Próximo' }).waitFor()
        if (d.outraSemana) await c.clicar(c.pc.getByRole('button', { name: 'Próximo' }))
        await eventoNovo(c).waitFor()
        await c.zoom('pc', eventoNovo(c), ZOOM[c.modo])
        await c.clicar(eventoNovo(c))
        await c.pc.getByText('Marcada pelo WhatsApp').last().waitFor()
        await c.zoom('pc', c.pc.getByText('Marcada pelo WhatsApp').last(), ZOOM[c.modo])
        await c.pausa(1200)
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
