// Simulações das cenas demonstrativas (A1–A3): reconhecimento de voz do navegador e respostas da IA.
// Nada aqui chama a OpenAI: as respostas são roteirizadas, no mesmo formato das rotas reais.

/** Evento de resultado final no formato do SpeechRecognition do Chrome (lido em src/lib/voz/escuta.ts). */
export function eventoFala(frase) {
  return { resultIndex: 0, results: [{ isFinal: true, 0: { transcript: frase }, length: 1 }] }
}

/** Devolve as respostas na ordem; depois da última, repete a última. */
export function filaRespostas(lista) {
  let i = 0
  return () => (lista.length ? lista[Math.min(i++, lista.length - 1)] : undefined)
}

/** Resposta de /api/ia/conexao com IA conectada pela franquia do plano e Ok Dental ligado. */
export const CONEXAO_SIMULADA = {
  conectado: true, chavePropria: false, last4: null, modelTier: 'padrao',
  usoMes: { estimatedUsd: 0 }, vozComando: true,
  franquia: { incluida: true, percentual: 20, evolucoesRestantes: 400, esgotada: false, agenteParado: false },
}

/** Troca o reconhecimento de voz do navegador por um que só "ouve" o que `dizer` entregar. */
export async function instalarFalaFalsa(ctx) {
  await ctx.addInitScript(() => {
    class FalaFalsa {
      constructor() { this.lang = 'pt-BR'; this.continuous = true; this.interimResults = false; this.ouvindo = false }
      start() { this.ouvindo = true; window.__falaFalsa = this }
      // Nunca termina sozinha: sessões curtas contam como falha na escuta do Ok Dental.
      stop() { this.encerrar() }
      abort() { this.encerrar() }
      encerrar() {
        if (!this.ouvindo) return
        this.ouvindo = false
        if (window.__falaFalsa === this) window.__falaFalsa = null
        setTimeout(() => this.onend?.(), 0)
      }
    }
    window.SpeechRecognition = FalaFalsa
    window.webkitSpeechRecognition = FalaFalsa
  })
}

/** Entrega `frase` ao reconhecimento que estiver ouvindo (em qualquer iframe). */
export async function dizer(page, frase) {
  const evento = eventoFala(frase)
  for (const frame of page.frames()) {
    const ouviu = await frame.evaluate((e) => {
      const r = window.__falaFalsa
      if (!r?.ouvindo || !r.onresult) return false
      r.onresult(e)
      return true
    }, evento).catch(() => false)
    if (ouviu) return
  }
  throw new Error(`ninguém estava ouvindo para "${frase}"`)
}

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) })

/**
 * Respostas roteirizadas das rotas de IA (valem para todas as páginas e iframes do contexto).
 * respostas: { conexao?, comando?: object[], transcrever?: string[], organizar?, anamnese? }.
 * Rota sem resposta configurada segue para o servidor (exceto conexao, que sempre é simulada).
 */
export async function simularIA(ctx, respostas = {}) {
  await ctx.route('**/api/ia/conexao', (r) => json(r, respostas.conexao ?? CONEXAO_SIMULADA))
  const rotas = [
    ['**/api/ia/comando', respostas.comando],
    ['**/api/ia/transcrever', respostas.transcrever?.map((texto) => ({ texto }))],
    ['**/api/ia/evolucao/organizar', respostas.organizar && [respostas.organizar]],
    ['**/api/ia/anamnese/preencher', respostas.anamnese && [respostas.anamnese]],
  ]
  for (const [padrao, lista] of rotas) {
    if (!lista?.length) continue
    const proxima = filaRespostas(lista)
    await ctx.route(padrao, (r) => (r.request().method() === 'POST' ? json(r, proxima()) : r.continue()))
  }
}

/** Monta a resposta de /api/ia/evolucao/organizar no formato real (texto montado das seções). */
export function respostaOrganizar(secoes) {
  const TITULOS = [['motivo', 'Motivo'], ['procedimentos', 'Procedimentos realizados'], ['observacoes', 'Observações'], ['proximos_passos', 'Próximos passos']]
  const texto = TITULOS.filter(([k]) => secoes[k]?.trim()).map(([k, t]) => `${t}\n${secoes[k].trim()}`).join('\n\n')
  return { texto, secoes, sugestoes: [] }
}

/**
 * Acrescenta uma mensagem à conversa do celular do palco (#conversa). `digitando` (ms) mostra
 * "digitando…" antes de a mensagem aparecer.
 */
export async function mensagemConversa(page, { de, texto, digitando = 0 }) {
  if (digitando) {
    await page.evaluate(() => {
      const b = document.createElement('div')
      b.className = 'msg clinica digitando'; b.id = 'digitando'; b.textContent = '• • •'
      document.getElementById('conversa').appendChild(b)
    })
    await page.waitForTimeout(digitando)
  }
  await page.evaluate(([de, texto]) => {
    document.getElementById('digitando')?.remove()
    const b = document.createElement('div')
    b.className = `msg ${de}`; b.textContent = texto
    document.getElementById('conversa').appendChild(b)
  }, [de, texto])
  await page.waitForTimeout(400)
}

/** Resposta de /api/agenda/bloqueios/[id]/avisar com todos os pacientes avisados. */
export const respostaAviso = ({ consultaIds }) => ({ resultados: consultaIds.map((id) => ({ id, ok: true })) })

/**
 * O servidor cria o link do orçamento de verdade, mas sem WhatsApp responde "sent: false".
 * Só esse caso vira "enviado"; qualquer outro aviso ou erro aparece no vídeo como é.
 */
export function respostaEnvioOrcamento(resposta) {
  if (resposta?.sent !== false || !resposta.warning?.startsWith('WhatsApp desconectado')) return resposta
  const enviado = { ...resposta, sent: true }
  delete enviado.warning
  return enviado
}

/**
 * WhatsApp da clínica "conectado", sem enviar nada: a conexão e os envios são respondidos no navegador.
 * O roteiro também chama exigirSemWhatsApp no preparo, porque o envio do orçamento passa pelo servidor.
 * Com `conectado: false`, começa desconectado até o roteiro chamar `conectar()`.
 */
export async function simularWhatsApp(ctx, { conectado = true } = {}) {
  let ligado = conectado
  await ctx.route('**/api/whatsapp/status', (r) =>
    json(r, { status: ligado ? 'connected' : 'disconnected', phone: null, everConnected: ligado }))
  await ctx.route('**/api/whatsapp/connect', (r) => json(r, { status: ligado ? 'connected' : 'connecting', qrCode: null }))
  await ctx.route('**/api/whatsapp/disconnect', (r) => json(r, { status: 'disconnected' }))
  await ctx.route('**/api/messages/send', (r) => json(r, { ok: true }))
  await ctx.route('**/api/messages/*/retry', (r) => json(r, { ok: true }))
  await ctx.route('**/api/agenda/bloqueios/*/avisar', (r) => json(r, respostaAviso(r.request().postDataJSON())))
  await ctx.route('**/api/orcamentos/*/enviar', async (r) => {
    const resposta = await r.fetch()
    return json(r, respostaEnvioOrcamento(await resposta.json()), resposta.status())
  })
  return { conectar() { ligado = true } }
}
