// Grava um roteiro num modo (deitado/em pé): palco com o app em iframes, screencast quadro a quadro
// e montagem com voz e trilha. O mp4 só é escrito no fim; em erro nada fica pela metade.

import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright'
import CONFIG from './config.mjs'
import { htmlPalco, zoomTransform, ALVO_ZOOM, inteiroNaJanela } from './palco.mjs'
import { listaConcat, atrasosFalas, filtroMontagem, aplicarCortes } from './tempo.mjs'
import { falar, garantirTrilha, FFMPEG } from './audio.mjs'
import { verificarLogin } from '../manual/util.mjs'

/**
 * Fala com outra voz (ex.: o dentista). Gerar a voz sem cache leva segundos: esse tempo sai do
 * vídeo (semEspera), e a fala entra quando a geração termina.
 */
export function criarFalaExtra({ falar, agora, T0, pausa, semEspera, falasExtras, dirVoz }) {
  return async (texto, voz) => {
    const f = await semEspera(() => falar(texto, { dirCache: dirVoz, voz }), { manter: 0 })
    falasExtras.push({ t: agora() - T0(), arquivo: f.arquivo })
    await pausa(f.segundos * 1000 + 200)
    return f.segundos
  }
}

/** "Agenda › Nova consulta": onde a pessoa está no sistema (alto da tela, Série B). */
export const textoCaminho = (partes) => partes.join(' › ')

/** Posição do contorno de destaque em volta de um elemento (coordenadas do palco). */
export function caixaRealce(b, folga = 6) {
  return { left: b.x - folga, top: b.y - folga, width: b.width + 2 * folga, height: b.height + 2 * folga }
}

export const DIMENSOES = { deitado: [1920, 1080], 'em-pe': [1080, 1920] }
const ESPERA = 60_000
const CONTEXTO = { locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: 'light' }
const agora = () => Date.now() / 1000

// Avisos que o usuário dispensa uma vez, cursor de texto, indicador do Next e barras de rolagem: fora do vídeo.
function limparTela() {
  try { localStorage.setItem('aviso-ia-incluida-visto', '1') } catch {}
  const st = document.createElement('style')
  st.textContent = '*{caret-color:transparent!important} nextjs-portal{display:none!important} ::-webkit-scrollbar{display:none}'
  document.addEventListener('DOMContentLoaded', () => document.head.appendChild(st))
}

async function entrar(browser, { url, email, senha }) {
  const ctx = await browser.newContext(CONTEXTO)
  const page = await ctx.newPage()
  await page.goto(`${url}/login`, { timeout: ESPERA })
  await page.locator('input[type=email]').fill(email)
  await page.locator('input[type=password]').fill(senha)
  await page.locator('button[type=submit]').click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: ESPERA }).catch(() => {})
  verificarLogin(page.url())
  const sessao = await ctx.storageState()
  await ctx.close()
  return sessao
}

/** Ajudantes que cada cena recebe como `c`. */
function ajudantes(page, falasExtras, dirVoz, T0, modo, serie) {
  const pausa = (ms) => page.waitForTimeout(ms)
  const apagarRealce = () => page.evaluate(() => document.querySelectorAll('.realce').forEach((e) => e.remove()))
  /** Destaca o campo, aponta e troca o valor. O contorno acompanha: a janela pode mudar de tamanho com a troca. */
  async function trocarValor(loc, trocar) {
    await c.destacar(loc)
    await c.apontar(loc)
    await pausa(400)
    await trocar()
    for (let n = 0; n < 13; n++) {
      const b = await loc.boundingBox()
      if (b) await page.evaluate((k) => {
        const el = document.querySelector('.realce')
        if (el) for (const p of ['left', 'top', 'width', 'height']) el.style[p] = `${k[p]}px`
      }, caixaRealce(b))
      await pausa(100)
    }
    await apagarRealce()
  }
  const c = {
    page,
    modo,
    pc: page.frameLocator('#fpc'),
    cel: page.frameLocator('#fcel'),
    pausa,
    legenda: (texto, { citacao = false } = {}) => page.evaluate(([t, cit]) => {
      const l = document.getElementById('leg')
      l.classList.remove('on')
      if (!t) return
      setTimeout(() => { l.textContent = t; l.classList.toggle('citacao', cit); l.classList.add('on') }, 250)
    }, [texto ?? null, citacao]),
    foco: (qual) => page.evaluate((q) => {
      document.getElementById('pc')?.classList.toggle('apagado', q === 'cel')
      document.getElementById('cel')?.classList.toggle('apagado', q === 'pc')
    }, qual),
    async apontar(loc, { toque = false } = {}) {
      await loc.scrollIntoViewIfNeeded()
      const b = await loc.boundingBox()
      if (!b) throw new Error('elemento sem posição na tela')
      const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2
      await page.evaluate(([x, y, t]) => {
        const k = document.getElementById('cursor')
        k.classList.toggle('toque', t); k.style.opacity = 1
        k.style.transform = `translate(${x}px,${y}px)`
      }, [x, y, toque])
      await pausa(800)
      return { x, y }
    },
    async clicar(loc, opcoes = {}) {
      const { x, y } = await c.apontar(loc, opcoes)
      await page.evaluate(([x, y]) => {
        const o = document.createElement('div'); o.className = 'onda'; o.style.left = `${x}px`; o.style.top = `${y}px`
        document.body.appendChild(o); setTimeout(() => o.remove(), 700)
      }, [x, y])
      await loc.click()
    },
    /** Escreve onde a pessoa está: c.caminho(['Agenda', 'Nova consulta']). Só na Série B. */
    caminho: (partes) => page.evaluate((t) => { document.getElementById('caminho').textContent = t }, textoCaminho(partes)),
    apagarRealce,
    /** Contorna o elemento; devolve a função que apaga. O zoom e o fim da cena também apagam. */
    async destacar(loc) {
      await loc.scrollIntoViewIfNeeded()
      const b = await loc.boundingBox()
      if (!b) throw new Error('destacar: elemento sem posição na tela')
      await apagarRealce()
      await page.evaluate((k) => {
        const el = document.createElement('div')
        el.className = 'realce'
        for (const p of ['left', 'top', 'width', 'height']) el.style[p] = `${k[p]}px`
        document.body.appendChild(el)
      }, caixaRealce(b))
      return apagarRealce
    },
    async clicarDestacado(loc) {
      const apagar = await c.destacar(loc)
      await pausa(700)
      await c.clicar(loc)
      await apagar()
    },
    async digitar(loc, texto, { atraso = serie === 'B' ? 80 : 50, toque = false } = {}) {
      await c.clicar(loc, { toque })
      await loc.pressSequentially(texto, { delay: atraso })
    },
    /** Clica num ponto do palco (ex.: horário vazio da agenda, que não é um elemento só). */
    async clicarEm({ x, y }) {
      await page.evaluate(([x, y]) => {
        const k = document.getElementById('cursor')
        k.classList.remove('toque'); k.style.opacity = 1; k.style.transform = `translate(${x}px,${y}px)`
      }, [x, y])
      await page.mouse.move(x, y, { steps: 12 })
      await pausa(1000)
      await page.mouse.click(x, y)
    },
    /** Escolhe numa lista (select). A lista aberta é do sistema operacional e não sai no vídeo: destaca e troca. */
    escolher: (loc, opcao) => trocarValor(loc, () => loc.selectOption(opcao)),
    /** Preenche um campo de data ('AAAA-MM-DD'). O calendário do navegador também não sai no vídeo. */
    preencherData: (loc, ymd) => trocarValor(loc, () => loc.fill(ymd)),
    esconderCursor: () => page.evaluate(() => { document.getElementById('cursor').style.opacity = 0 }),
    recarregar: (qual) => page.evaluate((q) => { const f = document.getElementById(q === 'pc' ? 'fpc' : 'fcel'); f.src = f.src }, qual),
    /**
     * Aproxima a câmera: leva o centro de `loc` (dentro do aparelho `qual`) para o centro da cena, com escala S.
     * `loc` null volta ao enquadramento normal.
     */
    async zoom(qual, loc, S = 1.8) {
      await apagarRealce()
      const estado = await page.evaluate((id) => {
        const d = document.getElementById(id).dataset
        return { x: +d.x, y: +d.y, s: +d.s, tx: +(d.tx ?? 0), ty: +(d.ty ?? 0), S: +(d.cs ?? d.s) }
      }, qual)
      let z = { tx: 0, ty: 0, S: estado.s }
      if (loc) {
        await loc.scrollIntoViewIfNeeded()
        // Cortado pela janela do aparelho? Centraliza (a câmera só mostra o que o aparelho mostra).
        const v = await loc.evaluate((el) => {
          const r = el.getBoundingClientRect()
          return { top: r.top, bottom: r.bottom, altura: window.innerHeight }
        })
        if (!inteiroNaJanela(v, v.altura)) {
          await loc.evaluate((el) => el.scrollIntoView({ block: 'center' }))
          await pausa(300)
        }
        const b = await loc.boundingBox()
        if (!b) throw new Error('zoom: elemento sem posição na tela')
        z = zoomTransform({
          pos: { x: estado.x, y: estado.y }, atual: { tx: estado.tx, ty: estado.ty, S: estado.S },
          P: { x: b.x + b.width / 2, y: b.y + b.height / 2 }, alvo: ALVO_ZOOM[modo], S,
        })
      }
      await page.evaluate(([id, z]) => {
        const el = document.getElementById(id)
        Object.assign(el.dataset, { tx: z.tx, ty: z.ty, cs: z.S })
        el.style.transform = `translate(${z.tx}px,${z.ty}px) scale(${z.S})`
        // Ampliado fica na frente do outro aparelho; no enquadramento normal volta à ordem do palco.
        el.style.zIndex = z.S > +el.dataset.s ? '20' : ''
      }, [qual, z])
      await pausa(1000)
    },
    /** Espera a narração da cena atual terminar (para outra voz não falar por cima). */
    async esperarFala() {
      const resta = c.fimNarracao + c.cortadoDesde(c.inicioCena) - agora()
      if (resta > 0) await pausa(resta * 1000 + 300)
    },
    fimNarracao: 0,
    inicioCena: 0,
    /**
     * Roda `fn` (ex.: esperar o servidor) e tira a espera do vídeo, deixando só os primeiros
     * `manter` segundos, para se ver que algo aconteceu.
     */
    cortes: [],
    async semEspera(fn, { manter = 0.4 } = {}) {
      const ini = agora() + manter
      const r = await fn()
      const fim = agora()
      if (fim > ini) c.cortes.push({ ini, fim })
      return r
    },
    cortadoDesde: (t) => c.cortes.filter((k) => k.ini >= t).reduce((s, k) => s + k.fim - k.ini, 0),
    /** Fala com outra voz (ex.: o dentista), dentro da cena; espera a fala terminar. */
    falaExtra: (texto, voz) => falaExtra(texto, voz),
  }
  const falaExtra = criarFalaExtra({ falar, agora, T0, pausa, semEspera: (fn, o) => c.semEspera(fn, o), falasExtras, dirVoz })
  return c
}

/**
 * Grava `roteiro` em `modo`. opts: { url, email, senha, db, clinicId, env, dirSaida, dirCache }.
 * Devolve o caminho do mp4.
 */
export async function gravar(roteiro, modo, opts) {
  const [W, H] = DIMENSOES[modo]
  const serie = roteiro.serie ?? 'A'
  const dirVoz = path.join(opts.dirCache, 'voz')
  const tmp = path.join(opts.dirSaida, `.tmp-${roteiro.id}-${modo}`)
  fs.rmSync(tmp, { recursive: true, force: true })
  fs.mkdirSync(path.join(tmp, 'q'), { recursive: true })
  let cenaAtual = 'preparo'
  let browser, paginaAberta
  try {
    const dados = roteiro.preparar ? await roteiro.preparar(opts.db, opts.clinicId, opts.env) : {}
    const falas = []
    for (const [n, cena] of roteiro.cenas.entries()) {
      cenaAtual = n
      falas.push(await falar(cena.fala, { dirCache: dirVoz }))
    }
    const trilha = await garantirTrilha(path.join(opts.dirCache, 'musica'))

    cenaAtual = 'abertura do navegador'
    // --lang: os campos de data nativos seguem o idioma do navegador, não o `locale` da página.
    browser = await chromium.launch({ args: ['--lang=pt-BR', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
    const sessao = await entrar(browser, opts)
    const ctx = await browser.newContext({ ...CONTEXTO, viewport: { width: W, height: H }, storageState: sessao })
    ctx.setDefaultTimeout(ESPERA)
    await ctx.addInitScript(limparTela)
    if (roteiro.simular) await roteiro.simular(ctx, dados)
    const page = await ctx.newPage()
    paginaAberta = page
    const html = htmlPalco({
      modo, titulo: roteiro.titulo, subtitulo: roteiro.subtitulo, demonstrativa: roteiro.demonstrativa,
      aparelhos: roteiro.aparelhos(dados), config: CONFIG, serie, ...(roteiro.palco ?? {}),
    })
    await page.route(`${opts.url}/__palco`, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }))
    await page.goto(`${opts.url}/__palco`, { timeout: ESPERA })
    await page.waitForLoadState('networkidle', { timeout: ESPERA }).catch(() => {})

    let T0v = 0
    const falasExtras = []
    const c = ajudantes(page, falasExtras, dirVoz, () => T0v, modo, serie)
    if (roteiro.pronto) await roteiro.pronto(c, dados)
    await page.evaluate(() => document.fonts.ready)
    await c.pausa(1500)

    // Gravação
    cenaAtual = 'gravação'
    const cdp = await ctx.newCDPSession(page)
    const quadros = []
    cdp.on('Page.screencastFrame', (f) => {
      const nome = `q/${String(quadros.length).padStart(5, '0')}.jpg`
      fs.writeFileSync(path.join(tmp, nome), Buffer.from(f.data, 'base64'))
      quadros.push({ arq: nome, t: f.metadata.timestamp })
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
    })
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H })
    const T0 = agora()
    T0v = T0
    const marcas = []
    const ultima = roteiro.cenas.length - 1
    for (const [n, cena] of roteiro.cenas.entries()) {
      cenaAtual = n
      if (n === ultima) {
        await c.esconderCursor(); await c.legenda(null)
        await page.evaluate(() => document.getElementById('fecha').classList.remove('off'))
        await c.pausa(700)
      }
      const ini = agora()
      marcas.push({ t: ini - T0, arquivo: falas[n].arquivo })
      c.fimNarracao = ini + falas[n].segundos
      c.inicioCena = ini
      if (n > 0 && n < ultima && cena.legenda) await c.legenda(cena.legenda)
      await cena.acao(c, dados)
      await c.apagarRealce()
      // O tempo cortado não conta: a cena precisa durar a narração no vídeo montado.
      const resta = ini + falas[n].segundos + 0.5 + c.cortadoDesde(ini) - agora()
      if (resta > 0) await c.pausa(resta * 1000)
      if (n === 0) {
        await page.evaluate(() => document.getElementById('abre').classList.add('off'))
        await c.pausa(500)
      }
    }
    await c.pausa(600)
    const FIM = agora()
    await cdp.send('Page.stopScreencast')
    await browser.close()
    browser = null
    if (!quadros.length) throw new Error('nenhum quadro gravado')

    // Montagem
    cenaAtual = 'montagem'
    // Falas em relógio absoluto, para cortar junto com os quadros.
    const corte = aplicarCortes({
      quadros, fim: FIM, cortes: c.cortes,
      falas: [...marcas, ...falasExtras].map((f) => ({ ...f, t: f.t + T0 })),
    })
    fs.writeFileSync(path.join(tmp, 'lista.txt'), listaConcat(corte.quadros, corte.fim))
    const todas = corte.falas.map((f) => ({ ...f, t: f.t - T0 })).sort((a, b) => a.t - b.t)
    const inicioQuadros = corte.quadros[0].t - T0
    const duracao = Math.round((corte.fim - corte.quadros[0].t) * 100) / 100
    const filtro = filtroMontagem({
      largura: W, altura: H, falas: atrasosFalas(todas, inicioQuadros), duracao, volumeMusica: CONFIG.series[serie].volume,
    })
    const parcial = path.join(tmp, 'saida.mp4')
    execFileSync(FFMPEG, [
      '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'lista.txt'),
      ...todas.flatMap((f) => ['-i', f.arquivo]), '-i', trilha,
      '-filter_complex', filtro, '-map', '[v]', '-map', '[a]',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-c:a', 'aac', '-b:a', '192k',
      '-shortest', '-movflags', '+faststart', parcial,
    ], { stdio: 'pipe' })
    const final = path.join(opts.dirSaida, `${roteiro.id}-${modo}.mp4`)
    fs.renameSync(parcial, final)
    return final
  } catch (e) {
    const onde = typeof cenaAtual === 'number' ? `cena ${cenaAtual}` : cenaAtual
    // Foto da tela no momento da falha, para depurar o roteiro.
    if (paginaAberta) await paginaAberta.screenshot({ path: path.join(opts.dirSaida, `${roteiro.id}-${modo}-erro.png`) }).catch(() => {})
    const msg = e.stderr ? String(e.stderr).trim().split('\n').slice(-3).join(' ') : e.message
    throw new Error(`${roteiro.id} (${modo}), ${onde}: ${msg.split('\n')[0]}`)
  } finally {
    if (browser) await browser.close().catch(() => {})
    fs.rmSync(tmp, { recursive: true, force: true })
  }
}

/** Quadros de conferência a cada `passo` segundos (largura 960). */
export function extrairConferencia(mp4, dirConf, passo = 6) {
  fs.mkdirSync(dirConf, { recursive: true })
  const base = path.basename(mp4, '.mp4')
  for (const f of fs.readdirSync(dirConf)) if (f.startsWith(`${base}-`)) fs.rmSync(path.join(dirConf, f))
  execFileSync(FFMPEG, ['-v', 'error', '-i', mp4, '-vf', `fps=1/${passo},scale=960:-1`, path.join(dirConf, `${base}-%02d.jpg`)])
}
