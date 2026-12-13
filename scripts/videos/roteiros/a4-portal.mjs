// A4 — Portal do paciente. Tudo real: a clínica demo tem o portal ligado pelo preparo, o paciente
// entra com a data de nascimento e navega pelas telas de verdade. O botão "Enviar link" só é apontado.
import { pacientePorNome, prepararPortal } from '../preparar.mjs'

const PACIENTE = 'João Pedro Oliveira'
// Em pé o celular fica pequeno: aproxima. Deitado ele já cabe inteiro acima da legenda
// (com zoom, as abas do portal ficariam embaixo dela).
const ZOOM_CEL = { deitado: null, 'em-pe': 1.4 }
const ZOOM_PC = { deitado: 1.7, 'em-pe': 1.5 }

const aba = (c, nome) => c.cel.getByRole('navigation', { name: 'Portal do paciente' }).getByRole('link', { name: nome })

export default {
  id: 'a4-portal',
  titulo: ['Portal do paciente', 'a clínica no celular dele'],
  subtitulo: 'consultas, cuidados e ficha de saúde, sem instalar nada',
  demonstrativa: false,
  alteraDados: true,
  exige: ['PORTAL_SECRET'],
  async preparar(db, clinicId) {
    const pacienteId = await pacientePorNome(db, clinicId, PACIENTE)
    return { pacienteId, ...(await prepararPortal(db, clinicId, pacienteId)) }
  },
  aparelhos: (d) => ({ pc: `/pacientes/${d.pacienteId}`, cel: `/p/${d.token}` }),
  async pronto(c) {
    await c.pc.getByRole('button', { name: 'Enviar link do portal' }).waitFor()
    await c.cel.locator('#data-nascimento').waitFor()
  },
  cenas: [
    {
      fala: 'Com o Dental, cada paciente tem o próprio portal, direto no celular, sem instalar nada.',
      legenda: '',
      acao: async (c) => c.pausa(300),
    },
    {
      fala: 'A clínica manda o link pelo WhatsApp com um toque.',
      legenda: 'Um toque e o paciente recebe o link',
      async acao(c) {
        const botao = c.pc.getByRole('button', { name: 'Enviar link do portal' })
        await c.foco('pc')
        await c.zoom('pc', botao, ZOOM_PC[c.modo])
        await c.apontar(botao)
        await c.pausa(800)
      },
    },
    {
      fala: 'O paciente entra só com a data de nascimento.',
      legenda: 'Acesso só com a data de nascimento',
      async acao(c, d) {
        await c.zoom('pc', null)
        await c.foco('cel')
        if (ZOOM_CEL[c.modo]) await c.zoom('cel', c.page.locator('#cel'), ZOOM_CEL[c.modo])
        await c.digitar(c.cel.locator('#data-nascimento'), d.nascimento.replaceAll('/', ''), { toque: true })
        // A entrada leva alguns segundos no servidor: a espera sai do vídeo.
        await c.semEspera(async () => {
          await c.clicar(c.cel.getByRole('button', { name: 'Entrar' }), { toque: true })
          await aba(c, 'Início').waitFor()
        }, { manter: 1.2 })
        await c.pausa(600)
      },
    },
    {
      fala: 'Lá ele encontra as orientações depois de cada procedimento,',
      legenda: 'Cuidados depois do procedimento',
      async acao(c) {
        await c.clicar(aba(c, 'Cuidados'), { toque: true })
        const item = c.cel.getByRole('link', { name: /Extração/ }).first()
        await c.clicar(item, { toque: true })
        await c.cel.getByRole('heading', { name: /Extração/ }).first().waitFor()
        await c.pausa(1400)
      },
    },
    {
      fala: 'acompanha o tratamento em Meu sorriso,',
      legenda: 'O tratamento, passo a passo',
      async acao(c) {
        await c.clicar(aba(c, 'Meu sorriso'), { toque: true })
        await c.cel.locator('nav a[aria-current="page"]', { hasText: 'Meu sorriso' }).waitFor()
        await c.pausa(1400)
      },
    },
    {
      fala: 'e mantém a ficha de saúde em dia. Se nada mudou, um toque resolve.',
      legenda: 'Ficha de saúde sempre atualizada',
      async acao(c) {
        await c.clicar(aba(c, 'Início'), { toque: true })
        await c.cel.getByText('Atualize sua ficha de saúde').waitFor()
        await c.pausa(700)
        await c.clicar(c.cel.getByRole('link', { name: 'Começar' }), { toque: true })
        await c.clicar(c.cel.getByRole('button', { name: 'Continuar' }), { toque: true })
        const nada = c.cel.getByRole('button', { name: 'Nada mudou' })
        await nada.waitFor()
        await c.pausa(500)
        await c.clicar(nada, { toque: true })
        await c.pausa(1000)
      },
    },
    {
      fala: 'E ainda marca a consulta sozinho, nos horários que a clínica liberar.',
      legenda: 'Marca consulta sozinho',
      async acao(c) {
        await c.clicar(aba(c, 'Início'), { toque: true })
        await c.semEspera(async () => {
          await c.clicar(c.cel.getByRole('link', { name: /Marcar consulta/ }), { toque: true })
          await c.cel.getByRole('heading', { name: 'Marcar consulta' }).waitFor()
          await c.cel.getByText('Procurando horários').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
        }, { manter: 1.2 })
        await c.pausa(1500)
      },
    },
    {
      fala: 'Dental. Gestão odontológica com inteligência. Peça uma demonstração.',
      legenda: '',
      acao: async (c) => { if (ZOOM_CEL[c.modo]) await c.zoom('cel', null) },
    },
  ],
}
