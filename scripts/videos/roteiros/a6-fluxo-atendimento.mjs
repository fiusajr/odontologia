// A6 — Fluxo de atendimento. Tudo real, com a consulta das 14:00 do seed (Roberto, Dra. Ana Beatriz):
// chegou → sala de espera → iniciar (prontuário) → finalizar → saída. Todo paciente da demo já tem
// consulta futura, então o bloco Retorno mostra a próxima consulta. No bloco Pagamento só aponta: não cobra.
const ZOOM = { deitado: 1.5, 'em-pe': 1.5 }
// A faixa ocupa a largura toda: em pé, ampliada, o botão Finalizar sairia do quadro.
const ZOOM_FAIXA = { deitado: 1.5, 'em-pe': null }

const evento = (c) => c.pc.locator('.fc-day-today .fc-event').filter({ hasText: 'Roberto' }).first()
const painel = (c) => c.pc.getByRole('complementary', { name: 'Painel do dia' })
const saida = (c) => c.pc.getByRole('heading', { name: 'Saída do paciente' })
const bloco = (c, titulo) => c.pc.locator('section').filter({ has: c.pc.getByRole('heading', { name: titulo, exact: true }) }).first()

export default {
  id: 'a6-fluxo-atendimento',
  titulo: ['Fluxo de atendimento', 'da chegada à saída'],
  subtitulo: 'sala de espera, atendimento e retorno, sem papel',
  demonstrativa: false,
  alteraDados: true,
  aparelhos: () => ({ pc: '/agenda' }),
  async pronto(c) {
    await evento(c).waitFor()
    // O painel do dia (sala de espera, em atendimento) vem recolhido nesta largura: abre antes de gravar.
    const mostrar = c.pc.getByRole('button', { name: /^Mostrar painel do dia/ })
    if (await mostrar.count()) {
      // O cartão de abertura do palco cobre a tela aqui: clique direto no elemento.
      await mostrar.dispatchEvent('click')
      await c.pc.getByRole('button', { name: /^Esconder painel do dia/ }).waitFor()
      await c.pausa(600)
    }
  },
  cenas: [
    {
      fala: 'Do momento em que o paciente chega até a saída, o Dental conduz o atendimento.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'A recepção marca a chegada, e o paciente entra na sala de espera.',
      legenda: 'Chegou? Vai para a sala de espera',
      async acao(c) {
        await c.zoom('pc', evento(c), ZOOM[c.modo])
        await c.clicar(evento(c))
        await c.clicar(c.pc.getByRole('button', { name: 'Chegou', exact: true }))
        await c.pausa(600)
        await c.pc.locator('body').press('Escape')
        const linha = painel(c).getByRole('listitem').filter({ hasText: 'Roberto' }).first()
        await linha.waitFor()
        await c.zoom('pc', linha, ZOOM[c.modo])
        await c.pausa(800)
      },
    },
    {
      fala: 'O dentista inicia o atendimento e já cai no prontuário do paciente.',
      legenda: 'Iniciar abre o prontuário',
      async acao(c) {
        const linha = painel(c).getByRole('listitem').filter({ hasText: 'Roberto' }).first()
        await c.semEspera(async () => {
          await c.clicar(linha.getByRole('button', { name: 'Iniciar' }))
          await c.pc.getByText(/^Em atendimento desde/).waitFor()
        }, { manter: 1 })
        // Centra na faixa inteira, para o botão Finalizar (à direita) caber no quadro.
        const faixa = c.pc.getByRole('status').filter({ hasText: 'Em atendimento desde' })
        await c.zoom('pc', ZOOM_FAIXA[c.modo] ? faixa : null, ZOOM_FAIXA[c.modo] ?? undefined)
        await c.pausa(800)
      },
    },
    {
      fala: 'Terminou? Um toque em finalizar. A evolução pode ser registrada na hora, ou depois.',
      legenda: 'Finalizar',
      async acao(c) {
        const faixa = c.pc.getByRole('status').filter({ hasText: 'Em atendimento desde' })
        await c.semEspera(async () => {
          await c.clicar(faixa.getByRole('button', { name: 'Finalizar' }))
          await c.pc.getByText('Registrar evolução agora?').waitFor()
        }, { manter: 1 })
        await c.zoom('pc', c.pc.getByText('Registrar evolução agora?'), ZOOM[c.modo])
        await c.pausa(700)
        await c.semEspera(async () => {
          await c.clicar(c.pc.getByRole('button', { name: 'Pular' }))
          await c.pc.getByRole('heading', { name: 'Feito hoje', exact: true }).waitFor()
        }, { manter: 1 })
      },
    },
    {
      fala: 'Na saída, a recepção vê numa tela só o que foi feito, o pagamento e o retorno já marcado.',
      legenda: 'Saída: feito, pagamento e retorno',
      async acao(c) {
        // A câmera passa por cada bloco (o modal é mais alto que a cena ampliada).
        for (const t of ['Feito hoje', 'Pagamento', 'Retorno']) {
          const h = c.pc.getByRole('heading', { name: t, exact: true })
          await c.zoom('pc', bloco(c, t), ZOOM[c.modo])
          await c.apontar(h)
          await c.pausa(400)
        }
      },
    },
    {
      fala: 'Tudo certo? Conclui a saída, e a agenda fica em dia.',
      legenda: 'Concluir saída',
      async acao(c) {
        const concluir = c.pc.getByRole('button', { name: 'Concluir saída' })
        await c.zoom('pc', concluir, ZOOM[c.modo])
        await c.clicar(concluir)
        await saida(c).waitFor({ state: 'detached' })
        await c.zoom('pc', null)
        await c.pausa(1000)
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
