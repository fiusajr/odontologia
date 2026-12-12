# Vídeos de demonstração (Série A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um comando (`npm run videos [id...]`) que grava, com a Clínica Demonstração, os 8 vídeos de diferenciais da Série A em versão deitada e em pé, com legenda, voz por IA, música e cartão final.

**Architecture:** Motor em `scripts/videos/` reaproveita o protótipo aprovado (`C:\Users\Marcos\AppData\Local\Temp\claude\s\137495166022\scratchpad\video\gravar.mjs`): um "palco" HTML servido por `page.route` na mesma origem do app, com iframes de computador e celular; gravação por CDP screencast; montagem com ffmpeg. Cada vídeo é um roteiro declarativo em `scripts/videos/roteiros/`. Funções puras (tempos, filtro ffmpeg, HTML do palco, validação de roteiros) têm testes Vitest; a gravação é validada assistindo.

**Tech Stack:** Node 24 (ESM `.mjs`), Playwright (já no projeto), `ffmpeg-static`, `msedge-tts`, `@supabase/supabase-js`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-11-videos-demonstracao-design.md`

## Global Constraints

- Trabalhar só no worktree `c:\Workspace\odontologia-videos` (branch `feat/videos-demonstracao`); **nunca trocar de branch na pasta principal**.
- Gravar contra servidor de produção local: `npx next build` + `npx next start -p 3000`. Nunca `npm run dev` (Turbopack deixou 1.166 postcss órfãos). Antes de `next build`, apagar `.next/dev` se existir.
- Banco = homologação via `.env.local`; tocar **apenas** na clínica "Clínica Demonstração" (login `demo@manual.local`). Nada de dado real.
- Saída: 1920×1080 ("deitado") e 1080×1920 ("em-pe"), 30 fps, H.264 CRF 18 preset slow, `yuv420p`, AAC 192k, `+faststart`. Arquivos `videos/<id>-deitado.mp4` e `videos/<id>-em-pe.mp4`; `videos/` no `.gitignore`.
- Voz: `msedge-tts`, `pt-BR-FranciscaNeural`, rate `+5%`; uma fala por cena; cena dura ≥ fala + 0,5 s; cache por texto em `videos/.cache/voz/`.
- Música: `Wholesome.mp3` de `https://incompetech.com/music/royalty-free/mp3-royaltyfree/Wholesome.mp3`, cache em `videos/.cache/musica/`; volume 0.50; fade-in 1,5 s; fade-out 3 s no fim; `sidechaincompress=threshold=0.02:ratio=6:attack=80:release=700`; `alimiter=limit=0.95`.
- Cartão final: logo, nome, slogan, botão "Peça uma demonstração", contato (hoje `[ contato a definir ]`), crédito `Música: Wholesome — Kevin MacLeod (incompetech.com), CC BY 4.0`. Tudo vindo de `scripts/videos/config.mjs`.
- Selo "Cena demonstrativa" fixo no canto durante todo o vídeo em A1, A2, A3 (roteiros com `demonstrativa: true`); ausente nos demais.
- Visual: fundo `radial-gradient` `#24525F`→`#173B47`→`#0F2C36`; rosa `#E0607E` (destaques `#F08AA2`); fontes Bricolage Grotesque (títulos) e Instrument Sans (texto) via Google Fonts; legenda 44 px (deitado) / 52 px (em pé).
- Nenhum envio externo durante a gravação (Asaas, WhatsApp, OpenAI). IA só por respostas simuladas (`page.route`).
- Nenhuma mudança em telas/código do app (`src/`). Só `scripts/videos/`, `tests/videos/`, `package.json`, `.gitignore`, README.
- Não usar logotipo nem visual do WhatsApp oficial (bolhas genéricas).
- Fala e legenda descrevem só comportamento real do sistema.
- Vitest no Windows: rodar de `C:/` maiúsculo (`cd C:/Workspace/odontologia-videos`).
- **Ponto de parada:** ao fim de cada tarefa que produz um vídeo (Tarefas 4–11), parar e pedir ao dono que assista e aprove antes da próxima.

## Review Focus

1. Ação da cena mais longa que a fala (ex.: tela lenta) → a fala seguinte nunca sobrepõe a anterior nem fica com atraso negativo. Teste em Tarefa 1 (`atrasosFalas`).
2. Um roteiro quebra no meio (seletor mudou) → nenhum `.mp4` parcial é escrito; o erro cita roteiro, modo e número da cena; os demais roteiros continuam e o resumo final lista a falha. Teste em Tarefa 4 (`resumirExecucao`) + verificação manual.
3. Rodar duas vezes seguidas um roteiro que altera dados (assinar orçamento, finalizar atendimento) → o runner roda `npm run demo` antes de cada passada (deitado e em pé) desses roteiros. Teste em Tarefa 4 (`planoExecucao`).
4. Legenda/título com aspas, `<`, `&` ou acento quebra o HTML do palco → tudo escapado. Teste em Tarefa 3.
5. Sem internet para a voz com cache já existente → reusa o cache sem rede; sem cache → erro claro "não consegui gerar a voz da cena N". Teste em Tarefa 2 (gerador injetado).

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `scripts/videos/config.mjs` | nome, slogan, contato, crédito, voz, trilha (url/volume) |
| `scripts/videos/tempo.mjs` | puras: lista de quadros, atrasos das falas, filtro ffmpeg |
| `scripts/videos/audio.mjs` | voz com cache, duração de áudio, download da trilha |
| `scripts/videos/palco.mjs` | pura: HTML do palco (layouts deitado/em pé, cartões, selo, cursor) |
| `scripts/videos/motor.mjs` | grava um roteiro num modo: login, palco, screencast, ajudantes de cena, montagem |
| `scripts/videos/simulacoes.mjs` | fala falsa (SpeechRecognition), rotas de IA simuladas, conversa no celular do palco |
| `scripts/videos/preparar.mjs` | preparos de dados por roteiro na clínica demo (service key) |
| `scripts/videos/execucao.mjs` | puras: plano de execução (quais passadas, quando resetar demo), resumo |
| `scripts/videos/rodar.mjs` | CLI `npm run videos` |
| `scripts/videos/roteiros/*.mjs` | um roteiro por vídeo |
| `tests/videos/*.test.ts` | testes das partes puras e validação dos roteiros |

---

### Task 1: Base — dependências, config e cálculos de tempo/montagem

**Files:**
- Modify: `package.json` (devDependencies `ffmpeg-static`, `msedge-tts`; script `"videos": "node --env-file=.env.local scripts/videos/rodar.mjs"`), `.gitignore` (linha `/videos/`)
- Create: `scripts/videos/config.mjs`, `scripts/videos/tempo.mjs`
- Test: `tests/videos/tempo.test.ts`

**Interfaces:**
- Produces:
  - `CONFIG` (default export de `config.mjs`): `{ nome: 'Dental', slogan: 'Gestão odontológica com inteligência', contato: '[ contato a definir ]', credito: 'Música: Wholesome — Kevin MacLeod (incompetech.com), CC BY 4.0', voz: { nome: 'pt-BR-FranciscaNeural', taxa: '+5%' }, trilha: { url: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Wholesome.mp3', arquivo: 'Wholesome.mp3', volume: 0.5 } }`
  - `listaConcat(quadros: {arq: string, t: number}[], fim: number): string` — formato concat do ffmpeg: `file '<arq>'\nduration <s com 4 casas>` por quadro (duração = próximo.t − t, mínimo 0.001; último usa `fim`), e repete o último `file` no final.
  - `atrasosFalas(cenas: {t: number}[], inicioQuadros: number): number[]` — ms inteiros, `max(0, round((t − inicioQuadros)·1000))`.
  - `filtroMontagem({ largura, altura, falas: number[] /*ms*/, duracao: number, volumeMusica: number }): string` — entradas: `0:v` quadros, `1..n` falas, `n+1` trilha. Rótulos de saída `[v]` e `[a]`. Vídeo `fps=30,scale=L:A,format=yuv420p`; falas com `adelay=<ms>:all=1` + `amix=inputs=n:normalize=0`; trilha `atrim=0:<duracao>,asetpts=N/SR/TB,volume=<v>,afade=t=in:d=1.5,afade=t=out:st=<duracao−3>:d=3`, comprimida pela voz (`sidechaincompress=threshold=0.02:ratio=6:attack=80:release=700`), somada (`amix=inputs=2:normalize=0`) e `alimiter=limit=0.95`.

- [ ] **Step 1: Install deps and ignore output**

Run: `cd C:/Workspace/odontologia-videos && npm i -D ffmpeg-static msedge-tts` ; add `/videos/` to `.gitignore`; add the `videos` script.
Expected: `node -e "console.log(require('ffmpeg-static'))"` prints an existing `ffmpeg.exe` path.

- [ ] **Step 2: Write failing tests** in `tests/videos/tempo.test.ts`

```ts
import { listaConcat, atrasosFalas, filtroMontagem } from '../../scripts/videos/tempo.mjs'

test('listaConcat usa a diferença entre quadros e o fim para o último', () => {
  const s = listaConcat([{ arq: 'q/0.jpg', t: 10 }, { arq: 'q/1.jpg', t: 10.5 }], 12)
  expect(s).toBe("file 'q/0.jpg'\nduration 0.5000\nfile 'q/1.jpg'\nduration 1.5000\nfile 'q/1.jpg'\n")
})
test('listaConcat nunca gera duração zero', () => {
  expect(listaConcat([{ arq: 'a', t: 1 }, { arq: 'b', t: 1 }], 1)).toContain('duration 0.0010')
})
test('atrasosFalas nunca é negativo (bug do protótipo: -14 ms)', () => {
  expect(atrasosFalas([{ t: 0 }, { t: 8.3 }], 0.014)).toEqual([0, 8286])
})
test('atrasosFalas preserva a ordem quando a ação passa da fala', () => {
  const a = atrasosFalas([{ t: 0 }, { t: 5 }, { t: 30 }], 0)
  expect(a).toEqual([...a].sort((x, y) => x - y))
})
test('filtroMontagem liga falas, trilha e vídeo', () => {
  const f = filtroMontagem({ largura: 1920, altura: 1080, falas: [0, 8000], duracao: 42.69, volumeMusica: 0.5 })
  expect(f).toContain('[0:v]fps=30,scale=1920:1080,format=yuv420p[v]')
  expect(f).toContain('[1:a]adelay=0:all=1')
  expect(f).toContain('[2:a]adelay=8000:all=1')
  expect(f).toContain('amix=inputs=2:normalize=0')
  expect(f).toContain('[3:a]atrim=0:42.69')
  expect(f).toContain('volume=0.5')
  expect(f).toContain('afade=t=out:st=39.69:d=3')
  expect(f).toContain('sidechaincompress=threshold=0.02:ratio=6:attack=80:release=700')
  expect(f).toMatch(/alimiter=limit=0\.95\[a\]$/)
})
```

- [ ] **Step 3: Run and see it fail**

Run: `npx vitest run tests/videos/tempo.test.ts` — Expected: FAIL (module not found).

- [ ] **Step 4: Implement `config.mjs` and `tempo.mjs`** with the signatures above (falas: fan-out da voz com `asplit` para usar como sidechain e na soma final).

- [ ] **Step 5: Run tests** — Expected: PASS.

- [ ] **Step 6: Commit** — `git commit -m "feat(videos): base, config e cálculos de montagem"`

---

### Task 2: Áudio — voz com cache e trilha

**Files:**
- Create: `scripts/videos/audio.mjs`
- Test: `tests/videos/audio.test.ts`

**Interfaces:**
- Consumes: `CONFIG` (Task 1).
- Produces:
  - `chaveFala(texto: string, voz: {nome, taxa}): string` — sha1 hex de `nome|taxa|texto`.
  - `falar(texto: string, { dirCache: string, voz, gerar?: (texto, voz, destino) => Promise<void> }): Promise<{ arquivo: string, segundos: number }>` — usa `<dirCache>/<chave>.mp3` se existir; senão chama `gerar` (padrão: `msedge-tts`, formato MP3 24 kHz mono) e grava lá. Falha de geração → `Error` com a mensagem `não consegui gerar a voz: "<primeiras 40 letras>…"`.
  - `duracaoAudio(arquivo: string): number` — segundos, lendo `Duration:` do stderr de `ffmpeg -i`.
  - `garantirTrilha(dirCache: string): Promise<string>` — baixa `CONFIG.trilha.url` se faltar, devolve o caminho.

- [ ] **Step 1: Write failing tests**

```ts
test('chaveFala muda com o texto e com a voz', ...)          // 3 chaves distintas
test('falar reaproveita o cache sem chamar o gerador', ...)   // pré-cria <chave>.mp3 copiando um mp3 de fixture; gerar = vi.fn(); expect(gerar).not.toHaveBeenCalled()
test('falar gera quando não há cache', ...)                   // gerar copia a fixture para destino; arquivo existe; segundos > 0
test('falar sem rede e sem cache dá erro claro', ...)         // gerar rejeita; await expect(...).rejects.toThrow('não consegui gerar a voz')
```
Fixture: gerar em `beforeAll` 1 s de silêncio com `ffmpeg -f lavfi -i anullsrc=r=24000:cl=mono -t 1 <tmp>/um.mp3`.

- [ ] **Step 2: Run** `npx vitest run tests/videos/audio.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `audio.mjs`.
- [ ] **Step 4: Run** — Expected: PASS. Smoke: `node -e` calling `falar('Teste de voz.', ...)` with the real generator writes an mp3 ≈1 s.
- [ ] **Step 5: Commit** — `feat(videos): voz com cache e trilha`

---

### Task 3: Palco — HTML de moldura, legendas e cartões

**Files:**
- Create: `scripts/videos/palco.mjs`
- Test: `tests/videos/palco.test.ts`

**Interfaces:**
- Consumes: `CONFIG`.
- Produces: `htmlPalco({ modo: 'deitado'|'em-pe', titulo: [string, string], subtitulo: string, demonstrativa: boolean, aparelhos: { pc?: string, cel?: string }, config }): string`.
  - Elementos com ids fixos usados pelo motor: `#pc`, `#fpc` (iframe 1280×720), `#cel`, `#fcel` (iframe 390×844), `#leg` (aceita a classe `citacao`: aspas grandes e texto em itálico, para frases do dentista), `#abre`, `#fecha`, `#cursor`, `#selo`.
  - Layouts (do protótipo): deitado `pc {x:70,y:150,s:0.95}`, `cel {x:1430,y:96,s:0.93}`, legenda embaixo; em pé `pc {x:41,y:470,s:0.78}`, `cel {x:345,y:1040,s:0.98}`, legenda em cima. Aparelho ausente em `aparelhos` não é desenhado e o outro é centralizado.
  - `#selo` com o texto `Cena demonstrativa` só quando `demonstrativa`.
  - Todo texto vindo de parâmetros é escapado (`& < > " '`).
  - CSS/marcação: copiar do protótipo (classes `.dev .apagado .pc .cel .leg .on .cartao .off .onda #cursor.toque`).

- [ ] **Step 1: Write failing tests**

```ts
test('escapa texto do título e do contato', () => {
  const h = htmlPalco({ ...base, titulo: ['A <b>', 'x & "y"'], config: { ...CONFIG, contato: '<script>' } })
  expect(h).not.toContain('<b>'); expect(h).toContain('A &lt;b&gt;'); expect(h).not.toContain('<script>')
})
test('selo só nos demonstrativos', ...)        // contém 'Cena demonstrativa' quando true; não contém quando false
test('cartão final traz CTA, contato e crédito', ...) // 'Peça uma demonstração', CONFIG.contato, CONFIG.credito
test('layout em pé usa 1080x1920 e deitado 1920x1080', ...) // 'width:1080px;height:1920px' / 'width:1920px;height:1080px'
test('aparelho ausente não gera iframe', ...)   // aparelhos: { pc: '/relatorios' } → sem 'id="fcel"'
```

- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** — `feat(videos): palco com moldura, legendas e cartões`

---

### Task 4: Motor, CLI e primeiro vídeo (A5 Orçamento) — PONTO DE PARADA

**Files:**
- Create: `scripts/videos/motor.mjs`, `scripts/videos/execucao.mjs`, `scripts/videos/rodar.mjs`, `scripts/videos/preparar.mjs`, `scripts/videos/roteiros/a5-orcamento.mjs`, `scripts/videos/roteiros/index.mjs`
- Test: `tests/videos/execucao.test.ts`, `tests/videos/roteiros.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - **Formato de roteiro** (default export de cada arquivo):
    `{ id: string, titulo: [string, string], subtitulo: string, demonstrativa: boolean, alteraDados: boolean, aparelhos: (dados) => ({ pc?: string, cel?: string }), preparar?: (db, clinicId, env) => Promise<object> /* devolve "dados" */, simular?: (ctx, dados) => Promise<void> /* antes de carregar o palco */, cenas: { fala: string, legenda: string, acao: (c, dados) => Promise<void> }[] }`
    A cena 0 é a abertura (legenda `''`, `acao` pode ser vazia); a última é o fechamento (legenda `''`).
  - `ROTEIROS` (`roteiros/index.mjs`): array na ordem `a5, a1, a2, a3, a4, a6, a7, a8` (cada tarefa acrescenta o seu).
  - **Ajudantes da cena** (`c`, criados pelo motor): `c.pc`, `c.cel` (FrameLocators), `c.page`, `c.legenda(texto|null, {citacao?})`, `c.falaExtra(texto, voz) → Promise<number /* s */>` (gera com `falar`, registra o instante para a montagem e espera a duração; as falas extras entram em `filtroMontagem.falas` junto com as da narradora, na ordem de entrada), `c.foco('pc'|'cel'|null)`, `c.clicar(locator, {toque?})`, `c.apontar(locator, {toque?})`, `c.digitar(locator, texto, {atraso?})`, `c.pausa(ms)`, `c.esconderCursor()`, `c.recarregar('pc'|'cel')`.
  - `gravar(roteiro, modo: 'deitado'|'em-pe', { url, email, senha, db, clinicId, saida }): Promise<string /* caminho mp4 */>` — escreve o mp4 só no fim; em erro, apaga a pasta temporária e lança `Error` com `<id> (<modo>), cena <n>: <mensagem>`.
  - `planoExecucao(roteiros, ids: string[], modos: string[]): { id, modo, resetarDemo: boolean }[]` — filtra por ids (vazio = todos); `resetarDemo` = `true` antes de toda passada de roteiro com `alteraDados`; id desconhecido → `Error('roteiro desconhecido: <id>')`.
  - `resumirExecucao(resultados: { id, modo, arquivo?, erro? }[]): { texto: string, falhou: boolean }` — mesmo estilo de `scripts/manual/util.mjs#resumir`.
  - `preparar.mjs`: `clienteDemo(env) → { db, clinicId }` (procura a clínica "Clínica Demonstração"); funções de preparo usadas pelos roteiros.
  - CLI: `npm run videos [id...] [--modo=deitado|em-pe]`. Lê `MANUAL_URL` (padrão `http://localhost:3000`), `MANUAL_EMAIL`, `MANUAL_SENHA`; verifica `GET /login` = 200 antes de começar (senão: "suba o servidor com npx next build && npx next start"). Para `resetarDemo`, executa `npm run demo` e relê `MANUAL_SENHA`/`MANUAL_ORCAMENTO_TOKEN` do `.env.local`. Ao final de cada vídeo extrai quadros de conferência (`videos/conferencia/<id>-<modo>-<s>.jpg` a cada 6 s, largura 960). Imprime o resumo; sai com código 1 se houve falha.

- [ ] **Step 1: Write failing tests** `tests/videos/execucao.test.ts`

```ts
const r = (id, alteraDados) => ({ id, alteraDados })
test('reseta a demo antes de cada passada de roteiro que altera dados', () => {
  expect(planoExecucao([r('a5', true), r('a8', false)], [], ['deitado', 'em-pe'])).toEqual([
    { id: 'a5', modo: 'deitado', resetarDemo: true }, { id: 'a5', modo: 'em-pe', resetarDemo: true },
    { id: 'a8', modo: 'deitado', resetarDemo: false }, { id: 'a8', modo: 'em-pe', resetarDemo: false },
  ])
})
test('filtra por id e recusa id desconhecido', ...)  // ['a8'] → só a8; ['zz'] → toThrow('roteiro desconhecido: zz')
test('resumo lista falhas e marca falhou', ...)       // 1 ok + 1 erro → texto '1 vídeos ok, 1 falharam' e '- a5 (em-pe): ...'
```

`tests/videos/roteiros.test.ts` (vale para todos os roteiros de `ROTEIROS`):

```ts
test.each(ROTEIROS.map(r => [r.id, r]))('%s tem forma válida', (_, r) => {
  expect(r.titulo).toHaveLength(2); expect(r.cenas.length).toBeGreaterThanOrEqual(4)
  expect(r.cenas[0].legenda).toBe(''); expect(r.cenas.at(-1).legenda).toBe('')
  for (const c of r.cenas) { expect(c.fala.trim()).not.toBe(''); expect(c.legenda.length).toBeLessThanOrEqual(60) }
})
test('somente a1, a2 e a3 são demonstrativos', () => {
  expect(ROTEIROS.filter(r => r.demonstrativa).map(r => r.id).sort()).toEqual(ROTEIROS.map(r => r.id).filter(id => /^a[123]-/.test(id)).sort())
})
test('ids únicos', ...)
```

- [ ] **Step 2: Run** `npx vitest run tests/videos` — FAIL.
- [ ] **Step 3: Implement `execucao.mjs`** — PASS.
- [ ] **Step 4: Implement `motor.mjs`** portando o protótipo: login em contexto separado → `storageState`; contexto `locale pt-BR`, `timezoneId America/Sao_Paulo`, init script que marca `aviso-ia-incluida-visto` e esconde caret/`nextjs-portal`/scrollbars; `page.route('<url>/__palco')`; espera `document.fonts.ready` e os iframes carregados; screencast JPEG q92; abertura → cenas (cada uma ≥ fala + 0,5 s) → fechamento; montagem com `listaConcat` + `filtroMontagem` + `garantirTrilha`. Chromium lançado com `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` (usado em A2).
- [ ] **Step 5: Implement `a5-orcamento.mjs`** — mesmas 6 cenas e falas do protótipo; `alteraDados: true`; `preparar` busca nome/CPF do paciente do link `MANUAL_ORCAMENTO_TOKEN` (`budget_links → budgets → patients`); aparelhos `pc: '/orcamentos'`, `cel: '/orcamento/<token>'`.
- [ ] **Step 6: Run tests** — `npx vitest run tests/videos` PASS.
- [ ] **Step 7: Gravar** — servidor: `rm -rf .next/dev && npx next build && npx next start -p 3000` (em segundo plano). Depois `npm run videos a5-orcamento`.
Expected: `videos/a5-orcamento-deitado.mp4` e `-em-pe.mp4` (~40–50 s); resumo `2 vídeos ok, 0 falharam`. Conferir os quadros em `videos/conferencia/`: abertura, funil, item desmarcado, assinatura preenchida, aba Aprovados, cartão final com crédito.
- [ ] **Step 8: Commit** — `feat(videos): motor, CLI e vídeo do orçamento`
- [ ] **Step 9: PONTO DE PARADA** — mostrar ao dono os dois mp4; seguir só com aprovação.

---

### Task 5: Simulações de voz/IA e vídeo A1 Ok Dental — PONTO DE PARADA

**Files:**
- Create: `scripts/videos/simulacoes.mjs`, `scripts/videos/roteiros/a1-ok-dental.mjs`
- Modify: `scripts/videos/roteiros/index.mjs`
- Test: `tests/videos/simulacoes.test.ts`

**Interfaces:**
- Produces:
  - `instalarFalaFalsa(ctx: BrowserContext): Promise<void>` — `addInitScript` define `window.SpeechRecognition` e `webkitSpeechRecognition` como classe com `lang, continuous, interimResults, onresult, onerror, onend, start(), stop(), abort()`; nunca dispara `onend` sozinha (sessão < 2 s conta como falha em `src/lib/voz/escuta.ts`); registra a instância ativa em `window.__falaFalsa`.
  - `dizer(page: Page, frase: string): Promise<void>` — em todos os frames, entrega à instância ativa o evento `{ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: frase }, length: 1 }] }`; erro se nenhuma instância estiver ouvindo.
  - `eventoFala(frase: string)` — pura, devolve o objeto do evento acima (testável).
  - `simularIA(page: Page, respostas: { conexao?: object, comando?: object[] /* em ordem */, transcrever?: string[], organizar?: object, anamnese?: object }): Promise<void>` — `page.route` (vale para iframes) em `/api/ia/conexao` (padrão `{ conectado: true, chavePropria: false, last4: null, modelTier: 'padrao', usoMes: { estimatedUsd: 0 }, vozComando: true, franquia: { incluida: true, percentual: 20, evolucoesRestantes: 400, esgotada: false, agenteParado: false } }`), `/api/ia/comando` (devolve o próximo da fila; formato `{ acao, paciente, modelo, dentista, dataAlvo, periodo }`), `/api/ia/transcrever` (`{ texto }`), `/api/ia/evolucao/organizar` (`{ texto, secoes: { motivo, procedimentos, observacoes, proximos_passos }, sugestoes: [] }`), `/api/ia/anamnese/preencher` (`{ respostas, observacoes }`). Rota sem resposta configurada segue para o servidor.

- [ ] **Step 1: Failing tests** — `eventoFala('Ok Dental, salvar')` tem `results[0].isFinal === true` e `results[0][0].transcript === 'Ok Dental, salvar'`; fila de `comando` devolve na ordem e depois repete a última (função pura `filaRespostas(lista)` exportada e testada).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** — **Step 4: Run** — PASS.
- [ ] **Step 5: Roteiro A1** (`demonstrativa: true`, `alteraDados: true`). `simular`: `instalarFalaFalsa` + `simularIA` com `comando` = `[{ acao: 'registrar_evolucao', paciente: '<paciente demo>', ... }]` e `organizar` com uma evolução de restauração. `preparar`: liga `ai_connections.voice_commands = true` da clínica demo (upsert) e devolve `clinicId`, `userId`, nome do paciente (ex.: `PACIENTE_DEMO` de `scripts/manual/capturas.mjs`); init script grava `localStorage['okdental:<clinicId>:<userId>'] = '1'`. Aparelho só `pc: '/agenda'`. Cenas (beats): abertura "Ok Dental / comando de voz" → "Ok Dental, registrar evolução da <paciente>" → "confirma" (abre o prontuário na evolução) → ditado do texto clínico (frase sem palavra de ativação, aparece no campo) → "Ok Dental, salvar" (IA organiza) → "Ok Dental, salvar" (salva; evolução aparece na lista) → fechamento. Use o indicador "ouvindo"/"processando…" do `PainelVoz` como prova visual. Cada frase do dentista: `c.legenda(frase, { citacao: true })` + `c.falaExtra(frase, { nome: 'pt-BR-AntonioNeural', taxa: '+0%' })` e, ao terminar, `dizer(page, frase)` — quem assiste ouve o dentista e vê o sistema reagir; a narradora só comenta entre as frases. Antes de cada `dizer`, esperar o estado do painel correspondente.
- [ ] **Step 6: Gravar** `npm run videos a1-ok-dental` — Expected: 2 mp4; selo "Cena demonstrativa" visível; evolução salva na lista.
- [ ] **Step 7: Commit** — `feat(videos): simulações de voz/IA e vídeo do Ok Dental`
- [ ] **Step 8: PONTO DE PARADA.**

---

### Task 6: Vídeo A2 IA no prontuário — PONTO DE PARADA

**Files:** Create `scripts/videos/roteiros/a2-ia-prontuario.mjs`; Modify `roteiros/index.mjs`.

- [ ] **Step 1: Roteiro** (`demonstrativa: true`, `alteraDados: true`). `simular`: `simularIA` com `transcrever` = um relato falado informal de consulta (com termos como "oclusal do 46", "resina") e `organizar` com as 4 seções preenchidas. Aparelho `pc: '/pacientes/<id do paciente demo>?aba=evolucoes'`. Cenas: abertura → "Nova evolução" → "Gravar" (mostra "Parar mm:ss" alguns segundos; microfone falso do Chromium) → "Parar" → "Transcrevendo…" → texto no campo → "Organizar com IA" → seções organizadas → "Salvar" → evolução na lista → fechamento. Uma segunda parte curta opcional com anamnese ("Nova anamnese" → "Preencher por voz" → "Preencher com IA" → respostas marcadas), usando `anamnese` — incluir só se o vídeo ficar ≤ 55 s.
- [ ] **Step 2: Run** `npx vitest run tests/videos` — PASS (roteiro válido).
- [ ] **Step 3: Gravar** `npm run videos a2-ia-prontuario` — Expected: 2 mp4 com selo.
- [ ] **Step 4: Commit** — `feat(videos): vídeo da IA no prontuário`
- [ ] **Step 5: PONTO DE PARADA.**

---

### Task 7: Conversa no palco e vídeo A3 Agente do WhatsApp — PONTO DE PARADA

**Files:** Modify `scripts/videos/simulacoes.mjs`, `scripts/videos/palco.mjs`, `roteiros/index.mjs`; Create `scripts/videos/roteiros/a3-agente-whatsapp.mjs`; Test `tests/videos/palco.test.ts` (caso novo).

**Interfaces:**
- Produces: `mensagemConversa(page, { de: 'paciente'|'clinica', texto: string, digitando?: number /* ms de "digitando…" antes */ }): Promise<void>` — acrescenta bolha em `#conversa` (celular do palco mostrando uma conversa genérica: cabeçalho com nome da clínica, bolhas verde-água `#D3E4E9` para clínica e brancas para paciente; sem logotipo/ícones do WhatsApp). Quando o roteiro usa conversa, `aparelhos.cel` é omitido e `#conversa` ocupa o lugar do celular.

- [ ] **Step 1: Failing test** — `htmlPalco({... conversa: true })` contém `id="conversa"` visível e não contém `whatsapp` (case-insensitive) no HTML/CSS.
- [ ] **Step 2: Implement** — PASS.
- [ ] **Step 3: Roteiro A3** (`demonstrativa: true`, `alteraDados: true`). Aparelho `pc: '/agenda'` na semana do horário escolhido. Cenas: abertura → paciente pede horário ("Oi, queria marcar uma limpeza") → clínica responde oferecendo 2–3 horários reais livres (buscar livres da semana no banco em `preparar`) → paciente escolhe → clínica confirma → nesse momento o roteiro chama a RPC `book_whatsapp_appointment` (assinatura em `supabase/schema.sql` ~6480) com service key para o paciente demo e o horário escolhido → `c.recarregar('pc')` → a consulta aparece na agenda; abrir o card e mostrar o ícone "Marcada pelo WhatsApp" → fechamento. Textos da clínica no estilo real do agente (ver `src/lib/agente/`).
- [ ] **Step 4: Gravar** `npm run videos a3-agente-whatsapp` — Expected: 2 mp4; consulta nova visível com ícone do WhatsApp.
- [ ] **Step 5: Commit** — `feat(videos): conversa no palco e vídeo do agente`
- [ ] **Step 6: PONTO DE PARADA.**

---

### Task 8: Vídeo A4 Portal do paciente — PONTO DE PARADA

**Files:** Modify `scripts/videos/preparar.mjs`, `roteiros/index.mjs`; Create `scripts/videos/roteiros/a4-portal.mjs`.

- [ ] **Step 1: Pré-requisito de ambiente** — o portal exige `PORTAL_SECRET`. Se `.env.local` não tiver, `rodar.mjs` para com a mensagem "Adicione PORTAL_SECRET ao .env.local e reinicie o servidor" (não escrever segredo sozinho). Pedir ao dono para incluir (valor aleatório qualquer em homologação) e reiniciar `next start`.
- [ ] **Step 2: `prepararPortal(db, clinicId)`** em `preparar.mjs`: `clinics.portal_config` com `enabled: true` (manter os demais campos; ver `src/lib/portal/config.ts`), garante o módulo `portal_paciente` no plano da clínica demo (conferir como o plano é lido em `src/lib/portal/`; se for por tabela de plano compartilhada, NÃO alterar o plano — parar e perguntar), chama RPC `portal_garantir_link` para o paciente demo, cria um `patient_care_guides` (Extração) para ele; devolve `{ token, nascimento }` (data `dd/mm/aaaa`).
- [ ] **Step 3: Roteiro A4** (`demonstrativa: false`, `alteraDados: true`). Aparelhos: `pc: '/pacientes/<id>'` (cartão "Portal do paciente" com "Enviar link do portal") e `cel: '/p/<token>'`. Cenas: abertura → clínica mostra "Enviar link do portal" → celular: "Olá, <nome> 👋", digita nascimento, **Entrar** → Início com atalhos → "Cuidados" (orientação pós-extração) → "Meu sorriso" → "Atualize sua ficha de saúde" (abrir e mostrar "Nada mudou") → "Marcar consulta" (só mostrar a tela) → fechamento.
- [ ] **Step 4: Gravar** `npm run videos a4-portal` — Expected: 2 mp4.
- [ ] **Step 5: Commit** — `feat(videos): vídeo do portal do paciente`
- [ ] **Step 6: PONTO DE PARADA.**

---

### Task 9: Vídeo A6 Fluxo de atendimento — PONTO DE PARADA

**Files:** Create `scripts/videos/roteiros/a6-fluxo-atendimento.mjs`; Modify `roteiros/index.mjs`.

- [ ] **Step 1: Roteiro** (`demonstrativa: false`, `alteraDados: true`). Só `pc: '/agenda'` (dia de hoje; o seed tem consultas 09:00 em atendimento, 10:30 aguardando, 14:00 confirmada). Cenas: abertura → card das 14:00 → **Chegou** (vai para "Sala de espera") → **Iniciar atendimento** (abre prontuário; voltar à agenda) → card em atendimento → **Finalizar** → "Registrar evolução agora?" → **Pular** → modal "Saída do paciente": "Feito hoje", "Pagamento", "Retorno" → **Agendar retorno** (escolher um horário) → **Concluir saída** → fechamento. Sem cobrança ao vivo: no bloco Pagamento só apontar, não clicar em "Cobrar".
- [ ] **Step 2: Gravar** `npm run videos a6-fluxo-atendimento` — Expected: 2 mp4.
- [ ] **Step 3: Commit** — `feat(videos): vídeo do fluxo de atendimento`
- [ ] **Step 4: PONTO DE PARADA.**

---

### Task 10: Vídeo A7 Cobrança e Receita Saúde — PONTO DE PARADA

**Files:** Modify `scripts/videos/preparar.mjs`, `roteiros/index.mjs`; Create `scripts/videos/roteiros/a7-cobranca.mjs`.

- [ ] **Step 1: `prepararCobranca(db, clinicId)`**: para 2 parcelas em aberto do seed, inserir em `messages` lembretes enviados (`payment_id`, tipo de lembrete de cobrança conforme `src/lib/` de "A receber"; ver como a coluna "último lembrete" é lida) para a linha mostrar o último lembrete. Banner do Asaas: ler a condição de `AsaasBanner`; se depender de `payment_connections`, inserir uma conexão de sandbox **só** se for um registro sem segredo real (senão, deixar o banner e enquadrar a cena abaixo dele). Nenhuma chamada ao Asaas.
- [ ] **Step 2: Roteiro A7** (`demonstrativa: false`, `alteraDados: false` — o preparo é idempotente e roda dentro do `preparar`). Só `pc: '/financeiro'`. Cenas: abertura → aba **A receber** ("Em atraso", "Vence nos próximos 7 dias", último lembrete enviado) → filtros (Boleto/carnê, Pix/link) → aba **Livro-caixa** → "Recibos do Receita Saúde" → apontar "Baixar pacote do contador" (não baixar) → fechamento. Falas: cobrança por boleto/Pix com lembrete automático pelo WhatsApp; livro-caixa pronto para o Carnê-Leão; recibos do Receita Saúde.
- [ ] **Step 3: Gravar** `npm run videos a7-cobranca` — Expected: 2 mp4.
- [ ] **Step 4: Commit** — `feat(videos): vídeo de cobrança e Receita Saúde`
- [ ] **Step 5: PONTO DE PARADA.**

---

### Task 11: Vídeo A8 Indicadores — PONTO DE PARADA

**Files:** Create `scripts/videos/roteiros/a8-indicadores.mjs`; Modify `roteiros/index.mjs`.

- [ ] **Step 1: Roteiro** (`demonstrativa: false`, `alteraDados: false`). Só `pc: '/relatorios'` ("Visão geral"). Cenas: abertura → cartões Comparecimento / Faltas / Ticket médio / Aprovação de orçamentos → "Tendência (6 meses)" (rolar) → seção Orçamentos → link "Avaliações" (`/relatorios/avaliacoes`) → fechamento.
- [ ] **Step 2: Gravar** `npm run videos a8-indicadores` — Expected: 2 mp4.
- [ ] **Step 3: Commit** — `feat(videos): vídeo dos indicadores`
- [ ] **Step 4: PONTO DE PARADA.**

---

### Task 12: Documentação e rodada completa

**Files:** Modify `README.md` (seção "Vídeos de demonstração", ao lado de "Manual do sistema").

- [ ] **Step 1: README** — pré-requisitos (`npm run demo`, `PORTAL_SECRET`, servidor de produção local, nunca `npm run dev`), comando `npm run videos [id...] [--modo=...]`, onde saem os arquivos, como trocar contato/slogan/trilha em `scripts/videos/config.mjs`, crédito obrigatório da música, aviso de que a voz usa acesso não oficial do Edge (risco aceito pelo dono em 2026-12-11).
- [ ] **Step 2: Rodada completa** — `npm run videos` — Expected: `16 vídeos ok, 0 falharam`.
- [ ] **Step 3: Testes** — `npx vitest run` (suite toda) — PASS; `npm run lint` sem erros novos em `scripts/videos`.
- [ ] **Step 4: Deixar a demo limpa** — `npm run demo`; parar o `next start`.
- [ ] **Step 5: Commit** — `docs(videos): como gerar os vídeos de demonstração`
