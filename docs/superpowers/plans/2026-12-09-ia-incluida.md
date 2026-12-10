# IA incluída no plano — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A IA funciona para toda clínica sem configurar nada, usando a chave da plataforma até a franquia mensal do plano; a chave própria da OpenAI continua opcional e sem limite.

**Architecture:** Um ponto único (`obterIa` em `src/lib/ia/conexao.ts`) decide a fonte de cada chamada: chave própria → chave da plataforma (se há franquia) → indisponível com motivo. O uso já gravado em `ai_usage` ganha a coluna `fonte`; o consumo do mês na plataforma é somado no banco e convertido em centavos por cotação fixa. Marcos de 80/100/110% disparam e-mail ao Dono (uma vez por mês por marco) a partir do próprio registro de uso.

**Tech Stack:** Next.js (App Router — ler `node_modules/next/dist/docs/` antes de mexer em rotas/páginas), Supabase/Postgres, Vitest, API HTTP do Resend (sem SDK).

**Spec:** `docs/superpowers/specs/2026-12-09-ia-incluida-no-plano-design.md`

## Global Constraints

- Trabalhar só na worktree `C:\Workspace\odontologia-ia-incluida` (branch `feat/ia-incluida`); nunca trocar a branch da pasta principal.
- Chave da plataforma: env `OPENAI_API_KEY_PLATAFORMA`. Ausente → sistema se comporta como hoje (só chave própria).
- Cotação: env `IA_COTACAO_DOLAR` (decimal com ponto), padrão `6`.
- E-mail: env `RESEND_API_KEY` e `EMAIL_REMETENTE` (padrão `Sistema Dental <avisos@sistemadental.com.br>`). Sem chave → não envia, só loga.
- Com a chave da plataforma o modelo é sempre `TEXT_MODELS.economico`.
- A clínica nunca vê valores em R$/US$ da franquia; só porcentagem e equivalentes.
- Marcos: 80, 100, 110. Uso "consultório" (transcrição, evolução, anamnese, comando) para em 100%; uso "whatsapp" (agente, transcrição de áudio do WhatsApp) para em 110%.
- Mês = mês civil em `America/Sao_Paulo` (chave `'YYYY-MM'`).
- Chave própria nunca consome franquia e, se falhar, não cai para a franquia.
- Clínica sem plano: franquia 0.
- SQL novo: `supabase/2026-12-09-ia-incluida.sql`, idempotente (`IF NOT EXISTS`), também refletido em `supabase/schema.sql`. Rodar antes do merge em cada ambiente.
- Textos fixos (copiar exatamente):
  - `FRANQUIA_ESGOTADA_ERROR.error`: `A IA incluída no plano acabou este mês. Ela volta no dia 1º, ou cadastre sua chave da OpenAI em Configurações → Inteligência artificial.`
  - `NO_KEY_ERROR.error` (passa a ser): `A IA não está incluída no seu plano. Cadastre sua chave da OpenAI em Configurações → Inteligência artificial.`
  - Resposta ao paciente: `Recebemos sua mensagem, em breve alguém da clínica vai te responder.`
- Testes: `npx vitest run <arquivo>`; ao fim de cada tarefa `npx tsc --noEmit` e `npm run lint` sem erros novos.

## Review Focus

1. **Remover a chave própria com o Ok Dental ligado** — a preferência de voz continua; a clínica volta para a franquia, sem ser tratada como "tem chave". (Teste na Tarefa 4.)
2. **Plano com franquia 0 (Fundadora no início)** — sem chave da plataforma usada, sem divisão por zero, sem e-mail de marco, tela mostra "não incluída no plano". (Testes nas Tarefas 2, 3 e 4.)
3. **Virada do mês** — uso e avisos do mês anterior não contam; marcos são reenviados no mês novo; a frase ao paciente pode sair de novo. (Testes nas Tarefas 2, 3 e 6.)
4. **Falha ou ausência do Resend** — a chamada de IA conclui normalmente; o marco é liberado para nova tentativa. (Teste na Tarefa 3.)
5. **Duas chamadas cruzando o marco ao mesmo tempo** — só um e-mail (reserva única no banco). (Teste na Tarefa 3 com `reservarAviso` devolvendo false.)

---

### Task 1: SQL da IA incluída

**Files:**
- Create: `supabase/2026-12-09-ia-incluida.sql`
- Modify: `supabase/schema.sql`
- Test: `tests/supabase/iaIncluida.test.ts`

**Interfaces:**
- Produces (banco):
  - `plans.ai_allowance_cents INTEGER NOT NULL DEFAULT 0 CHECK (ai_allowance_cents >= 0)`
  - `ai_usage.fonte TEXT NOT NULL DEFAULT 'propria' CHECK (fonte IN ('propria','plataforma'))` + índice `ai_usage_plataforma_idx ON ai_usage (clinic_id, created_at) WHERE fonte = 'plataforma'`
  - `ai_connections.api_key` e `api_key_last4` passam a aceitar NULL (linha pode existir só com `voice_commands`).
  - Tabela `ai_quota_notices (clinic_id UUID REFERENCES clinics ON DELETE CASCADE, month TEXT, milestone SMALLINT CHECK (milestone IN (80,100,110)), sent_at TIMESTAMPTZ DEFAULT NOW(), PRIMARY KEY (clinic_id, month, milestone))`, RLS ligada sem policies.
  - `conversations.ai_paused_notice_month TEXT` (mês em que o paciente já recebeu a frase de IA pausada).
  - Função `public.ia_consumo_plataforma(p_clinic_id UUID, p_desde TIMESTAMPTZ) RETURNS TABLE (model TEXT, audio_seconds BIGINT, input_tokens BIGINT, output_tokens BIGINT)` — soma por modelo das linhas `fonte = 'plataforma'` desde `p_desde` (todas, com ou sem `ok`); `SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, `GRANT EXECUTE ... TO service_role`.

- [ ] **Step 1: Write the failing test** — `tests/supabase/iaIncluida.test.ts`, lendo os dois arquivos como em `tests/supabase/migration.test.ts`; `describe.each(['2026-12-09-ia-incluida.sql', 'schema.sql'])` com:
  - `expect(sql).toMatch(/ai_allowance_cents\s+INTEGER NOT NULL DEFAULT 0/)`
  - `expect(sql).toContain("CHECK (fonte IN ('propria','plataforma'))")`
  - `expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS ai_quota_notices/)`
  - `expect(sql).toContain('PRIMARY KEY (clinic_id, month, milestone)')`
  - `expect(sql).toMatch(/ai_paused_notice_month\s+TEXT/)`
  - `expect(sql).toMatch(/FUNCTION public\.ia_consumo_plataforma\(p_clinic_id UUID, p_desde TIMESTAMPTZ\)/)`
  - `expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.ia_consumo_plataforma\(UUID, TIMESTAMPTZ\) TO service_role/)`
  - e só para o arquivo novo: `expect(sql).toMatch(/ALTER COLUMN api_key DROP NOT NULL/)`.
- [ ] **Step 2: Run** `npx vitest run tests/supabase/iaIncluida.test.ts` → FAIL (arquivo não existe).
- [ ] **Step 3: Write the SQL** no arquivo novo (cabeçalho em comentário: rodar antes do merge; idempotente) e as mesmas definições finais em `schema.sql` (lá `api_key TEXT` sem NOT NULL na própria criação da tabela).
- [ ] **Step 4: Run** o teste → PASS. Se o harness `npm run test:rls` (PGlite) aceitar o arquivo, rodar também para garantir que o SQL executa.
- [ ] **Step 5: Commit** `feat(ia): SQL da franquia de IA (plano, fonte do uso, avisos)`.

---

### Task 2: Regras da franquia (puras)

**Files:**
- Create: `src/lib/ia/franquia.ts`
- Test: `tests/ia/franquia.test.ts`

**Interfaces:**
- Consumes: `PRICES_USD` de `src/lib/ia/modelos.ts`; `todayYmd` de `@/lib/messaging/time`.
- Produces:
  - `export type UsoIa = 'consultorio' | 'whatsapp'`
  - `export type AiFonte = 'propria' | 'plataforma'`
  - `export type Marco = 80 | 100 | 110`
  - `export type ConsumoModelo = { model: string; audio_seconds: number; input_tokens: number; output_tokens: number }`
  - `export function cotacaoDolar(env?: Record<string, string | undefined>): number` — `IA_COTACAO_DOLAR` válido (> 0) ou 6.
  - `export function custoCentavos(linhas: ConsumoModelo[], cotacao: number): number` — USD como em `summarizeUsage` (áudio × preço/min + tokens × preço/M; modelo sem preço só conta o áudio), × cotação × 100, `Math.ceil`.
  - `export function limiteCentavos(franquiaCentavos: number, uso: UsoIa): number` — consultório = franquia; whatsapp = `Math.floor(franquia * 1.1)`.
  - `export function marcosAtingidos(usadoCentavos: number, franquiaCentavos: number): Marco[]` — franquia ≤ 0 → `[]`.
  - `export function percentualUsado(usadoCentavos: number, franquiaCentavos: number): number` — inteiro 0–110 (limitado a 110); franquia ≤ 0 → 0.
  - `export function evolucoesRestantes(usadoCentavos: number, franquiaCentavos: number, cotacao: number): number` — `Math.floor(max(0, franquia − usado) / (CUSTO_EVOLUCAO_USD * cotacao * 100))`, com `export const CUSTO_EVOLUCAO_USD = 0.008` (provisório, do spec).
  - `export function mesDe(now: Date): string` — `'YYYY-MM'` em America/Sao_Paulo.

- [ ] **Step 1: Write the failing tests** (`tests/ia/franquia.test.ts`):
  - `cotacaoDolar({})` → 6; `cotacaoDolar({ IA_COTACAO_DOLAR: '5.5' })` → 5.5; `'abc'` e `'0'` → 6.
  - `custoCentavos([{ model: 'gpt-transcribe', audio_seconds: 600, input_tokens: 0, output_tokens: 0 }], 6)` → `Math.ceil(10 * 0.0045 * 6 * 100)` = 27.
  - `custoCentavos([{ model: 'gpt-6-luna', audio_seconds: 0, input_tokens: 1_000_000, output_tokens: 1_000_000 }], 6)` → 360.
  - `custoCentavos([], 6)` → 0.
  - `limiteCentavos(3000, 'consultorio')` → 3000; `limiteCentavos(3000, 'whatsapp')` → 3300.
  - `marcosAtingidos(2399, 3000)` → `[]`; `(2400, 3000)` → `[80]`; `(3000, 3000)` → `[80, 100]`; `(3300, 3000)` → `[80, 100, 110]`; `(500, 0)` → `[]`.
  - `percentualUsado(1500, 3000)` → 50; `(9999, 3000)` → 110; `(10, 0)` → 0.
  - `evolucoesRestantes(0, 3000, 6)` → 625; `(3500, 3000, 6)` → 0.
  - `mesDe(new Date('2026-12-01T02:00:00Z'))` → `'2026-11'` (ainda 30/11 em SP); `mesDe(new Date('2026-12-01T03:00:00Z'))` → `'2026-12'`.
- [ ] **Step 2: Run** `npx vitest run tests/ia/franquia.test.ts` → FAIL.
- [ ] **Step 3: Implement** `src/lib/ia/franquia.ts` com as assinaturas acima.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(ia): regras puras da franquia mensal`.

---

### Task 3: Envio de e-mail e avisos de marco

**Files:**
- Create: `src/lib/email/resend.ts`, `src/lib/ia/avisos.ts`
- Modify: `src/lib/ia/repo.ts` (adiciona `createAvisosDeps`), `.env.example`
- Test: `tests/email/resend.test.ts`, `tests/ia/avisos.test.ts`

**Interfaces:**
- Consumes: Task 2 (`marcosAtingidos`, `mesDe`, `custoCentavos`, `cotacaoDolar`, `Marco`, `ConsumoModelo`); `monthStartIso` de `./uso`.
- Produces:
  - `export async function enviarEmail(msg: { para: string[]; assunto: string; texto: string }, opts?: { fetch?: typeof fetch; env?: Record<string, string | undefined> }): Promise<boolean>` — `POST https://api.resend.com/emails` com `Authorization: Bearer RESEND_API_KEY`, corpo `{ from: EMAIL_REMETENTE, to, subject, text }`; sem chave ou `para` vazio → `false` sem chamar; resposta não-2xx ou exceção → `false` (log sem dados pessoais).
  - `export interface AvisosDeps { franquiaCentavos(clinicId: string): Promise<number>; consumo(clinicId: string, desdeIso: string): Promise<ConsumoModelo[]>; reservarAviso(clinicId: string, mes: string, marco: Marco): Promise<boolean>; liberarAviso(clinicId: string, mes: string, marco: Marco): Promise<void>; destinatarios(clinicId: string): Promise<{ clinica: string; emails: string[] }>; enviar(msg: { para: string[]; assunto: string; texto: string }): Promise<boolean>; cotacao: number; appUrl: string }`
  - `export async function verificarAvisosFranquia(clinicId: string, deps: AvisosDeps, now: Date): Promise<void>` — nunca lança (erros só logam). Para cada marco atingido: `reservarAviso` (true = este processo envia); envia; se `enviar` devolver false, `liberarAviso`.
  - `export function textoAviso(marco: Marco, clinica: string, appUrl: string): { assunto: string; texto: string }` — copy:
    - 80: assunto `IA do Sistema Dental: 80% da franquia do mês usada`; texto: `A clínica ${clinica} já usou 80% da IA incluída no plano este mês. Quando chegar a 100%, a gravação e a organização por IA param até o dia 1º. Para não parar, você pode cadastrar sua própria chave da OpenAI em ${appUrl}/configuracoes/ia.`
    - 100: assunto `IA do Sistema Dental: a franquia do mês acabou`; texto: `A IA incluída no plano da clínica ${clinica} acabou este mês. Gravar e organizar evoluções e anamneses por IA voltam no dia 1º. O agente do WhatsApp continua por pouco tempo e depois também para. Para continuar agora, cadastre sua chave da OpenAI em ${appUrl}/configuracoes/ia.`
    - 110: assunto `IA do Sistema Dental: o agente do WhatsApp parou de responder`; texto: `O agente do WhatsApp da clínica ${clinica} parou de responder porque a IA incluída no plano acabou este mês. Os pacientes recebem um aviso de que alguém da clínica vai responder: confira as conversas não lidas em ${appUrl}/mensagens. A IA volta no dia 1º, ou cadastre sua chave da OpenAI em ${appUrl}/configuracoes/ia.`
  - `export function createAvisosDeps(admin: SupabaseClient): AvisosDeps` em `repo.ts`: franquia = `clinics.plan_id → plans.ai_allowance_cents` (sem plano = 0); consumo = `admin.rpc('ia_consumo_plataforma', …)`; reserva = `insert` em `ai_quota_notices` com `ignoreDuplicates` e `.select()` (true se voltou linha); destinatários = nome da clínica + e-mails (`auth.admin.getUserById`) dos `clinic_users` ativos cujo cargo tem `is_owner`; `enviar` = `enviarEmail`; `appUrl` = `process.env.APP_URL`.
- `.env.example`: acrescentar `OPENAI_API_KEY_PLATAFORMA=`, `IA_COTACAO_DOLAR=6`, `RESEND_API_KEY=`, `EMAIL_REMETENTE=` com uma linha de comentário cada.

- [ ] **Step 1: Write the failing tests**
  - `tests/email/resend.test.ts`: sem `RESEND_API_KEY` → `false` e `fetch` não chamado; com chave e `fetch` 200 → `true`, chamado com URL `https://api.resend.com/emails`, header `Authorization: 'Bearer k'` e corpo com `to`, `subject`, `text` e `from` padrão; `fetch` 500 → `false`; `fetch` lançando → `false`.
  - `tests/ia/avisos.test.ts` (deps falsos; franquia 3000, cotação 6; consumo montado para dar o custo desejado):
    - usado 2400 → reserva só 80 e envia 1 e-mail com assunto do 80.
    - usado 3300 → reserva 80, 100, 110; `reservarAviso` devolve false para 80 (já enviado) → envia só 100 e 110.
    - `reservarAviso` sempre false → `enviar` nunca chamado (corrida).
    - `enviar` devolve false → `liberarAviso` chamado com o mesmo `(clinicId, mes, marco)`.
    - franquia 0 → nem consulta consumo nem reserva.
    - `consumo` lança → função resolve sem lançar.
    - `destinatarios` sem e-mails → não envia e libera.
    - mês usado na reserva = `mesDe(now)` e `consumo` recebe `monthStartIso(now)`.
    - `textoAviso(110, 'Clínica X', 'https://app')` contém `https://app/mensagens` e `Clínica X`.
- [ ] **Step 2: Run** `npx vitest run tests/email/resend.test.ts tests/ia/avisos.test.ts` → FAIL.
- [ ] **Step 3: Implement** `enviarEmail`, `textoAviso`, `verificarAvisosFranquia` e `createAvisosDeps`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(ia): e-mail ao Dono nos marcos da franquia`.

---

### Task 4: Fonte da IA por clínica (`obterIa`) e tela de dados

**Files:**
- Modify: `src/lib/ia/conexao.ts`, `src/lib/ia/repo.ts`, `src/lib/ia/uso.ts`, `src/lib/ia/erros.ts`
- Test: `tests/ia/conexao.test.ts`, `tests/ia/erros.test.ts`, `tests/ia/uso.test.ts`

**Interfaces:**
- Consumes: Task 2 (tudo), Task 3 (`verificarAvisosFranquia`, `createAvisosDeps`).
- Produces:
  - `AiDeps` passa a ter: `getStored` devolvendo `{ api_key: string | null; api_key_last4: string | null; model_tier: AiTier; voice_commands: boolean } | null`; `remove(clinicId)` = zera `api_key`/`api_key_last4` (não apaga a linha); `setVoice` faz upsert (cria a linha sem chave se preciso); novos `franquiaCentavos(clinicId): Promise<number>`, `consumoPlataforma(clinicId, desdeIso): Promise<ConsumoModelo[]>`, `platformKey: string | null`, `cotacao: number`.
  - `export type AiAcesso = { ok: true; client: AiClient; model: string; fonte: AiFonte } | { ok: false; motivo: 'sem_ia' | 'franquia_esgotada' }`
  - `export async function obterIa(clinicId: string, deps: AiDeps, uso: UsoIa, now?: Date): Promise<AiAcesso>` — chave própria (api_key não nula) → `fonte 'propria'`, modelo do tier; senão `platformKey` nulo ou franquia 0 → `sem_ia`; senão consumo ≥ `limiteCentavos(franquia, uso)` → `franquia_esgotada`; senão `fonte 'plataforma'`, `TEXT_MODELS.economico`. `getAiForClinic` é removida.
  - `UsageRow` ganha `fonte?: AiFonte`. `recordUsage(admin, clinicId, userId, row)` grava `fonte: row.fonte ?? 'propria'` e, se `row.fonte === 'plataforma'`, chama `verificarAvisosFranquia(clinicId, createAvisosDeps(admin), new Date())` depois do insert (sem deixar falha derrubar a rota).
  - `export type AiView = Awaited<ReturnType<typeof getAiView>>`. `getAiView` devolve: `{ conectado: boolean /* = IA disponível p/ consultório */; chavePropria: boolean; last4: string | null; modelTier: AiTier; usoMes: ReturnType<typeof summarizeUsage>; vozComando: boolean; franquia: null | { incluida: boolean; percentual: number; evolucoesRestantes: number; esgotada: boolean; agenteParado: boolean } }` — `franquia` é `null` quando há chave própria; `incluida` = platformKey presente e franquia > 0. `usoMes` continua com todas as linhas do mês (para a clínica com chave própria).
  - `setVozComando`: ligar exige `obterIa(...,'consultorio')` ok **ou** franquia incluída (mesmo esgotada); desligar sempre ok; sem linha → cria via `setVoice`.
  - `saveAiConnection`: inalterado na validação; ao salvar mantém `voice_commands` existente (upsert não deve zerá-lo).
  - `erros.ts`: `NO_KEY_ERROR` com o texto novo (Global Constraints) e `export const FRANQUIA_ESGOTADA_ERROR = { status: 409, error: '<texto do Global Constraints>' }`; `export function respostaSemIa(motivo: 'sem_ia' | 'franquia_esgotada'): { status: number; body: { error: string; motivo: string } }`.
  - `createAiDeps(admin, opts?)` em `repo.ts` preenche os campos novos (`platformKey = process.env.OPENAI_API_KEY_PLATAFORMA || null`, `cotacao = cotacaoDolar()`, franquia e consumo como em `createAvisosDeps`).

- [ ] **Step 1: Write the failing tests** (atualizar `makeDeps` de `tests/ia/conexao.test.ts` com os campos novos; franquia 3000, cotação 6, platformKey `'sk-plat'`):
  - chave própria → `{ ok: true, fonte: 'propria' }`, `makeClient` com a chave própria, modelo do tier; `consumoPlataforma` não chamado.
  - linha com `api_key: null` e `voice_commands: true` → usa a plataforma (não é "chave própria").
  - sem chave, `platformKey: null` → `{ ok: false, motivo: 'sem_ia' }`.
  - sem chave, franquia 0 → `sem_ia`.
  - consumo 2999 → plataforma, `model === TEXT_MODELS.economico`, `makeClient('sk-plat')`.
  - consumo 3000, `uso 'consultorio'` → `franquia_esgotada`; mesmo consumo, `uso 'whatsapp'` → ok; consumo 3300, `'whatsapp'` → `franquia_esgotada`.
  - `consumoPlataforma` recebe `monthStartIso(now)`.
  - `getAiView`: com chave própria → `chavePropria true`, `franquia null`; sem chave com 2400 usados → `franquia.percentual 80`, `esgotada false`; 3000 → `esgotada true`, `agenteParado false`; 3300 → `agenteParado true`; franquia 0 → `conectado false`, `franquia.incluida false`.
  - `setVozComando(true)` sem chave e franquia incluída → ok e `setVoice` chamado; sem chave e franquia 0 → 409.
  - `remove` (via teste de `repo` se houver, ou do contrato no fake) não apaga a preferência: depois de remover, `getStored` devolve `api_key null` e `voice_commands` preservado.
  - `tests/ia/erros.test.ts`: `respostaSemIa('franquia_esgotada')` → status 409, `error` = texto exato, `motivo 'franquia_esgotada'`; `respostaSemIa('sem_ia')` → texto novo de `NO_KEY_ERROR`.
  - `tests/ia/uso.test.ts`: `summarizeUsage` ignora `fonte` (continua somando tudo).
- [ ] **Step 2: Run** `npx vitest run tests/ia/conexao.test.ts tests/ia/erros.test.ts tests/ia/uso.test.ts` → FAIL.
- [ ] **Step 3: Implement** as mudanças em `conexao.ts`, `repo.ts`, `uso.ts`, `erros.ts`.
- [ ] **Step 4: Run** → PASS. `npx tsc --noEmit` vai acusar os chamadores de `getAiForClinic`: é esperado, resolvidos nas Tarefas 5 e 6 (não fazer commit com o build quebrado: seguir direto para a Tarefa 5 se estiver executando em sequência, ou deixar um `getAiForClinic` provisório que embrulha `obterIa(...,'consultorio')` e devolve `{client, model} | null`, removido na Tarefa 6).
- [ ] **Step 5: Commit** `feat(ia): fonte da IA por clínica com franquia da plataforma`.

---

### Task 5: Rotas de IA do consultório

**Files:**
- Modify: `src/app/api/ia/transcrever/route.ts`, `src/app/api/ia/evolucao/organizar/route.ts`, `src/app/api/ia/anamnese/preencher/route.ts`, `src/app/api/ia/comando/route.ts`
- Test: `tests/ia/rotaComando.test.ts`, `tests/ia/rotaVoz.test.ts` (e os testes de rota existentes que mockam `getAiForClinic`)

**Interfaces:**
- Consumes: `obterIa(clinicId, deps, 'consultorio')`, `respostaSemIa`, `recordUsage` com `fonte: ai.fonte`.
- Produces: rotas respondem 409 com `{ error, motivo }` quando sem IA; todo `recordUsage` dessas rotas leva `fonte`.
- Comando: a preferência continua sendo lida de `getStored(clinicId)?.voice_commands`; sem linha ou `false` → 403 `Comando de voz desativado na clínica` (antes de chamar a IA); a falta de chave própria deixa de ser motivo de recusa.

- [ ] **Step 1: Write the failing tests** — nos testes de rota existentes, trocar o mock de `getAiForClinic` por `obterIa` e acrescentar:
  - transcrever com `obterIa` → `{ ok: false, motivo: 'franquia_esgotada' }` → 409, `body.motivo === 'franquia_esgotada'`, `recordUsage` não chamado.
  - transcrever com fonte plataforma → `recordUsage` chamado com `expect.objectContaining({ fonte: 'plataforma', kind: 'transcricao' })`.
  - comando: linha com `api_key: null, voice_commands: true` e `obterIa` ok → 200; `voice_commands: false` → 403 sem chamar `obterIa`.
- [ ] **Step 2: Run** `npx vitest run tests/ia` → FAIL nos novos.
- [ ] **Step 3: Implement** nas 4 rotas.
- [ ] **Step 4: Run** `npx vitest run tests/ia` → PASS.
- [ ] **Step 5: Commit** `feat(ia): rotas do consultório usam a IA incluída`.

---

### Task 6: Agente do WhatsApp, áudio do WhatsApp e configuração do agente

**Files:**
- Modify: `src/lib/agente/agente.ts`, `src/lib/agente/repo.ts`, `src/lib/messaging/incoming.ts:490-500`, `src/app/api/agente/config/route.ts`, `src/app/api/agente/testar/route.ts`
- Test: `tests/agente/agente.test.ts`, `tests/agente/config.test.ts` (e testes do webhook que mockam a transcrição, se houver)

**Interfaces:**
- Consumes: `obterIa(..., 'whatsapp')`, `AiAcesso`, `mesDe`.
- Produces:
  - `AgentDeps.getAi(clinicId: string): Promise<AiAcesso>`; novo `AgentDeps.reservarAvisoPausa(conversationId: string, mes: string): Promise<boolean>` — no repo: `update conversations set ai_paused_notice_month = mes where id = ? and (ai_paused_notice_month is distinct from mes)` devolvendo se atualizou.
  - `export const TEXTO_IA_PAUSADA = 'Recebemos sua mensagem, em breve alguém da clínica vai te responder.'` em `agente.ts`.
  - `AgentResult` ganha `'paused'`. Fluxo quando `!ai.ok`: `markUnread`; se `motivo === 'franquia_esgotada'` e `reservarAvisoPausa(conv.id, mesDe(now()))` → `sendAgentMessage(conv, TEXTO_IA_PAUSADA)`; retorna `'paused'`; se `sem_ia` → `'no_key'` (como hoje).
  - `usageRow(model, ok, input, output, fonte)` passa `fonte` em todos os `recordUsage` do agente e do `simulateAgent`.
  - `simulateAgent` devolve `'no_key' | 'sem_franquia'` quando indisponível; `api/agente/testar` mapeia `'sem_franquia'` → `respostaSemIa('franquia_esgotada')`.
  - `api/agente/config`: `iaConectada` = `(await obterIa(clinicId, deps, 'whatsapp')).ok || motivo === 'franquia_esgotada'` (a IA existe para a clínica, só está pausada); ligar o agente segue a mesma regra.
  - `incoming.ts` `transcribeAudio`: `obterIa(..., 'whatsapp')`; indisponível → `{ ok: false, reason: 'no_key' }` (comportamento atual); `recordUsage` com `fonte`.
  - Remover o `getAiForClinic` provisório, se a Tarefa 4 o deixou.

- [ ] **Step 1: Write the failing tests** (`tests/agente/agente.test.ts`):
  - `getAi` → `{ ok: false, motivo: 'franquia_esgotada' }` e `reservarAvisoPausa` → true: `markUnread` chamado, `sendAgentMessage` chamado com `TEXTO_IA_PAUSADA`, resultado `'paused'`.
  - mesmo caso com `reservarAvisoPausa` → false: não envia, resultado `'paused'`.
  - `reservarAvisoPausa` recebe `mesDe(now)` (testar com `now` em 2026-12-01T02:00Z → `'2026-11'`).
  - `motivo 'sem_ia'` → `'no_key'`, `reservarAvisoPausa` e `sendAgentMessage` não chamados.
  - resposta normal com fonte plataforma → `recordUsage` com `expect.objectContaining({ kind: 'agente', fonte: 'plataforma' })`.
  - `tests/agente/config.test.ts`: `iaConectada true` quando `obterIa` devolve `franquia_esgotada`; `false` quando `sem_ia`.
- [ ] **Step 2: Run** `npx vitest run tests/agente` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run` (suíte toda) → PASS; `npx tsc --noEmit` limpo.
- [ ] **Step 5: Commit** `feat(agente): agente usa a IA incluída e avisa o paciente quando pausa`.

---

### Task 7: Telas da clínica (IA, faixa de franquia, aviso de IA incluída)

**Files:**
- Modify: `src/app/(dashboard)/configuracoes/ia/page.tsx`, `src/app/(dashboard)/configuracoes/agente/page.tsx` (texto de "IA não conectada"), `src/app/(dashboard)/layout.tsx`, `src/lib/voz/disponibilidade.ts` (se depender de `conectado`), `src/components/ia/useIaStatus.ts`
- Create: `src/components/ia/IaFranquiaBanner.tsx`, `src/components/ia/AvisoIaIncluida.tsx`
- Test: `tests/ia/telaIa.test.ts` (funções puras extraídas para `src/lib/ia/telaIa.ts`)

**Interfaces:**
- Consumes: view de `GET /api/ia/conexao` (Tarefa 4).
- Produces (puras, em `src/lib/ia/telaIa.ts`):
  - `export function faixaFranquia(view: { chavePropria: boolean; franquia: AiView['franquia'] }): null | { nivel: 'atencao' | 'esgotada' | 'agente'; texto: string }` — `null` com chave própria, franquia nula, não incluída ou < 80%. Textos: 80–99% `IA incluída no plano: 80% usada este mês`; ≥100% sem agente parado `A IA incluída no plano acabou este mês — volta no dia 1º`; agente parado `A IA do plano acabou — o agente do WhatsApp está pausado até o dia 1º`.
  - `export function textoUsoFranquia(f: NonNullable<AiView['franquia']>): string` — `X% usada · dá para cerca de N evoluções ditadas` (com `N` = `evolucoesRestantes`); não incluída → `A IA não está incluída no seu plano.`
- Tela de IA:
  - Sem chave própria: título "IA incluída no plano", barra com `percentual`, `textoUsoFranquia`, e um bloco recolhido "Usar minha própria chave da OpenAI (opcional)" com o formulário atual (chave + explicação: sem limite, cobrado pela OpenAI direto na clínica, libera o modelo "Mais caprichado"). O seletor de modelo só aparece com chave própria.
  - Com chave própria: como hoje (Conectado, final da chave, modelo, Uso do mês com custo estimado) + "Remover" com o texto "a clínica volta a usar a IA incluída no plano".
  - Nunca mostrar R$ da franquia.
- `IaFranquiaBanner`: no layout do dashboard ao lado do `WhatsAppBanner`, só para quem tem `configuracoes` leitura (`usePode`); consulta `/api/ia/conexao` a cada 5 min; usa `faixaFranquia`; mesmo visual do `WhatsAppBanner` (âmbar para `atencao`, vermelho para os outros), X esconde até fechar a aba (`sessionStorage` `aviso-ia-franquia-oculto`), link para `/configuracoes/ia`; oculto na própria `/configuracoes/ia`.
- `AvisoIaIncluida`: só para o Dono (`isOwner` do acesso atual) e quando `franquia?.incluida`; cartão dispensável uma vez (`localStorage` `aviso-ia-incluida-visto`): `A inteligência artificial agora vem incluída no seu plano, sem precisar de conta na OpenAI. Ela é fornecida pela OpenAI, que processa os áudios e textos enviados para a IA em nome do Sistema Dental.` + link `Saiba mais` para a ajuda da IA (`/ajuda` na seção `ia`). (Chamada do Claude: não há página de termos no app; o link vai para a ajuda.)
- Hooks `useIaStatus` e `useVozDisponivel` continuam lendo `conectado` (que agora significa "IA disponível"); conferir que nada mais trata `conectado` como "tem chave".

- [ ] **Step 1: Write the failing tests** (`tests/ia/telaIa.test.ts`): `faixaFranquia` para chave própria → null; 79% → null; 80% → `atencao`; 100% → `esgotada`; `agenteParado` → `agente`; não incluída → null. `textoUsoFranquia({ incluida: true, percentual: 40, evolucoesRestantes: 375, ... })` → `40% usada · dá para cerca de 375 evoluções ditadas`; `incluida false` → texto de não incluída.
- [ ] **Step 2: Run** `npx vitest run tests/ia/telaIa.test.ts` → FAIL.
- [ ] **Step 3: Implement** `telaIa.ts`, os dois componentes, a tela de IA e o layout.
- [ ] **Step 4: Run** os testes → PASS; `npx tsc --noEmit` e `npm run lint` limpos; abrir a tela localmente (skill `run`) com e sem chave própria e conferir os dois estados.
- [ ] **Step 5: Commit** `feat(ia): telas da IA incluída no plano`.

---

### Task 8: Admin — franquia no plano e consumo na ficha da clínica

**Files:**
- Modify: `src/lib/plataforma/planos.ts`, `src/lib/plataforma/clinicasRepo.ts`, `src/app/admin/planos/page.tsx`, `src/app/admin/clinicas/[id]/…` (página da ficha), tipos do plano usados por `src/app/api/public/planos/route.ts` (não expor a franquia na rota pública)
- Test: `tests/plataforma/planos.test.ts`

**Interfaces:**
- Produces:
  - `PlanoInput.franquiaIaCentavos: number` — `validarPlano`: inteiro de 0 a 10_000_000; ausente no completo → 0; mensagem `Franquia de IA inválida.`
  - `colunasDoPlano` mapeia para `ai_allowance_cents`; listagem do Admin seleciona e devolve `franquiaIaCentavos`.
  - Ficha da clínica ganha `ia: { franquiaCentavos: number; usadoCentavos: number; percentual: number; chavePropria: boolean }` (consumo do mês via `ia_consumo_plataforma` + `custoCentavos` + `cotacaoDolar`; `chavePropria` = `ai_connections.api_key` não nulo).
  - Formulário de plano: campo "Franquia de IA (R$/mês)" (entrada em reais, guarda centavos, como o preço), com ajuda curta "0 = sem IA incluída".
  - Ficha: linha "IA do mês: R$ X de R$ Y (Z%)" ou "Usa chave própria da OpenAI".

- [ ] **Step 1: Write the failing tests**: `validarPlano({ nome: 'A', precoCentavos: 100 })` → `input.franquiaIaCentavos === 0`; `{…, franquiaIaCentavos: 3000 }` → 3000; `-1`, `1.5`, `'30'` → `{ ok: false, error: 'Franquia de IA inválida.' }`; parcial sem o campo → não aparece no `input`. Teste de `colunasDoPlano({ franquiaIaCentavos: 3000 })` → `{ ai_allowance_cents: 3000 }` (exportar a função se ainda não estiver exportada).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** validação, repo, formulário e ficha; conferir que `api/public/planos` não devolve `ai_allowance_cents`.
- [ ] **Step 4: Run** testes → PASS; `npx tsc --noEmit` limpo.
- [ ] **Step 5: Commit** `feat(admin): franquia de IA no plano e consumo na ficha`.

---

### Task 9: Ajuda e roteiro de homologação

**Files:**
- Modify: `src/content/ajuda/ia.md`, `src/content/ajuda/agente.md` (onde citar a chave como obrigatória), `src/content/ajuda/checklist.md` (se citar a chave)
- Create: `docs/superpowers/specs/2026-12-09-ia-incluida-roteiro-homologacao.md`

- [ ] **Step 1:** Reescrever `ia.md`: "Para que serve" (IA já incluída no plano); "Quanto dá para usar" (franquia mensal, barra de uso, avisos a 80% e 100%, e-mail ao Dono, o que para em 100% e o agente em seguida, volta no dia 1º); "Usar minha própria chave (opcional)" (passos atuais, sem limite, libera "Mais caprichado"); "Seus dados" (a IA é fornecida pela OpenAI, que processa áudios e textos enviados à IA em nome do Sistema Dental; o sistema não guarda áudio). Atualizar as menções nos outros arquivos de ajuda. Rodar `npx vitest run tests/ajuda/manual.test.ts`.
- [ ] **Step 2:** Escrever o roteiro: (A) preparar — rodar `supabase/2026-12-09-ia-incluida.sql` antes do merge; criar projeto e chave na OpenAI com limite de gasto; criar chave Resend; envs `OPENAI_API_KEY_PLATAFORMA`, `IA_COTACAO_DOLAR`, `RESEND_API_KEY`, `EMAIL_REMETENTE` no Coolify (chaves com `$` como "Is Literal"); definir franquia nos planos (inclusive Fundadora). (B) conferir — clínica sem chave dita uma evolução; barra sobe; com franquia baixa (ex. R$ 0,30) forçar 80%/100%/110% e conferir faixa, e-mails e frase ao paciente no WhatsApp; cadastrar chave própria e ver que a franquia some; remover e voltar; Ok Dental sem chave; ficha do Admin. (C) produção só com autorização do dono.
- [ ] **Step 3: Run** `npx vitest run` (suíte toda), `npx tsc --noEmit`, `npm run lint` → tudo verde.
- [ ] **Step 4: Commit** `docs(ia): ajuda e roteiro da IA incluída no plano`.
