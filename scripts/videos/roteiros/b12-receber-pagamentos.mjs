// B12 — Receber pagamentos (Ajuda: Financeiro). Lança um recebimento manual na ficha e marca como paga uma cobrança
// vencida da clínica demo. Nada passa pelo Asaas: o preparo para se houver conexão de pagamento.
import { pacientePorNome } from '../preparar.mjs'
import { botao, campo, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.5
const PACIENTE = 'Gustavo Henrique Prado'
const DEVEDOR = 'Camila Rodrigues Dias'

const janela = (c, nome) => c.pc.getByRole('heading', { name: nome, exact: true })
const aviso = (c, texto) => c.pc.getByText(texto, { exact: true })
/** Linha da cobrança em aberto, pelo nome do paciente. */
const linhaDe = (c, nome) => c.pc.getByRole('button', { name: 'Ações do pagamento' }).locator('xpath=..').filter({ hasText: nome }).first()

export default {
  id: 'b12-receber-pagamentos',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['financeiro'],
  tituloAjuda: 'Receber pagamentos',
  descricao: 'Como lançar um recebimento na ficha do paciente e dar baixa nas cobranças em aberto, no Financeiro do Dental.',
  titulo: ['Receber', 'pagamentos'],
  subtitulo: 'Financeiro',
  demonstrativa: false,
  alteraDados: true,
  async preparar(db, clinicId) {
    const { data, error } = await db.from('payment_connections').select('clinic_id').eq('clinic_id', clinicId)
    if (error) throw new Error(`conferir conexão de pagamento: ${error.message}`)
    if (data.length) throw new Error('a clínica demo tem conexão de pagamento; remova antes de gravar')
    return { id: await pacientePorNome(db, clinicId, PACIENTE) }
  },
  aparelhos: (d) => ({ pc: `/pacientes/${d.id}` }),
  pronto: (c) => fichaDe(c, PACIENTE).waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a lançar um recebimento e a dar baixa nas cobranças em aberto.',
      legenda: '',
      acao: async (c) => c.caminho(['Pacientes', 'Ficha do paciente']),
    },
    {
      fala: 'O paciente pagou na recepção? Na ficha dele, clique na aba Pagamentos e em Nova cobrança.',
      legenda: 'Aba Pagamentos, Nova cobrança',
      async acao(c) {
        await c.clicarDestacado(botao(c, 'Pagamentos'))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Pagamentos'])
        await c.clicarDestacado(botao(c, 'Nova cobrança'))
        await janela(c, 'Nova cobrança').waitFor()
        await c.caminho(['Ficha do paciente', 'Pagamentos', 'Nova cobrança'])
      },
    },
    {
      fala: 'Escolha Registrar sem link. As outras formas geram boleto, Pix ou link de cartão, e pedem a conta do Asaas.',
      legenda: 'Escolha Registrar sem link',
      async acao(c) {
        const semLink = botao(c, 'Registrar sem link')
        await c.zoom('pc', semLink, ZOOM)
        await c.clicarDestacado(semLink)
        await c.pausa(900)
      },
    },
    {
      fala: 'Informe o valor total e a descrição do que foi pago.',
      legenda: 'Informe o valor e a descrição',
      async acao(c) {
        await c.digitar(campo(c, 'Valor total (R$)'), '180')
        await c.digitar(campo(c, 'Descrição'), 'Limpeza e profilaxia')
      },
    },
    {
      fala: 'Depois, escolha a forma de pagamento e deixe Já recebido marcado.',
      legenda: 'Forma de pagamento, Já recebido',
      async acao(c) {
        const forma = campo(c, 'Forma de pagamento', 'select')
        await c.zoom('pc', forma, ZOOM)
        await c.escolher(forma, { label: 'PIX' })
        await mostrar(c, c.pc.locator('label').filter({ hasText: 'Já recebido' }), 1300)
      },
    },
    {
      fala: 'Se o paciente vai pagar outro dia, marque A receber e informe o vencimento.',
      legenda: 'Vai pagar depois? Marque A receber',
      async acao(c) {
        await mostrar(c, c.pc.locator('label').filter({ hasText: /^\s*A receber\s*$/ }), 2200)
      },
    },
    {
      fala: 'Confira a data e clique em Registrar. O pagamento já aparece na ficha.',
      legenda: 'Clique em Registrar',
      async acao(c) {
        const registrar = botao(c, 'Registrar')
        await c.zoom('pc', registrar, ZOOM)
        await c.clicarDestacado(registrar)
        await c.semEspera(() => janela(c, 'Nova cobrança').waitFor({ state: 'detached' }))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Pagamentos'])
        await c.zoom('pc', null)
        const linha = linhaDe(c, 'Limpeza e profilaxia')
        await c.semEspera(() => linha.waitFor())
        await mostrar(c, linha, 1500)
      },
    },
    {
      fala: 'Para ver quem ainda deve, abra Financeiro, no menu, e clique em A receber.',
      legenda: 'Menu Financeiro, A receber',
      async acao(c) {
        await c.clicarDestacado(c.pc.locator('a[href="/financeiro"]:visible').first())
        const aba = botao(c, 'A receber')
        await c.semEspera(() => aba.waitFor())
        await c.caminho(['Financeiro'])
        await c.clicarDestacado(aba)
        await c.semEspera(() => c.pc.getByRole('searchbox', { name: 'Buscar paciente', exact: true }).waitFor())
        await c.caminho(['Financeiro', 'A receber'])
      },
    },
    {
      fala: 'As cobranças ficam separadas: em atraso, as dos próximos sete dias e as que vencem depois.',
      legenda: 'Em atraso, próximos 7 dias e depois',
      async acao(c) {
        await mostrar(c, c.pc.getByRole('heading', { name: /^Em atraso/ }), 1600)
        await mostrar(c, c.pc.getByRole('heading', { name: /^Próximos 7 dias/ }), 1600)
      },
    },
    {
      fala: 'Quando o paciente pagar, procure o nome dele, abra o menu da cobrança e clique em Marcar como pago.',
      legenda: 'Menu da cobrança, Marcar como pago',
      async acao(c) {
        await c.digitar(c.pc.getByRole('searchbox', { name: 'Buscar paciente', exact: true }), DEVEDOR.split(' ')[0])
        const linha = linhaDe(c, DEVEDOR)
        await linha.waitFor()
        await c.clicarDestacado(linha.getByRole('button', { name: 'Ações do pagamento' }))
        await c.clicarDestacado(c.pc.getByRole('menuitem', { name: 'Marcar como pago' }))
        await janela(c, 'Marcar como pago').waitFor()
      },
    },
    {
      fala: 'Confira a data, o valor recebido e a forma de pagamento. E clique em Confirmar pagamento.',
      legenda: 'Confira e confirme o pagamento',
      async acao(c) {
        await c.zoom('pc', campo(c, 'Valor recebido (R$)'), ZOOM)
        await mostrar(c, campo(c, 'Data do pagamento'), 700)
        await mostrar(c, campo(c, 'Valor recebido (R$)'), 700)
        await c.escolher(campo(c, 'Forma de pagamento', 'select'), { label: 'PIX' })
        await c.clicarDestacado(botao(c, 'Confirmar pagamento'))
        await c.semEspera(() => janela(c, 'Marcar como pago').waitFor({ state: 'detached' }))
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Pronto: a cobrança sai da lista, e o valor entra como recebido no Financeiro.',
      legenda: 'A cobrança sai da lista',
      async acao(c) {
        const vazio = aviso(c, 'Nenhuma cobrança encontrada com esses filtros.')
        await vazio.waitFor()
        await mostrar(c, vazio, 1800)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
