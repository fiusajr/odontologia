// A5 — Orçamento aprovado pelo celular (aprovado pelo dono como exemplo em 2026-12-11).
import { pacienteDoOrcamento } from '../preparar.mjs'

export default {
  id: 'a5-orcamento',
  titulo: ['Orçamento aprovado', 'pelo celular'],
  subtitulo: 'sem o paciente voltar à clínica',
  demonstrativa: false,
  alteraDados: true,
  preparar: (db, clinicId, env) => pacienteDoOrcamento(db, clinicId, env.MANUAL_ORCAMENTO_TOKEN),
  aparelhos: (d) => ({ pc: '/orcamentos', cel: `/orcamento/${d.token}` }),
  async pronto(c) {
    await c.pc.getByRole('heading', { name: 'Orçamentos' }).waitFor()
    await c.cel.getByText('Itens do tratamento').waitFor()
  },
  cenas: [
    {
      fala: 'Seu paciente pediu um tempo para pensar no orçamento? Com o Dental, ele aprova pelo celular, sem voltar à clínica.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'No funil de orçamentos, você vê cada proposta enviada e sabe quem ainda não respondeu.',
      legenda: 'Funil de orçamentos: veja quem ainda não respondeu',
      async acao(c, d) {
        await c.foco('pc')
        await c.clicar(c.pc.getByRole('button', { name: /^Enviados/ }))
        await c.pausa(600)
        await c.apontar(c.pc.getByText(d.nome).first())
      },
    },
    {
      fala: 'O paciente recebe o link, confere cada item do tratamento, e pode desmarcar o que prefere deixar para depois. O total se ajusta na hora.',
      legenda: 'O paciente confere os itens e escolhe o que fazer agora',
      async acao(c) {
        await c.foco('cel')
        await c.clicar(c.cel.locator('ul input[type=checkbox]').last(), { toque: true })
        await c.pausa(900)
        await c.apontar(c.cel.getByText('Total selecionado'), { toque: true })
      },
    },
    {
      fala: 'Para aprovar, ele digita o nome e o CPF. A assinatura eletrônica fica registrada com data e hora.',
      legenda: 'Assinatura eletrônica com nome e CPF',
      async acao(c, d) {
        await c.digitar(c.cel.getByLabel('Nome completo'), d.nome, { atraso: 45, toque: true })
        await c.digitar(c.cel.getByLabel('CPF'), d.cpf, { atraso: 60, toque: true })
        await c.clicar(c.cel.getByText('Li e concordo'), { toque: true })
        const assinar = c.cel.getByRole('button', { name: 'Assinar e aprovar' })
        await c.clicar(assinar, { toque: true })
        await assinar.waitFor({ state: 'detached' })
      },
    },
    {
      fala: 'E, na mesma hora, o orçamento aparece como aprovado na clínica.',
      legenda: 'Aprovado! A clínica fica sabendo na hora',
      async acao(c, d) {
        await c.esconderCursor()
        await c.foco('pc')
        await c.recarregar('pc')
        await c.pc.getByRole('heading', { name: 'Orçamentos' }).waitFor()
        await c.clicar(c.pc.getByRole('button', { name: /^Aprovados/ }))
        await c.pausa(700)
        await c.apontar(c.pc.getByText(d.nome).first())
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
