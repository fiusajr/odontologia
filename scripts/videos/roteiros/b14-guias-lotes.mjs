// B14 — Guias e lotes de convênio (Ajuda: Convênios). O preparo cria um tratamento de convênio sem guia; o vídeo cria a
// guia, registra a autorização, conclui o tratamento e marca o lote como enviado. O sistema não fala com a operadora.
import { hojeSaoPaulo, prepararGuia } from '../preparar.mjs'
import { botao, campo, fichaDe, mostrar } from './tela.mjs'

const ZOOM = 1.5
const GUIA = { numero: '20260153', senha: 'C4T7R2' }
const PROTOCOLO = 'PROT-2026-0512'

const janela = (c, nome) => c.pc.getByRole('heading', { name: nome, exact: true })
const etiqueta = (c, d) => c.pc.getByRole('button', { name: new RegExp(`^Situação de ${d.procedimento}`) })
const lote = (c, d) => c.pc.locator('section.lote-card').filter({ hasText: d.operadora }).first()
const emTrintaDias = () => {
  const [a, m, dia] = hojeSaoPaulo().split('-').map(Number)
  return new Date(Date.UTC(a, m - 1, dia + 30)).toISOString().slice(0, 10)
}

export default {
  id: 'b14-guias-lotes',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['convenios'],
  tituloAjuda: 'Guias e lotes de convênio',
  descricao: 'Como criar a guia, registrar a autorização da operadora e controlar o lote do mês, nos Convênios do Dental.',
  titulo: ['Guias e lotes', 'de convênio'],
  subtitulo: 'Convênios',
  demonstrativa: false,
  alteraDados: true,
  preparar: async (db, clinicId) => ({ ...(await prepararGuia(db, clinicId)), validade: emTrintaDias() }),
  aparelhos: (d) => ({ pc: `/pacientes/${d.pacienteId}` }),
  pronto: (c, d) => fichaDe(c, d.paciente).waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a controlar o convênio: a guia, a autorização e o lote do mês.',
      legenda: '',
      acao: async (c) => c.caminho(['Pacientes', 'Ficha do paciente']),
    },
    {
      fala: 'Um aviso importante: o sistema não envia nada à operadora. Você digita no portal dela e registra aqui.',
      legenda: 'O sistema não envia nada à operadora',
      async acao(c, d) {
        await c.clicarDestacado(botao(c, 'Tratamentos'))
        await c.semEspera(() => etiqueta(c, d).waitFor())
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Tratamentos'])
      },
    },
    {
      fala: 'Na ficha, aba Tratamentos, o procedimento já foi lançado pelo convênio. Em Guias, clique em Criar guia.',
      legenda: 'Em Guias, clique em Criar guia',
      async acao(c, d) {
        await mostrar(c, c.pc.getByText(d.procedimento, { exact: true }).first(), 1500)
        await c.clicarDestacado(botao(c, 'Criar guia'))
        await janela(c, 'Criar guia').waitFor()
        await c.caminho(['Ficha do paciente', 'Tratamentos', 'Criar guia'])
      },
    },
    {
      fala: 'Confira a operadora e o executante, marque o tratamento e clique em Criar guia.',
      legenda: 'Marque o tratamento e crie a guia',
      async acao(c, d) {
        await c.zoom('pc', campo(c, 'Operadora', 'select'), ZOOM)
        await mostrar(c, campo(c, 'Operadora', 'select'), 600)
        await c.escolher(campo(c, 'Executante', 'select'), { label: 'Dra. Ana Beatriz Costa' })
        await c.clicarDestacado(c.pc.locator('form label').filter({ hasText: d.procedimento }))
        await c.clicarDestacado(c.pc.locator('form').getByRole('button', { name: 'Criar guia', exact: true }))
        await c.semEspera(() => janela(c, 'Criar guia').waitFor({ state: 'detached' }))
        await c.caminho(['Pacientes', 'Ficha do paciente', 'Tratamentos'])
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'A guia fica aguardando. Quando a operadora responder, clique em Registrar resposta.',
      legenda: 'Registrar resposta',
      async acao(c) {
        const aguardando = c.pc.getByText('Aguardando', { exact: true })
        await c.semEspera(() => aguardando.waitFor())
        await c.zoom('pc', aguardando, 1.4)
        await mostrar(c, aguardando, 1000)
        await c.zoom('pc', null) // o botão fica na ponta direita, fora do quadro aproximado
        await c.clicarDestacado(botao(c, 'Registrar resposta'))
        await janela(c, 'Registrar resposta').waitFor()
      },
    },
    {
      fala: 'Preencha o número da guia, a senha e a validade. O sistema avisa quando a senha está para vencer.',
      legenda: 'Número, senha e validade',
      async acao(c, d) {
        await c.zoom('pc', campo(c, 'Senha'), ZOOM)
        await c.digitar(campo(c, 'Número da guia'), GUIA.numero)
        await c.digitar(campo(c, 'Senha'), GUIA.senha)
        await c.preencherData(campo(c, 'Validade da senha'), d.validade)
      },
    },
    {
      fala: 'Em cada item, escolha Autorizado ou Negado, e clique em Salvar resposta. A guia fica liberada.',
      legenda: 'Autorizado, Salvar resposta',
      async acao(c) {
        await c.escolher(c.pc.locator('form select').first(), { label: 'Autorizado' })
        await c.clicarDestacado(botao(c, 'Salvar resposta'))
        const liberada = c.pc.getByText('Liberada', { exact: true })
        await c.semEspera(async () => {
          await janela(c, 'Registrar resposta').waitFor({ state: 'detached' })
          await liberada.waitFor()
        })
        await c.zoom('pc', liberada, 1.4)
        await mostrar(c, liberada, 1200)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Depois do atendimento, clique na situação do tratamento, escolha Concluído e confirme a data.',
      legenda: 'Atendeu? Conclua o tratamento',
      async acao(c, d) {
        await c.zoom('pc', etiqueta(c, d), 1.4)
        await c.clicarDestacado(etiqueta(c, d))
        await c.clicarDestacado(c.pc.getByRole('menuitemradio', { name: 'Concluído' }))
        await c.clicarDestacado(botao(c, 'Concluir'))
        await c.semEspera(() => botao(c, 'Não usar material').waitFor())
      },
    },
    {
      fala: 'O sistema pergunta que material foi usado. Neste caso, nenhum.',
      legenda: 'Baixa de material, se houver',
      async acao(c) {
        await c.zoom('pc', null)
        await c.clicarDestacado(botao(c, 'Não usar material'))
        await c.semEspera(() => janela(c, 'Baixa de material').waitFor({ state: 'detached' }))
      },
    },
    {
      fala: 'Agora, abra Convênios, no menu, e clique em Lotes. O procedimento entrou sozinho no lote da operadora.',
      legenda: 'Menu Convênios, aba Lotes',
      async acao(c, d) {
        await c.clicarDestacado(c.pc.locator('a[href="/convenios"]:visible').first())
        const aba = botao(c, 'Lotes')
        await c.semEspera(() => aba.waitFor())
        await c.caminho(['Convênios'])
        await c.clicarDestacado(aba)
        await c.semEspera(() => lote(c, d).waitFor())
        await c.caminho(['Convênios', 'Lotes'])
        await c.clicarDestacado(lote(c, d).locator('button').first())
        await mostrar(c, lote(c, d).getByText(d.paciente).first(), 1300)
      },
    },
    {
      fala: 'Digite cada item no portal da operadora e marque aqui a caixa do item, para não se perder.',
      legenda: 'Marque o que já digitou no portal',
      async acao(c, d) {
        const digitado = lote(c, d).getByLabel('Digitado').first()
        await c.zoom('pc', lote(c, d), 1.25) // o cartão inteiro: a caixa fica na ponta esquerda
        await c.clicarDestacado(digitado)
        await c.pausa(900)
      },
    },
    {
      fala: 'Quando o período fechar e tudo estiver digitado, clique em Marcar como enviado.',
      legenda: 'Marcar como enviado',
      async acao(c, d) {
        await c.zoom('pc', null)
        await c.clicarDestacado(lote(c, d).getByRole('button', { name: 'Marcar como enviado' }))
        await janela(c, 'Marcar como enviado').waitFor()
      },
    },
    {
      fala: 'Informe o protocolo que a operadora deu e confirme. O lote fica travado e passa a aguardar o pagamento.',
      legenda: 'Informe o protocolo e confirme',
      async acao(c, d) {
        const protocolo = c.pc.locator('label').filter({ hasText: 'Protocolo' }).locator('input')
        await c.zoom('pc', protocolo, ZOOM)
        await c.digitar(protocolo, PROTOCOLO)
        await c.clicarDestacado(botao(c, 'Confirmar envio'))
        await c.semEspera(async () => {
          await janela(c, 'Marcar como enviado').waitFor({ state: 'detached' })
          await lote(c, d).getByText('Enviado', { exact: true }).waitFor()
        })
        await c.zoom('pc', null)
        await mostrar(c, lote(c, d).getByText('Enviado', { exact: true }), 1600)
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
