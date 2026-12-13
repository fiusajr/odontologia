// B11 — Mensagens automáticas (Ajuda: Configurações de mensagens). A conexão do WhatsApp é simulada no navegador
// (começa desconectada e "conecta" sem QR Code real), por isso o selo "cena demonstrativa". A Confirmação de
// consulta é ligada na clínica demo, que não tem WhatsApp: nada é enviado. O npm run demo desliga de novo.
import { exigirSemWhatsApp } from '../preparar.mjs'
import { simularWhatsApp } from '../simulacoes.mjs'
import { botao, campo, mostrar } from './tela.mjs'

const ZOOM = 1.6
const MENSAGEM = 'Confirmação de consulta'

const titulo = (c) => c.pc.getByRole('heading', { name: 'Configurações de mensagens', level: 1 })
const cartao = (c) => c.pc.getByRole('heading', { name: MENSAGEM, exact: true }).locator('xpath=../../..')

let whatsapp

export default {
  id: 'b11-mensagens-automaticas',
  serie: 'B',
  modos: ['deitado'],
  capitulos: ['config-mensagens'],
  tituloAjuda: 'Conectar o WhatsApp e ligar as mensagens automáticas',
  descricao: 'Como conectar o WhatsApp da clínica ao Dental, escolher o horário de envio e ligar as mensagens automáticas.',
  titulo: ['Mensagens', 'automáticas'],
  subtitulo: 'WhatsApp da clínica',
  demonstrativa: true,
  alteraDados: true,
  async preparar(db, clinicId) {
    await exigirSemWhatsApp(db, clinicId)
    const { data, error } = await db.from('message_settings').select('enabled').eq('clinic_id', clinicId).eq('type', 'confirmation').single()
    if (error) throw new Error(`conferir a mensagem de confirmação: ${error.message}`)
    if (data.enabled) throw new Error('a Confirmação de consulta já está ligada — rode npm run demo')
    return {}
  },
  async simular(ctx) { whatsapp = await simularWhatsApp(ctx, { conectado: false }) },
  aparelhos: () => ({ pc: '/configuracoes' }),
  pronto: (c) => c.pc.getByText('Configurações de mensagens').waitFor(),
  cenas: [
    {
      fala: 'Neste vídeo, você aprende a conectar o WhatsApp da clínica e a ligar as mensagens automáticas.',
      legenda: '',
      acao: async (c) => c.caminho(['Configurações']),
    },
    {
      fala: 'Em Configurações, clique em Configurações de mensagens.',
      legenda: 'Clique em Configurações de mensagens',
      async acao(c) {
        await c.clicarDestacado(c.pc.getByRole('link', { name: /Configurações de mensagens/ }))
        await c.semEspera(async () => {
          await titulo(c).waitFor()
          await botao(c, 'Conectar WhatsApp').waitFor()
        })
        await c.caminho(['Configurações', 'Mensagens'])
        await c.pausa(500)
      },
    },
    {
      fala: 'Com o celular da clínica em mãos, clique em Conectar WhatsApp. Um QR Code aparece na tela.',
      legenda: 'Clique em Conectar WhatsApp',
      async acao(c) {
        await c.zoom('pc', botao(c, 'Conectar WhatsApp'), ZOOM)
        await mostrar(c, botao(c, 'Conectar WhatsApp'), 2500)
      },
    },
    {
      fala: 'No celular, abra o WhatsApp, toque em Aparelhos conectados, depois em Conectar um aparelho, e aponte a câmera para o QR Code.',
      legenda: 'No celular: Aparelhos conectados › Conectar um aparelho',
      acao: async () => {},
    },
    {
      fala: 'Pronto: a tela mostra Conectado.',
      legenda: 'WhatsApp conectado',
      async acao(c) {
        whatsapp.conectar()
        const conectado = c.pc.getByText('Conectado', { exact: true })
        await c.semEspera(async () => {
          await titulo(c).evaluate(() => window.location.reload())
          await conectado.waitFor()
          await botao(c, 'Salvar configurações').waitFor()
        }, { manter: 0 })
        await mostrar(c, conectado, 1800)
      },
    },
    {
      fala: 'Logo abaixo, defina o horário em que as mensagens podem sair, para ninguém receber nada de madrugada.',
      legenda: 'Escolha o horário de envio',
      async acao(c) {
        const inicio = campo(c, 'Início')
        await c.zoom('pc', inicio, ZOOM)
        await mostrar(c, inicio, 1200)
        await mostrar(c, campo(c, 'Fim'), 1200)
      },
    },
    {
      fala: 'O limite diário é o máximo de mensagens enviadas por dia. Se mudar algo, clique em Salvar configurações.',
      legenda: 'Limite diário e Salvar configurações',
      async acao(c) {
        await mostrar(c, campo(c, 'Limite diário'), 1800)
        const salvar = botao(c, 'Salvar configurações')
        await c.zoom('pc', salvar, 1.4)
        await c.clicarDestacado(salvar)
        await c.semEspera(() => c.pc.getByText('Configurações salvas').waitFor())
        await c.pausa(800)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Agora, escolha quais mensagens ligar. No menu, abra Mensagens e clique em Automáticas.',
      legenda: 'Menu Mensagens, aba Automáticas',
      async acao(c) {
        await c.clicarDestacado(c.pc.locator('a[href="/mensagens"]:visible').first())
        await c.semEspera(() => botao(c, 'Automáticas').waitFor())
        await c.caminho(['Mensagens'])
        await c.clicarDestacado(botao(c, 'Automáticas'))
        await c.semEspera(() => cartao(c).waitFor())
        await c.caminho(['Mensagens', 'Automáticas'])
        await c.pausa(500)
      },
    },
    {
      fala: 'Cada quadro é uma mensagem. Esta pede ao paciente que confirme a consulta. Para ligar, clique na chave.',
      legenda: 'Clique na chave para ligar',
      async acao(c) {
        const ligar = c.pc.getByRole('switch', { name: `Ligar ${MENSAGEM}` })
        await mostrar(c, c.pc.getByRole('heading', { name: MENSAGEM, exact: true }), 1500)
        await c.zoom('pc', ligar, 1.4)
        await c.clicarDestacado(ligar)
        await c.semEspera(() => c.pc.getByRole('switch', { name: `Desligar ${MENSAGEM}` }).waitFor())
        await c.pausa(800)
      },
    },
    {
      fala: 'Em Horas antes, escolha quando ela sai: 24 quer dizer um dia antes da consulta.',
      legenda: 'Horas antes: quando a mensagem sai',
      async acao(c) {
        const horas = c.pc.locator('#cfg-confirmation')
        await c.zoom('pc', horas, ZOOM)
        await mostrar(c, horas, 2500)
      },
    },
    {
      fala: 'O texto já vem pronto, e você pode mudar. A Prévia mostra como o paciente recebe.',
      legenda: 'A Prévia mostra como o paciente recebe',
      async acao(c) {
        await c.zoom('pc', c.pc.locator('#tpl-confirmation'), 1.4)
        await mostrar(c, c.pc.locator('#tpl-confirmation'), 1200)
        const previa = cartao(c).getByText('Prévia', { exact: true }).locator('xpath=../div[2]')
        await c.zoom('pc', previa, 1.5)
        await mostrar(c, previa, 2200)
      },
    },
    {
      fala: 'Se mudar as horas ou o texto, clique em Salvar.',
      legenda: 'Mudou algo? Clique em Salvar',
      async acao(c) {
        const salvar = cartao(c).getByRole('button', { name: 'Salvar', exact: true })
        await c.zoom('pc', salvar, 1.5)
        await c.clicarDestacado(salvar)
        await c.semEspera(() => c.pc.getByText('Alterações salvas.').waitFor())
        await c.pausa(800)
        await c.zoom('pc', null)
      },
    },
    {
      fala: 'Faça o mesmo com as outras que quiser usar: lembrete de consulta, retorno, aniversário e cobrança.',
      legenda: 'Ligue também: lembrete, retorno, aniversário e cobrança',
      async acao(c) {
        for (const nome of ['Lembrete de consulta', 'Retorno semestral', 'Aniversariantes']) {
          await mostrar(c, c.pc.getByRole('heading', { name: nome, exact: true }), 700)
        }
      },
    },
    {
      fala: 'Ficou com dúvida? Consulte a Ajuda, no menu do sistema.',
      legenda: '',
      acao: async () => {},
    },
  ],
}
