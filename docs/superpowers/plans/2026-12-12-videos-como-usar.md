# Vídeos "Como usar" (Série B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gravar 14 vídeos tutoriais com o motor existente e exibi-los, hospedados no YouTube, nos capítulos da Ajuda.

**Architecture:** O motor de `scripts/videos/` ganha o conceito de série (fechamento, volume e modos próprios) e três recursos de cena: caminho no alto, destaque e digitação visível. Cada vídeo é um roteiro em `scripts/videos/roteiros/`. A página `/ajuda` lê uma lista de vídeos publicados e só carrega o YouTube depois do clique.

**Tech Stack:** Next.js 16, React, Tailwind (tokens do projeto), Playwright, ffmpeg, edge-tts (Python), Supabase, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-videos-como-usar-design.md` (e a da Série A, `2026-12-11-videos-demonstracao-design.md`, que ela estende)

## Global Constraints

- Trabalhar só no worktree `C:\Workspace\odontologia-videos`, branch `feat/videos-como-usar`. Nunca trocar de branch em `C:\Workspace\odontologia`.
- Gravar só contra `npx next build` + `npx next start -p 3000`; nunca `npm run dev`. Refazer o build depois de mudar `src/`.
- Antes de mexer em `src/app` ou `src/components`, ler o guia correspondente em `node_modules/next/dist/docs/` (AGENTS.md).
- Banco: só homologação e só a "Clínica Demonstração"; toda escrita filtrada por `clinic_id`. Nunca alterar a tabela `plans`.
- Nenhum envio real de WhatsApp, Asaas ou e-mail. Nunca imprimir segredos do `.env.local`.
- Série B: só `deitado`, 1 a 3 minutos, sem "Peça uma demonstração".
- Fechamento da Série B: "Dúvidas?" / "Consulte a Ajuda, no menu do sistema", com o crédito "Música: Wholesome — Kevin MacLeod (incompetech.com), CC BY 4.0".
- Selo "Cena demonstrativa" em A1–A3, B5, B10 e B11, e em nenhum outro.
- Legenda com no máximo 60 caracteres e os nomes exatos dos botões e campos da tela. Se tela e capítulo divergirem, vale a tela e o capítulo é corrigido na mesma tarefa.
- Os vídeos da Série A não mudam.
- O dono assiste e aprova nos pontos marcados **PARADA**. Push, PR, merge e envio ao YouTube só com o dono.

## Review Focus

1. `npm run videos -- b3-marcar-consulta --modo=em-pe` → erro claro de que o vídeo não tem esse modo, nunca "0 vídeos ok". Teste na Tarefa 2.
2. A clínica demo aparece com WhatsApp real conectado → B5, B10 e B11 param antes de gravar, sem enviar nada. Teste na Tarefa 8.
3. Um vídeo deixa bloqueio ou mensagem ligada e outro é gravado em seguida → a demo volta ao estado inicial. Teste na Tarefa 1.
4. A pessoa abre um vídeo na Ajuda e clica em outro cartão, ou fecha → só um player existe por vez e o som do anterior para. Teste na Tarefa 6.
5. Link do YouTube colado inteiro, com `&t=` ou no formato `youtu.be`, no lugar do código → o teste da lista falha antes de ir ao ar. Teste na Tarefa 6.

---

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `scripts/demo/restauracao.mjs` (novo) | Estado inicial do que os vídeos alteram e o reset não desfazia |
| `scripts/demo/rodar.mjs`, `dados.mjs` | Aplicar a restauração; tratamento de convênio sem guia |
| `scripts/videos/execucao.mjs`, `rodar.mjs` | Série, modos por roteiro, geração de `publicar-b.md` |
| `scripts/videos/config.mjs` | Valores por série |
| `scripts/videos/palco.mjs`, `motor.mjs` | Fechamento por série, caminho, destaque, digitação visível |
| `scripts/videos/publicar.mjs` (novo) | Texto para copiar no YouTube |
| `scripts/videos/simulacoes.mjs`, `preparar.mjs` | WhatsApp simulado; preparos da Série B |
| `scripts/videos/roteiros/b1-…b14-*.mjs`, `index.mjs` | Os 14 roteiros |
| `src/content/ajuda/videos.ts` (novo) | Vídeos publicados |
| `src/components/ajuda/VideosCapitulo.tsx` (novo) | Cartões e player |
| `src/app/(dashboard)/ajuda/page.tsx` | Mostrar os cartões no capítulo |

---

### Task 1: A demo volta ao estado inicial por completo

**Files:**
- Create: `scripts/demo/restauracao.mjs`
- Modify: `scripts/demo/rodar.mjs` (`LIMPEZA` e o `update` de `clinics`)
- Test: `tests/demo/restauracao.test.ts`

**Interfaces:**
- Produces: `CLINICA_INICIAL: { messaging_config, onboarding_dismissed_at: string, onboarding_completed_at: null }`; `MENSAGENS_LIGADAS: string[]`; `LIMPEZA: string[]` (movida de `rodar.mjs` para cá).

- [ ] **Step 1: Escrever o teste que falha**

```ts
expect(LIMPEZA).toContain('agenda_blocks')
expect(LIMPEZA.indexOf('appointments')).toBeLessThan(LIMPEZA.indexOf('agenda_blocks'))
expect(CLINICA_INICIAL.messaging_config).toEqual({ window_start: '08:00', window_end: '20:00', daily_limit: 300, timezone: 'America/Sao_Paulo' })
expect(CLINICA_INICIAL.onboarding_dismissed_at).toBeTruthy()
expect(CLINICA_INICIAL.onboarding_completed_at).toBeNull()
expect([...MENSAGENS_LIGADAS].sort()).toEqual(['budget', 'budget_reminder', 'care'])
```

- [ ] **Step 2: Rodar** `npx vitest run tests/demo/restauracao.test.ts` — Expected: FAIL, módulo não encontrado.
- [ ] **Step 3: Criar `restauracao.mjs`** com os três valores (padrões de `seed_message_settings` e de `clinics.messaging_config` em `supabase/schema.sql`).
- [ ] **Step 4: Ligar em `rodar.mjs`.** Juntar `CLINICA_INICIAL` ao `update` de `clinics`. Em `message_settings` da clínica demo, gravar `enabled = false` em todas e depois `true` nas de `MENSAGENS_LIGADAS`. Não chamar `seed_message_settings` nem mexer em textos: nenhum roteiro altera textos. A tabela particular também fica como está, porque nenhum roteiro a altera.
- [ ] **Step 5: Rodar** `npx vitest run tests/demo` — Expected: PASS.
- [ ] **Step 6: Conferir no banco.** `npm run demo` duas vezes — Expected: "✓ Clínica demo pronta" nas duas e a mesma contagem de pacientes fora da demo.
- [ ] **Step 7: Commit** `fix(demo): reset desfaz bloqueios, mensagens ligadas e primeiros passos`

### Task 2: Série e modos por roteiro

**Files:**
- Modify: `scripts/videos/execucao.mjs`, `scripts/videos/rodar.mjs`
- Test: `tests/videos/execucao.test.ts`

**Interfaces:**
- Consumes: roteiros com os campos opcionais `serie: 'A' | 'B'` (padrão `'A'`) e `modos: string[]` (padrão `['deitado', 'em-pe']`).
- Produces: `planoExecucao(roteiros, ids, modos, { serie } = {})`, com `modos` podendo ser `null` (= todos os do roteiro); `lerArgumentos(argv): { ids: string[], modo: string | null, serie: 'A' | 'B' | null }`, que lança erro com a mensagem para o usuário.

- [ ] **Step 1: Escrever os testes que falham.** Os testes atuais de `planoExecucao` continuam valendo.

```ts
const b3 = { id: 'b3', alteraDados: true, serie: 'B', modos: ['deitado'] }
// roteiro só deitado, sem modo pedido
expect(planoExecucao([r('a8', false), b3], [], null).map((p) => `${p.id}:${p.modo}`)).toEqual(['a8:deitado', 'a8:em-pe', 'b3:deitado'])
// série
expect(planoExecucao([r('a8', false), b3], [], null, { serie: 'B' }).map((p) => p.id)).toEqual(['b3'])
// modo pedido para todos: pula quem não tem
expect(planoExecucao([r('a8', false), b3], [], ['em-pe']).map((p) => p.id)).toEqual(['a8'])
// modo pedido para um id que não o tem, ou plano vazio
expect(() => planoExecucao([b3], ['b3'], ['em-pe'])).toThrow('b3 não tem a versão em-pe')
expect(() => planoExecucao([b3], [], ['em-pe'])).toThrow('nenhum vídeo para gravar')
// argumentos
expect(lerArgumentos(['b3', '--modo=deitado', '--serie=B'])).toEqual({ ids: ['b3'], modo: 'deitado', serie: 'B' })
expect(lerArgumentos([])).toEqual({ ids: [], modo: null, serie: null })
expect(() => lerArgumentos(['--modo=lado'])).toThrow('--modo deve ser deitado ou em-pe')
expect(() => lerArgumentos(['--serie=C'])).toThrow('--serie deve ser A ou B')
expect(() => lerArgumentos(['--seri=B'])).toThrow('opção desconhecida: --seri=B')
```

- [ ] **Step 2: Rodar** `npx vitest run tests/videos/execucao.test.ts` — Expected: FAIL nos casos novos.
- [ ] **Step 3: Implementar** as duas funções e usá-las em `rodar.mjs`.
- [ ] **Step 4: Rodar** o mesmo comando — Expected: PASS.
- [ ] **Step 5: Commit** `feat(videos): séries e modos por roteiro`

### Task 3: Palco com fechamento por série e caminho no alto

**Files:**
- Modify: `scripts/videos/config.mjs`, `scripts/videos/palco.mjs`
- Test: `tests/videos/palco.test.ts`

**Interfaces:**
- Produces: `CONFIG.contatoSuporte: ''`; `CONFIG.series: { A: { volume: 0.5 }, B: { volume: number } }`, com B menor que A (começar em 0.3); `htmlPalco({ …, serie = 'A' })`, com `<div id="caminho" class="caminho">` só na Série B e a classe CSS `.realce`.

- [ ] **Step 1: Escrever os testes que falham**

```ts
const B = html({ serie: 'B' }) // ajudante do arquivo, com os mesmos parâmetros base
expect(B).toContain('Dúvidas?')
expect(B).toContain('Consulte a Ajuda, no menu do sistema')
expect(B).toContain('CC BY 4.0')
expect(B).not.toContain('Peça uma demonstração')
expect(B).not.toContain('contato a definir')
expect(B).toContain('id="caminho"')
expect(html({ serie: 'B', config: { ...config, contatoSuporte: '<b>(11)' } })).toContain('&lt;b&gt;(11)')
const A = html({})
expect(A).toContain('Peça uma demonstração')
expect(A).not.toContain('id="caminho"')
expect(CONFIG.series.B.volume).toBeLessThan(CONFIG.series.A.volume)
```

- [ ] **Step 2: Rodar** `npx vitest run tests/videos/palco.test.ts` — Expected: FAIL nos casos novos.
- [ ] **Step 3: Implementar.** `#caminho` fica à direita da marca, sem cobrir o selo. `.realce` é um contorno de 4 px `#E0607E`, com cantos arredondados, sem capturar cliques, acima dos aparelhos e abaixo do cursor. `CONFIG.trilha.volume` sai; o volume passa a vir da série.
- [ ] **Step 4: Rodar** o mesmo comando — Expected: PASS.
- [ ] **Step 5: Commit** `feat(videos): fechamento e caminho da Série B no palco`

### Task 4: Recursos de cena no motor

**Files:**
- Modify: `scripts/videos/motor.mjs`
- Test: `tests/videos/motor.test.ts`

**Interfaces:**
- Consumes: `htmlPalco({ serie })`, `CONFIG.series`.
- Produces, no objeto `c`:
  - `c.caminho(partes: string[])` escreve `textoCaminho(partes)` em `#caminho`;
  - `c.destacar(loc)` rola até o elemento, desenha `.realce` em volta dele e devolve `async () => void`, que apaga o contorno;
  - `c.clicarDestacado(loc)` destaca, espera 700 ms, clica e apaga;
  - `c.digitar(loc, texto, { atraso })`, com `atraso` padrão 50 na Série A e 80 na Série B.
- Produces, puras e exportadas: `textoCaminho(partes): string`; `caixaRealce(box, folga = 6): { left, top, width, height }`.

- [ ] **Step 1: Escrever os testes que falham**

```ts
expect(textoCaminho(['Agenda', 'Nova consulta'])).toBe('Agenda › Nova consulta')
expect(textoCaminho(['Agenda'])).toBe('Agenda')
expect(caixaRealce({ x: 100, y: 50, width: 80, height: 30 })).toEqual({ left: 94, top: 44, width: 92, height: 42 })
```

- [ ] **Step 2: Rodar** `npx vitest run tests/videos/motor.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar** e passar `serie` do roteiro para `htmlPalco` e o volume da série para `filtroMontagem`. O texto do caminho entra com `textContent`. `c.zoom` e o fim de cada cena apagam um realce que tenha sobrado, porque o elemento muda de lugar.
- [ ] **Step 4: Rodar** `npx vitest run tests/videos` — Expected: PASS.
- [ ] **Step 5: Regressão da Série A.** Guardar a cópia atual de `videos/a8-indicadores-deitado.mp4`, regravar com `npm run videos -- a8-indicadores --modo=deitado` e comparar os quadros de conferência. Expected: mesmo layout, mesmo fechamento e duração com diferença de até 2 s.
- [ ] **Step 6: Commit** `feat(videos): destaque, caminho e digitação visível nas cenas`

### Task 5: Textos para o YouTube

**Files:**
- Create: `scripts/videos/publicar.mjs`
- Modify: `scripts/videos/rodar.mjs`
- Test: `tests/videos/publicar.test.ts`

**Interfaces:**
- Consumes: roteiros da Série B com `tituloAjuda: string`, `capitulos: string[]` e `descricao: string`.
- Produces: `textoPublicacao(roteiros, config): string` (Markdown).

- [ ] **Step 1: Escrever o teste que falha.** Com um roteiro A e um B, o texto: contém `b3-marcar-consulta-deitado.mp4`, o título `Marcar uma consulta | Dental`, a descrição e o crédito completo da música; não contém o roteiro A; traz o aviso `Visibilidade: Não listado`.
- [ ] **Step 2: Rodar** `npx vitest run tests/videos/publicar.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar** e gravar `videos/publicar-b.md` ao fim de toda rodada que tenha gravado algum vídeo B. O arquivo lista todos os roteiros B, não só os da rodada.
- [ ] **Step 4: Rodar** o mesmo comando — Expected: PASS.
- [ ] **Step 5: Commit** `feat(videos): títulos e descrições prontos para o YouTube`

### Task 6: Vídeos nos capítulos da Ajuda

**Files:**
- Create: `src/content/ajuda/videos.ts`, `src/components/ajuda/VideosCapitulo.tsx`
- Modify: `src/app/(dashboard)/ajuda/page.tsx` (logo abaixo do `h2` do capítulo)
- Test: `tests/ajuda/videos.test.ts`

**Interfaces:**
- Produces:
  - `type VideoAjuda = { id: string; capitulos: string[]; titulo: string; duracao: string; youtubeId: string }`
  - `VIDEOS: VideoAjuda[]` (começa vazia); `videosDoCapitulo(slug, lista = VIDEOS): VideoAjuda[]`
  - `urlPlayer(youtubeId): string` → `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0`; `urlYoutube(youtubeId): string` → `https://www.youtube.com/watch?v=<id>`
  - `VideosCapitulo({ videos, inicial = null }: { videos: VideoAjuda[]; inicial?: string | null })`, componente cliente

- [ ] **Step 1: Escrever os testes que falham.** Renderizar com `renderToStaticMarkup(createElement(VideosCapitulo, …))`, de `react-dom/server`.

```ts
// lista publicada
for (const v of VIDEOS) {
  expect(v.youtubeId, v.id).toMatch(/^[A-Za-z0-9_-]{11}$/)
  expect(v.duracao, v.id).toMatch(/^\d{1,2}:\d{2}$/)
  expect(v.capitulos.length, v.id).toBeGreaterThan(0)
  for (const c of v.capitulos) expect(slugs, v.id).toContain(c)
}
// ids e youtubeIds únicos; todo id existe em ROTEIROS com os mesmos capitulos e titulo === tituloAjuda

// componente, com dois vídeos fictícios
expect(render({ videos: [] })).toBe('')
const fechado = render({ videos: dois })
expect(fechado).not.toContain('<iframe')
expect(fechado).not.toContain('youtube')
expect(fechado).toContain('print:hidden')
expect(fechado.match(/<button/g)).toHaveLength(2)
const aberto = render({ videos: dois, inicial: dois[0].id })
expect(aberto.match(/<iframe/g)).toHaveLength(1)
expect(aberto).toContain(`title="${dois[0].titulo}"`)
expect(aberto).toContain('Abrir no YouTube')
expect(aberto).toContain('Fechar vídeo')
```

- [ ] **Step 2: Rodar** `npx vitest run tests/ajuda/videos.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar.** Um único estado guarda o id aberto, e o `iframe` usa `key={id}`: trocar ou fechar desmonta o anterior e para o som. O `iframe` leva `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"`, `allowFullScreen` e `referrerPolicy="strict-origin-when-cross-origin"` (o YouTube recusa player sem origem). Cartões: botão com ícone de play, título e duração; uma coluna no celular, até três no computador; só tokens de cor do projeto.
- [ ] **Step 4: Rodar** `npx vitest run tests/ajuda` — Expected: PASS. Rodar também `npx tsc --noEmit` e `npx eslint src/components/ajuda src/content/ajuda` — Expected: sem erros.
- [ ] **Step 5: Conferir na tela.** Com uma entrada temporária que não vai para o commit, build + start, abrir `/ajuda` no Playwright em 1280 e 390 px: cartão, abrir, trocar, fechar, impressão sem cartões e nenhuma requisição ao YouTube antes do clique. Desfazer a entrada temporária.
- [ ] **Step 6: Commit** `feat(ajuda): vídeos nos capítulos do manual`

### Task 7: B3 — Marcar uma consulta (modelo)

**Files:**
- Create: `scripts/videos/roteiros/b3-marcar-consulta.mjs`
- Modify: `scripts/videos/roteiros/index.mjs`, `tests/videos/roteiros.test.ts`

**Interfaces:**
- Consumes: tudo das Tarefas 2 a 5.
- Produces: o formato que B1–B14 seguem: `{ id, serie: 'B', modos: ['deitado'], titulo: [string, string], subtitulo: <nome do capítulo>, tituloAjuda, descricao, capitulos, demonstrativa, alteraDados, aparelhos: () => ({ pc }), cenas }`.

- [ ] **Step 1: Escrever os testes que falham.** Existe ao menos um roteiro B. Para todo roteiro B: `modos` é `['deitado']`; `capitulos` só tem slugs do `INDICE`; `tituloAjuda` e `descricao` não são vazios; a última fala não contém "demonstração". Trocar o teste dos demonstrativos pela lista `a1, a2, a3, b5, b10, b11`, aplicada aos que existirem.
- [ ] **Step 2: Rodar** `npx vitest run tests/videos/roteiros.test.ts` — Expected: FAIL, nenhum roteiro B.
- [ ] **Step 3: Escrever o roteiro** a partir de "Marcar uma consulta" em `src/content/ajuda/agenda.md`. Cenas: abertura → Agenda da semana → clicar num horário livre → Paciente (digitar e escolher) → Profissional → Duração → Motivo da consulta → Salvar consulta e "Consulta agendada!" → a consulta na agenda → dica de paciente sem cadastro (mostrar a opção, sem cadastrar) → fechamento. `alteraDados: true`, `capitulos: ['agenda']`. O horário livre vem de `scripts/videos/agenda.mjs`.
- [ ] **Step 4: Rodar** `npx vitest run tests/videos` — Expected: PASS.
- [ ] **Step 5: Gravar** com `npm run videos -- b3-marcar-consulta` — Expected: "1 vídeos ok, 0 falharam", duração entre 1:00 e 3:00 e `videos/publicar-b.md` criado.
- [ ] **Step 6: Conferir os quadros:** campos legíveis, realce no elemento certo, caminho correto, nada coberto pela legenda, nenhuma espera longa.
- [ ] **Step 7: Commit** `feat(videos): B3, marcar uma consulta`
- [ ] **Step 8: PARADA — o dono assiste ao B3.** Os ajustes de ritmo, voz e visual valem para os próximos.

### Task 8: WhatsApp simulado, sem envio

**Files:**
- Modify: `scripts/videos/simulacoes.mjs`, `scripts/videos/preparar.mjs`
- Test: `tests/videos/simulacoes.test.ts`, `tests/videos/preparar.test.ts`

**Interfaces:**
- Produces:
  - `exigirSemWhatsApp(db, clinicId): Promise<void>`: lança `a clínica demo tem um WhatsApp cadastrado; remova a conexão antes de gravar` se houver qualquer linha em `whatsapp_connections`, e também lança se a consulta falhar;
  - `respostaAviso(corpo: { consultaIds: string[] }): { resultados: { id: string, ok: true }[] }`;
  - `respostaEnvioOrcamento(json)`: troca `sent: false` por `sent: true` e tira `warning` só quando o aviso começa com `WhatsApp desconectado`; qualquer outra resposta volta igual;
  - `simularWhatsApp(ctx, { conectado = true } = {}): Promise<{ conectar(): void }>`.

- [ ] **Step 1: Escrever os testes que falham.** As quatro funções, com `db` e `ctx` falsos. Casos: sem linha passa; com linha de qualquer status lança; erro do banco lança; aviso "Paciente sem telefone" não muda; status é `{ status: 'connected', phone: null, everConnected: true }` quando conectado e `disconnected` antes de `conectar()`; as rotas de envio (`/api/messages/send`, `/api/messages/*/retry`, `/api/whatsapp/connect`, `/api/whatsapp/disconnect`, `/api/agenda/bloqueios/*/avisar`) nunca chamam `route.continue` nem `route.fetch`.
- [ ] **Step 2: Rodar** `npx vitest run tests/videos/simulacoes.test.ts tests/videos/preparar.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implementar.** Só `/api/whatsapp/status` e as rotas acima são respondidas no navegador. `/api/orcamentos/*/enviar` vai ao servidor por `route.fetch()` e passa por `respostaEnvioOrcamento`.
- [ ] **Step 4: Rodar** o mesmo comando — Expected: PASS.
- [ ] **Step 5: Commit** `feat(videos): WhatsApp simulado sem envio`

### Como as Tarefas 9 a 13 são feitas

Cada vídeo segue os passos da Tarefa 7: entrar em `index.mjs`, escrever o roteiro a partir das seções citadas, rodar `npx vitest run tests/videos`, gravar só ele, conferir duração (1:00 a 3:00) e quadros, e um commit `feat(videos): B<n>, <título>`. Se a tela divergir do capítulo, corrigir o `.md` no mesmo commit. No fim da tarefa, **PARADA** para o dono aprovar o bloco.

### Task 9: Bloco Agenda (B4, B5)

**Files:** Create `b4-confirmar-remarcar.mjs`, `b5-bloquear-agenda.mjs`

- [ ] **Step 1: B4** (`agenda`: "Ver os detalhes e confirmar", "Remarcar, mudar o status ou excluir"). Abrir uma consulta agendada futura → Confirmar consulta → Editar → nova data e horário → Salvar alterações → selo da situação no topo do card → Cancelado pelo paciente em outra consulta → explicar a diferença para Excluir consulta, sem excluir. `demonstrativa: false`, `alteraDados: true`.
- [ ] **Step 2: B5** (`agenda`: "Bloquear a agenda"). `preparar` chama `exigirSemWhatsApp`; `simular` chama `simularWhatsApp`. Bloquear agenda → profissional, De e Até, Dia todo, Motivo → lista de pacientes e a mensagem → salvar → resumo dos avisos → faixa listrada → detalhes do bloqueio. O período escolhido tem ao menos duas consultas com telefone. `demonstrativa: true`, `alteraDados: true`.
- [ ] **Step 3: Conferir que nada saiu:** depois do B5, nenhuma linha nova em `messages` da clínica demo.
- [ ] **Step 4: PARADA — aprovação do bloco.**

### Task 10: Bloco Paciente (B6 a B9)

**Files:** Create `b6-cadastrar-paciente.mjs`, `b7-anamnese.mjs`, `b8-odontograma-tratamentos.mjs`, `b9-evolucoes.mjs`

- [ ] **Step 1: B6** (`pacientes`: "Cadastrar um paciente", "Completar o cadastro"). Dados fictícios, com CPF gerado por `cpfValido` e telefone fictício. `alteraDados: true`.
- [ ] **Step 2: B7** (`pacientes`: "Anamnese"). Preencher a ficha de um paciente sem anamnese, com uma resposta que gere alerta, e mostrar onde o alerta aparece. `alteraDados: true`.
- [ ] **Step 3: B8** (`pacientes`: "Tratamentos e odontograma"). Escolher o dente e as faces, lançar o tratamento, ver no odontograma e mudar a situação. `alteraDados: true`.
- [ ] **Step 4: B9** (`pacientes`: "Evoluções"). Agenda → consulta → Adicionar evolução → texto digitado → salvar → aba Evoluções da ficha. O botão Gravar é só citado. `alteraDados: true`.
- [ ] **Step 5: PARADA — aprovação do bloco.**

### Task 11: Bloco Orçamento e mensagens (B10, B11)

**Files:** Create `b10-criar-enviar-orcamento.mjs`, `b11-mensagens-automaticas.mjs`

- [ ] **Step 1: B10** (`orcamentos`: "Criar um orçamento", "Enviar ao paciente", "Acompanhar o funil"). Criar → itens e validade → Enviar → "Orçamento enviado." → Copiar link → Orçamentos → o mesmo orçamento em Enviados. `preparar` chama `exigirSemWhatsApp`; `simular` chama `simularWhatsApp`. `demonstrativa: true`, `alteraDados: true`.
- [ ] **Step 2: B11** (`config-mensagens`: as três primeiras seções). Começa com `simularWhatsApp(ctx, { conectado: false })` → mostrar Conectar WhatsApp sem clicar e explicar o QR Code → `conectar()` e recarregar → Horário de envio e Limite diário → Mensagens → Automáticas → ligar Confirmação de consulta, com Horas antes e Prévia → Salvar. Não alterar o texto do modelo. `demonstrativa: true`, `alteraDados: true`.
- [ ] **Step 3: Conferir que nada saiu:** nenhuma linha nova em `messages` com status `sent`. Depois do `npm run demo`, a Confirmação volta a ficar desligada.
- [ ] **Step 4: PARADA — aprovação do bloco.**

### Task 12: Bloco Gestão (B12 a B14)

**Files:**
- Create: `b12-receber-pagamentos.mjs`, `b13-despesas-fluxo.mjs`, `b14-guias-lotes.mjs`
- Modify: `scripts/videos/preparar.mjs`; Test: `tests/videos/preparar.test.ts`

**Interfaces:**
- Produces: `prepararGuia(db, clinicId): Promise<{ pacienteId: string, paciente: string, operadora: string, procedimento: string }>`, que insere um tratamento de convênio `planned` sem guia, para um paciente da demo com carteirinha válida e um procedimento da tabela dele que exige autorização. Feito no preparo, não em `dados.mjs`, para as capturas do manual não mudarem.

- [ ] **Step 1: B12** (`financeiro`: "Lançar um recebimento ou cobrança", "A receber"). Lançar um recebimento, achar uma parcela em aberto e marcar como recebida. Sem criar cobrança pelo Asaas. `alteraDados: true`.
- [ ] **Step 2: B13** (`financeiro`: "Despesas", "Fluxo de caixa"). Lançar uma despesa, marcar como paga e ver o efeito no fluxo. `alteraDados: true`.
- [ ] **Step 3: Teste que falha para `prepararGuia`** com `db` falso: todo acesso filtra ou grava `clinic_id`; lança `nenhum paciente com convênio e carteirinha válida na demo` quando não há candidato. Run: `npx vitest run tests/videos/preparar.test.ts` — Expected: FAIL; implementar; Expected: PASS.
- [ ] **Step 4: B14** (`convenios`: "Criar a guia", "Registrar a resposta da operadora", "Enviar o lote do mês"). Criar guia → Registrar resposta, Autorizado → concluir o tratamento → Convênios → Lotes: o item entrou sozinho → Digitado → Marcar como enviado, com protocolo fictício. Dizer que o sistema não envia nada à operadora. `alteraDados: true`.
- [ ] **Step 5: PARADA — aprovação do bloco.**

### Task 13: Bloco Começando (B1, B2)

**Files:**
- Create: `b1-primeiros-passos.mjs`, `b2-clinica-profissionais.mjs`
- Modify: `scripts/videos/preparar.mjs`; Test: `tests/videos/preparar.test.ts`

**Interfaces:**
- Produces: `prepararPrimeirosPassos(db, clinicId): Promise<void>` zera `onboarding_dismissed_at` e `onboarding_completed_at`; `prepararClinicaIncompleta(db, clinicId): Promise<{ telefone: string, endereco: string }>` devolve os valores atuais e os esvazia no banco.

- [ ] **Step 1: Teste que falha** para as duas, com `db` falso: só a tabela `clinics` é alterada, sempre com `eq('id', clinicId)`. Run: `npx vitest run tests/videos/preparar.test.ts` — Expected: FAIL; implementar; Expected: PASS.
- [ ] **Step 2: B1** (`checklist`). O cartão "Primeiros passos" na Agenda, parcialmente marcado (o WhatsApp fica pendente porque a demo não tem conexão) → um item leva à tela dele → o que é opcional → onde fica Configurações → a ordem no capítulo da Ajuda. Não clicar em Dispensar. `alteraDados: true`.
- [ ] **Step 3: B2** (`clinica` e `profissionais`, `capitulos: ['clinica', 'profissionais']`). Preencher telefone e endereço → salvar → Profissionais → cadastrar um dentista com cor e comissão → vê-lo na Agenda. `alteraDados: true`.
- [ ] **Step 4: PARADA — aprovação do bloco.**

### Task 14: Documentação e entrega

**Files:**
- Modify: `README.md` ("Vídeos de demonstração" e "Manual do sistema"); `public/ajuda/manual.pdf`, `gerado.json` e imagens, só se algum capítulo mudou

- [ ] **Step 1: README:** tabela da Série B, `--serie`, `publicar-b.md`, como publicar no YouTube e preencher `src/content/ajuda/videos.ts`, e que uma tela alterada pede vídeo novo com link novo.
- [ ] **Step 2: PDF:** se algum `.md` mudou, rodar `npm run manual` contra o servidor de produção local, com `OPENAI_API_KEY_PLATAFORMA=qualquer` só no processo. Expected: sem capturas com falha. Conferir que só mudaram as imagens esperadas.
- [ ] **Step 3: Verificação final:** `npx vitest run`, `npx tsc --noEmit`, `npm run lint` e `npx next build` — Expected: tudo passa, sem erros novos de lint.
- [ ] **Step 4: Limpeza:** `npm run demo` e parar o servidor.
- [ ] **Step 5: Commit** `docs(videos): Série B no README`
- [ ] **Step 6: PARADA — o dono envia os vídeos** ao YouTube como não listados e passa os links. Preencher `VIDEOS`, rodar `npx vitest run tests/ajuda` (Expected: PASS) e conferir um vídeo tocando em `/ajuda`. Commit `feat(ajuda): publica os vídeos da Série B`. O código pode ir em PR antes disso, porque a lista vazia não muda a tela.
