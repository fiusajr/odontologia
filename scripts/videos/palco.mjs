// HTML do "palco" dos vídeos: moldura de computador e celular com o app em iframes,
// legenda, cartões de abertura/fechamento, cursor e selo de cena demonstrativa.
// Função pura (testada em tests/videos/palco.test.ts).

const DIMENSOES = { deitado: [1920, 1080], 'em-pe': [1080, 1920] }

// Posição/escala de cada aparelho, com os dois na tela ou sozinho.
const LAYOUT = {
  deitado: {
    ambos: { pc: { x: 70, y: 150, s: 0.95 }, cel: { x: 1430, y: 96, s: 0.93 } },
    so: { pc: { x: 306, y: 120, s: 1 }, cel: { x: 766, y: 96, s: 0.93 } },
    leg: 'left:70px;right:70px;bottom:46px;font-size:44px',
    marca: 'top:44px;left:70px',
    selo: 'top:50px;right:70px',
  },
  'em-pe': {
    ambos: { pc: { x: 41, y: 470, s: 0.78 }, cel: { x: 345, y: 1040, s: 0.98 } },
    so: { pc: { x: 41, y: 700, s: 0.78 }, cel: { x: 247, y: 480, s: 1.4 } },
    leg: 'left:50px;right:50px;top:200px;font-size:52px;min-height:190px',
    marca: 'top:70px;left:50px',
    selo: 'top:78px;right:50px',
  },
}

export const LOGO =
  '<svg width="56" height="56" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="10" fill="#E0607E"/>' +
  '<path d="M10.2 10.6c1.9-1.6 4.3-1.5 6.8-.3 2.5-1.2 4.9-1.3 6.8.3 2 1.8 1.8 5 .7 8-1 2.6-1.3 5.6-2.4 6.4-1.3.9-2-1.4-2.6-3.4-.4-1.3-1-2.1-2.5-2.1s-2.1.8-2.5 2.1c-.6 2-1.3 4.3-2.6 3.4-1.1-.8-1.4-3.8-2.4-6.4-1.1-3-1.3-6.2.7-8z" fill="#fff"/></svg>'

/** Ponto do palco para onde o zoom leva o elemento escolhido. */
export const ALVO_ZOOM = { deitado: { x: 960, y: 500 }, 'em-pe': { x: 540, y: 1080 } }

/**
 * Transformação (translate + scale, origem 0 0) que leva o ponto P do palco — hoje sob a transformação
 * `atual` — para `alvo`, com escala S. `pos` é o left/top do aparelho.
 */
export function zoomTransform({ pos, atual, P, alvo, S }) {
  const lx = (P.x - pos.x - atual.tx) / atual.S
  const ly = (P.y - pos.y - atual.ty) / atual.S
  return { tx: alvo.x - pos.x - S * lx, ty: alvo.y - pos.y - S * ly, S }
}

export function escapar(texto) {
  return String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

/** Celular com uma conversa genérica (sem marca de aplicativo); as mensagens entram por `mensagemConversa`. */
function celularConversa(nome, pos) {
  return `<div id="cel" class="dev cel" data-x="${pos.x}" data-y="${pos.y}" data-s="${pos.s}" ` +
    `style="left:${pos.x}px;top:${pos.y}px;transform:translate(0px,0px) scale(${pos.s})">` +
    `<div class="chat"><div class="chat-topo"><div class="chat-av">${LOGO}</div>` +
    `<div><b>${escapar(nome)}</b><small>assistente virtual · online</small></div></div>` +
    `<div id="conversa" class="chat-msgs"></div><div class="chat-campo">Mensagem</div></div></div>`
}

function aparelho(tipo, src, pos) {
  const estilo = `left:${pos.x}px;top:${pos.y}px;transform:translate(0px,0px) scale(${pos.s})`
  const dados = `data-x="${pos.x}" data-y="${pos.y}" data-s="${pos.s}"`
  if (tipo === 'pc') {
    return `<div id="pc" class="dev pc" ${dados} style="${estilo}"><div class="barra"><i></i><i></i><i></i></div>` +
      `<iframe id="fpc" src="${escapar(src)}" width="1280" height="720"></iframe></div>`
  }
  return `<div id="cel" class="dev cel" ${dados} style="${estilo}">` +
    `<iframe id="fcel" src="${escapar(src)}" width="390" height="844"></iframe></div>`
}

/** Miolo do cartão final: a Série A pede demonstração; a Série B manda para a Ajuda. */
function fechamento(serie, config) {
  const e = escapar
  const credito = `<div class="credito">${e(config.credito)}</div>`
  if (serie === 'B') {
    const contato = config.contatoSuporte ? `<div class="contato">${e(config.contatoSuporte)}</div>` : ''
    return `<h1>Dúvidas?</h1><p>Consulte a Ajuda, no menu do sistema</p>${contato}${credito}`
  }
  return `<h1>${e(config.nome)}</h1><p>${e(config.slogan)}</p><div class="cta">Peça uma demonstração</div>` +
    `<div class="contato">${e(config.contato)}</div>${credito}`
}

/**
 * @param {{ modo: 'deitado' | 'em-pe', titulo: string[], subtitulo: string, demonstrativa: boolean,
 *   aparelhos: { pc?: string, cel?: string }, config: Record<string, any>, conversa?: { nome: string } | null,
 *   serie?: string }} opcoes
 */
export function htmlPalco({ modo, titulo, subtitulo, demonstrativa, aparelhos, config, conversa = null, serie = 'A' }) {
  const [W, H] = DIMENSOES[modo]
  const L = LAYOUT[modo]
  const deitado = modo === 'deitado'
  const temCel = Boolean(aparelhos.cel || conversa)
  const ambos = Boolean(aparelhos.pc && temCel)
  const pos = ambos ? L.ambos : L.so
  const devs = [
    aparelhos.pc ? aparelho('pc', aparelhos.pc, pos.pc) : '',
    conversa ? celularConversa(conversa.nome, pos.cel) : aparelhos.cel ? aparelho('cel', aparelhos.cel, pos.cel) : '',
  ].filter(Boolean).join('\n')
  const e = escapar

  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;700;800&family=Instrument+Sans:ital,wght@0,500;0,600;1,500&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
html,body{overflow:clip}
body{width:${W}px;height:${H}px;overflow:clip;font-family:'Instrument Sans',sans-serif;
 background:radial-gradient(1200px 900px at 20% 0%,#24525F 0%,#173B47 45%,#0F2C36 100%);position:relative}
.dev{position:absolute;transform-origin:0 0;transition:opacity .5s,filter .5s,transform .9s cubic-bezier(.45,.05,.25,1)}
.dev.apagado{opacity:.35;filter:saturate(.4)}
.pc{padding:14px 14px 18px;background:#0b1d24;border-radius:22px;box-shadow:0 30px 80px rgba(0,0,0,.45)}
.pc .barra{height:30px;display:flex;gap:8px;align-items:center;padding-left:6px}
.pc .barra i{width:12px;height:12px;border-radius:50%;background:#3a5560;display:block}
.cel{padding:14px;background:#0b1d24;border-radius:58px;box-shadow:0 30px 80px rgba(0,0,0,.5)}
.cel iframe{border-radius:44px}
iframe{border:0;display:block;background:#fff}
.marca{position:absolute;z-index:35;${L.marca};display:flex;align-items:center;gap:16px;color:#fff;font:800 40px 'Bricolage Grotesque'}
.selo{position:absolute;${L.selo};color:#F6F8F8;font:600 24px 'Instrument Sans';padding:10px 20px;border-radius:999px;
 background:rgba(11,29,36,.7);border:2px solid rgba(240,138,162,.7);z-index:40}
.caminho{position:absolute;z-index:35;top:44px;left:290px;height:56px;display:flex;align-items:center;padding:0 26px;border-radius:999px;
 color:#D3E4E9;font:600 28px 'Instrument Sans';background:rgba(11,29,36,.88);transition:opacity .3s}
.caminho:empty{opacity:0}
.realce{position:absolute;z-index:45;border:4px solid #E0607E;border-radius:12px;box-shadow:0 0 0 6px rgba(224,96,126,.25);
 pointer-events:none;animation:entra .25s ease-out}
.leg{position:absolute;${L.leg};display:flex;align-items:center;justify-content:center;text-align:center;
 color:#fff;font-family:'Bricolage Grotesque';font-weight:700;line-height:1.15;padding:26px 40px;border-radius:28px;
 background:rgba(11,29,36,.88);border:2px solid rgba(224,96,126,.6);opacity:0;transform:translateY(16px);transition:all .45s;z-index:30}
.leg.on{opacity:1;transform:none}
.leg.citacao{font-family:'Instrument Sans';font-style:italic;font-weight:500;border-color:#F08AA2;background:rgba(36,82,95,.92)}
.leg.citacao::before{content:'\\201C';font:800 1.6em/0 'Bricolage Grotesque';color:#F08AA2;margin-right:14px;font-style:normal}
.cartao{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;text-align:center;
 color:#fff;background:radial-gradient(1000px 800px at 50% 30%,#24525F,#0F2C36);transition:opacity .6s;padding:80px;z-index:60}
.cartao.off{opacity:0;pointer-events:none}
.cartao .logo{transform:scale(2.2);margin-bottom:40px}
.cartao h1{font:800 ${deitado ? 92 : 104}px/1.02 'Bricolage Grotesque';letter-spacing:-2px}
.cartao h1 em{font-style:normal;color:#F08AA2}
.cartao p{font-size:${deitado ? 40 : 46}px;color:#B7D0D7}
.cartao .cta{font:700 ${deitado ? 48 : 56}px 'Bricolage Grotesque';background:#E0607E;color:#fff;padding:22px 48px;border-radius:999px}
.cartao .contato{font-size:36px;color:#D3E4E9;border:2px dashed #5E8590;padding:10px 26px;border-radius:14px}
.cartao .credito{position:absolute;bottom:${deitado ? 28 : 60}px;font-size:20px;color:#8A989E}
#cursor{position:absolute;left:0;top:0;width:34px;height:34px;z-index:50;pointer-events:none;transition:transform .7s cubic-bezier(.45,.05,.25,1),opacity .3s;opacity:0}
#cursor svg{filter:drop-shadow(0 3px 4px rgba(0,0,0,.4))}
#cursor.toque svg{display:none}
#cursor.toque::after{content:'';position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;background:rgba(224,96,126,.45);border:3px solid #fff}
.onda{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border-radius:50%;border:4px solid #E0607E;z-index:49;animation:onda .6s ease-out forwards;pointer-events:none}
.chat{width:390px;height:844px;border-radius:44px;overflow:hidden;background:#EEF2F2;display:flex;flex-direction:column;font-family:'Instrument Sans'}
.chat-topo{display:flex;align-items:center;gap:12px;padding:52px 18px 14px;background:#173B47;color:#fff}
.chat-topo b{display:block;font-size:17px}.chat-topo small{font-size:13px;color:#B7D0D7}
.chat-av svg{width:40px;height:40px}
.chat-msgs{flex:1;padding:16px 14px;display:flex;flex-direction:column;gap:10px;overflow:hidden;justify-content:flex-end}
.chat-campo{margin:10px 14px 30px;padding:12px 18px;border-radius:999px;background:#fff;color:#8A989E;font-size:15px}
.msg{max-width:86%;padding:12px 16px;border-radius:18px;font-size:19px;line-height:1.35;white-space:pre-line;color:#1B2A33;
 box-shadow:0 1px 1px rgba(0,0,0,.08);animation:entra .35s ease-out}
.msg.clinica{align-self:flex-start;background:#fff;border-bottom-left-radius:6px}
.msg.paciente{align-self:flex-end;background:#D3E4E9;border-bottom-right-radius:6px}
.msg.digitando{color:#8A989E;letter-spacing:3px}
@keyframes entra{from{opacity:0;transform:translateY(10px)}}
@keyframes onda{to{transform:scale(4);opacity:0}}
</style></head><body>
<div class="marca">${LOGO}${e(config.nome)}</div>
${serie === 'B' ? '<div class="caminho" id="caminho"></div>' : ''}
${demonstrativa ? '<div class="selo" id="selo">Cena demonstrativa</div>' : ''}
${devs}
<div class="leg" id="leg"></div>
<div class="cartao" id="abre"><div class="logo">${LOGO}</div>
 <h1>${e(titulo[0])}<br><em>${e(titulo[1])}</em></h1><p>${e(subtitulo)}</p></div>
<div class="cartao off" id="fecha"><div class="logo">${LOGO}</div>
 ${fechamento(serie, config)}</div>
<div id="cursor"><svg width="34" height="34" viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#fff" stroke="#0F2C36" stroke-width="1.6" stroke-linejoin="round"/></svg></div>
</body></html>`
}

/** O elemento (rect da janela do iframe) cabe inteiro na altura visível? Senão o zoom o centraliza antes. */
export function inteiroNaJanela(rect, altura) {
  return rect.top >= 0 && rect.bottom <= altura
}
