# Avaliação pós-consulta: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No dia seguinte a uma consulta concluída, o paciente recebe pelo WhatsApp um link próprio para dar uma nota de 1 a 5.
- Nota de 1 a 3: o paciente conta o que aconteceu, e o comentário vai para uma lista da clínica.
- Qualquer nota: o paciente é convidado a avaliar no Google.

**Architecture:**
- **Regras puras** em `src/lib/avaliacao/*`, testadas com Vitest. Cobrem quem é elegível, os resumos e a validação.
- **Banco:** a tabela `appointment_reviews` guarda os pedidos, criados pelo ciclo de mensagens. O tipo de mensagem novo é `review`.
- **Página pública** `/a/[token]`, sem login, com rotas `POST` limitadas ao token. Segue o padrão do orçamento público.
- **Lado da clínica:**
  - cartão em Mensagens → Automáticas, com o modelo e o link do Google;
  - tela `/relatorios/avaliacoes`, com rotas da equipe.

**Tech Stack:** Next.js 16.2 (App Router; ler `node_modules/next/dist/docs/` antes de criar rotas ou páginas), Supabase (Postgres, service role), Vitest, PGlite (`npm run test:rls`), Tailwind com os tokens de `globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-08-avaliacao-pos-consulta-design.md`. O §6.5 traz decisões de casos de borda e é obrigatório.

## Global Constraints

- **Ambiente:** worktree `c:\Workspace\odontologia-portal`, branch `feat/portal-avaliacao`.
  - Vitest: rodar a partir de `C:/` maiúsculo (`cd C:/Workspace/odontologia-portal && npx vitest run …`).
  - Antes de `npx tsc --noEmit`, rodar `npx next typegen`.
- **SQL:**
  - Tudo em `supabase/2026-12-08-avaliacao.sql`, idempotente, com as mesmas definições acrescentadas no fim de `supabase/schema.sql`, em LF.
  - Cabeçalho: "Rode depois de supabase/2026-12-08-portal-ficha.sql".
- **Dados do paciente:**
  - Nada do paciente em URL (só o token opaco) nem em `console.*`. Os logs levam só `(e as Error).message`.
  - O comentário nunca vai para log.
- **Página e rotas públicas:**
  - nunca devolvem nome, dentista, procedimento nem data da consulta;
  - token fora de `TOKEN_RE` (de `src/lib/orcamentos/links.ts`): 404 sem consultar o banco;
  - respostas por `publicJson` (`src/lib/orcamentos/publicoHttp.ts`).
- **Interface:** cores só pelos tokens (`petroleo*`, `tinta*`, `linha*`, `porcelana*`, `gengiva*`). Textos em pt-BR.
- **Números fixos:**
  - nota baixa é de 1 a 3;
  - o link vale 7 dias;
  - o limite é 1 pedido a cada 3 meses por paciente da clínica;
  - a janela de consultas são os 3 dias anteriores a hoje (de ontem até 3 dias atrás) no fuso da clínica;
  - comentário de até 2000 caracteres;
  - link do Google com `https://` e até 500 caracteres.
- **Textos fixos (copiar exatamente):**
  - **Modelo padrão `review`:** `Olá, {paciente}! Como foi sua consulta na {clinica}? Sua opinião ajuda muito: {avaliacao}`.
  - **Cartão em Mensagens:**
    - título "Avaliação após a consulta";
    - descrição "No dia seguinte à consulta concluída, pede uma nota de 1 a 5. No máximo uma vez a cada 3 meses por paciente.";
    - campo "Link de avaliação do Google";
    - ajuda "No Perfil da Empresa no Google, toque em 'Pedir avaliações' e copie o link.";
    - aviso sem link "Cole o link do Google para convidar os pacientes a avaliar a clínica.";
    - erro do modelo sem a variável "O modelo precisa ter {avaliacao}.";
    - erro do link "Use um link que comece com https://".
  - **Página pública:**
    - "Como foi sua consulta?";
    - notas baixas: "Sentimos muito. Conte o que aconteceu — a clínica vai entrar em contato." e o botão "Enviar". Depois: "Obrigado! A clínica vai entrar em contato." e o botão secundário "Se quiser, avalie também no Google";
    - notas altas: "Que bom! Pode contar isso no Google? Leva menos de um minuto." e o botão "Avaliar no Google";
    - sem link do Google, nas notas altas: "Obrigado pela sua avaliação!";
    - link indisponível: "Este link de avaliação não está mais disponível";
    - link já respondido: "Obrigado pela sua avaliação!".
  - **Tela da clínica:**
    - título "Avaliações";
    - filtros "Para retornar" e "Todas";
    - botão "Marcar como resolvida";
    - resumo com "Nota média", "Respostas", "Taxa de resposta", "Foram ao Google" e "Para retornar".

## Review Focus

1. **Paciente com consulta concluída no dia seguinte e ciclo rodando várias vezes ao dia.** Recebe um só pedido. Teste na Task 2 (regras) e na Task 3 (`dedupe_key` e criação da linha).
2. **Mensagem cancelada ou com falha.** Não bloqueia o paciente por 3 meses nem entra na taxa de resposta. Teste na Task 2 (elegibilidade) e na Task 5 (resumo).
3. **Link aberto duas vezes, ou nota enviada duas vezes por toque duplo.** Só a primeira nota vale e a segunda recebe 409. Teste na Task 4.
4. **Primeiro dia com a opção ligada.** Não pede avaliação de consultas com mais de 3 dias. Teste na Task 2.
5. **Clínica sem link do Google.** Tudo funciona, sem o botão do Google, e a rota de clique responde 404. Teste na Task 4.

---

### Task 1: SQL — tabela de avaliações e tipo `review`

**Files:**
- Create: `supabase/2026-12-08-avaliacao.sql`
- Modify: `supabase/schema.sql` (acréscimo no fim), `tests/integracao/rls/run.mjs` (constante `AVALIACAO` e cenários, no padrão de `FICHA`)

**Interfaces:**
- Produces:
  - **Tabela `appointment_reviews`:**
    - `id UUID PK DEFAULT gen_random_uuid()`
    - `clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE`
    - `patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE`
    - `appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL`
    - `appointment_date DATE NOT NULL` (dia local da consulta)
    - `professional_id UUID REFERENCES professionals(id) ON DELETE SET NULL`
    - `dedupe_key TEXT NOT NULL`
    - `token TEXT NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{43}$')`
    - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`
    - `expires_at TIMESTAMPTZ NOT NULL`
    - `rating SMALLINT CHECK (rating BETWEEN 1 AND 5)`
    - `comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 2000)`
    - `answered_at TIMESTAMPTZ`, `google_clicked_at TIMESTAMPTZ`, `resolved_at TIMESTAMPTZ`
    - `resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL`
    - Restrições: `UNIQUE (clinic_id, dedupe_key)`; `CHECK ((rating IS NULL) = (answered_at IS NULL))`.
  - **Índice:** `(clinic_id, patient_id, created_at DESC)`.
  - **Acesso:** RLS ligada, sem policies, e `REVOKE ALL` de `PUBLIC, anon, authenticated`. Tudo passa pelo service role.
  - **CHECKs:** `message_settings_type_check` e `messages_type_check` recriadas com as listas atuais mais `'review'`. Ler as listas atuais em `supabase/2026-12-08-portal-cuidados.sql`.
  - **Modelos:**
    - `seed_message_settings` ganha a linha `(p_clinic, 'review', FALSE, <modelo padrão>, '{}')`. Recriar a função inteira a partir da versão de `2026-12-08-portal-cuidados.sql`, mantendo o `PERFORM public.seed_care_guides(p_clinic)`.
    - As clínicas que já existem recebem o modelo `review` desligado, com `ON CONFLICT DO NOTHING`.

- [ ] **Step 1: Escrever os cenários de `test:rls`, nos schemas antigo e novo, rodando o SQL duas vezes.** Cada cenário verifica:
  - anon e authenticated não leem nem gravam `appointment_reviews`;
  - o service role insere;
  - um `dedupe_key` repetido na mesma clínica falha;
  - um token repetido falha;
  - um token com formato errado falha;
  - `rating = 6` falha;
  - `rating` sem `answered_at` falha;
  - apagar a consulta deixa `appointment_id` nulo e mantém a linha;
  - `message_settings` aceita `type = 'review'`;
  - toda clínica existente tem a linha `review` com `enabled = false`;
  - uma clínica criada depois recebe a linha `review` e continua recebendo os guias de cuidados.
- [ ] **Step 2: Rodar** `npm run test:rls`. Esperado: FAIL, porque o arquivo ainda não existe.
- [ ] **Step 3: Escrever o SQL e refletir em `schema.sql`.**
- [ ] **Step 4: Rodar** `npm run test:rls`. Esperado: tudo ok.
- [ ] **Step 5: Commit** `feat(avaliacao): tabela de avaliações e mensagem review`.

### Task 2: Regras puras

**Files:**
- Create: `src/lib/avaliacao/regras.ts`
- Test: `tests/avaliacao/regras.test.ts`

**Interfaces:**
- Consumes: `todayYmd` e `zonedDateTime` de `src/lib/messaging/time.ts`.
- Produces:
  - `NOTA_BAIXA_MAX = 3`, `DIAS_VALIDADE = 7`, `MESES_INTERVALO = 3`, `DIAS_JANELA = 3`, `COMENTARIO_MAX = 2000`, `GOOGLE_URL_MAX = 500`
  - `type ConsultaConcluida = { id: string; patient_id: string; professional_id: string | null; start_time: string }`
  - `type PedidoAnterior = { patient_id: string; created_at: string; answered_at: string | null; enviada: boolean }`
  - `type Candidato = { appointmentId: string; patientId: string; professionalId: string | null; dia: string /* AAAA-MM-DD local */; dedupeKey: string }`
  - `janelaConsultas(agora: Date, tz: string): { inicio: Date; fim: Date }`. O intervalo vai do início do dia local de 3 dias atrás até o início do dia local de hoje (exclusivo).
  - `escolherCandidatos(consultas: ConsultaConcluida[], anteriores: PedidoAnterior[], agora: Date, tz: string): Candidato[]`
    - Considera só as consultas dentro da janela.
    - Em cada (paciente, dia local), fica a primeira consulta por `start_time`.
    - A `dedupeKey` é `review:<patient_id>:<AAAA-MM-DD>`.
    - Fica de fora quem tem, nos últimos 3 meses (contando de `agora`), um pedido anterior com `enviada === true` ou `answered_at !== null`.
    - Com mais de um dia elegível para o mesmo paciente na janela, fica só o mais recente, para que um paciente não receba dois pedidos de uma vez.
  - `notaBaixa(n: number): boolean`, verdadeiro quando `n <= 3`.
  - `googleUrlValida(v: unknown): v is string`. Exige string com até 500 caracteres, começando com `https://` e que passe por `new URL`.
  - `modeloValido(t: string): boolean`. Verdadeiro quando o modelo contém `{avaliacao}`.
  - `type LinhaResumo = { rating: number | null; enviada: boolean; google_clicked_at: string | null; resolved_at: string | null }`
  - `resumo(linhas: LinhaResumo[]): { media: number | null; respostas: number; taxa: number | null; google: number; paraRetornar: number }`
    - `media` é a média das notas, com 1 casa decimal.
    - `taxa = respostas ÷ (linhas com enviada || rating != null)`, ou `null` quando o divisor é 0.
    - `paraRetornar` conta as linhas com nota de 1 a 3 e sem `resolved_at`.

- [ ] **Step 1: Escrever os testes**, com tz `America/Sao_Paulo` e agora `2026-12-08T12:00:00Z`.
  - **Janela:** cobre de 05/12 00:00 a 08/12 00:00 local.
  - **Consultas dentro e fora:**
    - uma consulta de 07/12 15:00 local entra;
    - uma de hoje fica de fora;
    - uma de 04/12 fica de fora (sem disparo em massa).
  - **Duas consultas no mesmo dia:** uma só entra, a das 09:00, com a chave `review:p1:2026-12-07`.
  - **Pedido anterior enviado há 2 meses:** o paciente fica de fora.
  - **Pedido anterior com mais de 3 meses:** o paciente entra.
  - **Pedido anterior não enviado e não respondido** (mensagem cancelada): o paciente entra.
  - **Pedido anterior respondido, mesmo com `enviada: false`:** o paciente fica de fora.
  - **Paciente com consultas em 05/12 e 07/12:** fica só 07/12.
  - **`notaBaixa`:** 3 é baixa, 4 não é.
  - **`googleUrlValida`:**
    - aceita `https://g.page/r/abc/review`;
    - recusa `http://x`, `javascript:alert(1)` e uma string com 501 caracteres;
    - recusa `https://` sem host.
  - **`modeloValido`:** um texto sem a variável dá false.
  - **`resumo`**, com as linhas [5 enviada clicou, 2 enviada, nota nula enviada, nota nula não enviada, 3 enviada resolvida]:
    - `media` 3.3;
    - `respostas` 3;
    - `taxa` 0.75;
    - `google` 1;
    - `paraRetornar` 1.
- [ ] **Step 2: Rodar** `npx vitest run tests/avaliacao/regras.test.ts`. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar.** Esperado: PASS.
- [ ] **Step 5: Commit** `feat(avaliacao): regras de quem recebe, resumo e validação`.

### Task 3: Ciclo de mensagens — pedido de avaliação

**Files:**
- Modify:
  - `src/lib/messaging/types.ts` (`MessageType` ganha `'review'`; `TemplateContext` ganha `avaliacao?: string`)
  - `src/lib/messaging/templates.ts` (`TEMPLATE_VARIABLES` ganha `'avaliacao'`; `DEFAULT_TEMPLATES.review` = modelo padrão)
  - `src/lib/messaging/schedule.ts` (`dedupeKey` aceita `'review'` com `parts.reviewKey`; `planMessages` não planeja `review`, porque quem planeja é o ciclo)
  - `src/lib/messaging/cycle.ts` (novo `planejarAvaliacoes`, chamado em `prepareClinic` depois do `upsert` das outras mensagens)
  - `src/components/mensagens/helpers.ts` (`variablesFor`: `avaliacao` só para `review`; `SETTING_ORDER` ganha `review` no fim; `SETTING_META.review` com o título e a descrição fixos; `buildPreviewContext` ganha `avaliacao: 'https://exemplo/a/…'`)
  - qualquer `Record<MessageType, …>` que o `tsc` apontar
- Create: `src/lib/avaliacao/repo.ts` (só o que o ciclo usa)
- Test: `tests/messaging/avaliacao.test.ts`

**Interfaces:**
- Consumes: Task 2 (`escolherCandidatos`, `janelaConsultas`, `DIAS_VALIDADE`, `MESES_INTERVALO`).
- Produces:
  - `planejarAvaliacoes(admin: SupabaseClient, clinicId: string, input: PlanInput, now: Date, gerarToken: () => string): Promise<number>`. Devolve quantas mensagens entraram na fila.
  - Pré-condições: a configuração `review` está ligada e o modelo contém `{avaliacao}`. Senão, devolve 0.
  - **Leituras:**
    - consultas `completed` da clínica com `start_time` na janela (`id, patient_id, professional_id, start_time`);
    - pedidos dos últimos 3 meses + 7 dias (`patient_id, created_at, answered_at, dedupe_key`);
    - `status` das mensagens com essas `dedupe_key`, para calcular `enviada = status === 'sent'`.
  - **Para cada candidato com destino válido**, usando o mesmo `target` das outras mensagens (paciente existe, sem opt-out, com telefone):
    1. Gera o token com `gerarToken()` (`randomBytes(32).toString('base64url')`, como em `src/lib/orcamentos/links.ts`).
    2. Insere a linha em `appointment_reviews` com `expires_at = now + 7 dias` e `appointment_date = dia`.
    3. Se o insert falhar por `dedupe_key` repetida (violação de unicidade), pula o candidato.
    4. Monta o corpo com `renderTemplate(modelo, buildContext({...}))`, com `avaliacao = <base>/a/<token>`. A base é `process.env.PUBLIC_APP_URL || process.env.APP_URL`, como em `linkUrl`.
    5. Insere em `messages` com `type 'review'`, `dedupe_key` do candidato, `scheduled_for = windowStartToday(now, cfg)`, `expires_at = now + 7 dias`, `appointment_id`, `status 'queued'`, `direction 'out'` e `attempts 0`, com `upsert ignoreDuplicates`.
  - **Falhas:** qualquer falha de leitura é logada com `console.error('[cron] avaliacao', clinicId, errorMessage(err))` e devolve 0, sem derrubar o ciclo.
  - **`staleReason`/`cancelStale`:** não cancelam `review` por mudança na consulta. Se `staleReason` olhar a consulta de tipos que não conhece, garantir que `review` fique de fora e testar isso.

- [ ] **Step 1: Escrever os testes**, com um admin falso no padrão de `tests/messaging/portalLinks.test.ts`.
  - **Configuração:**
    - desligada → 0;
    - modelo sem `{avaliacao}` → 0.
  - **Caso feliz** (uma consulta de ontem):
    - uma linha em `appointment_reviews` com token de 43 caracteres e `dedupe_key` `review:p1:2026-12-07`;
    - uma mensagem com o corpo terminando em `/a/<token>` e `type: 'review'`.
  - **`dedupe_key` repetida** (o insert da avaliação devolve erro `23505`): nenhuma mensagem.
  - **Paciente com opt-out:** nada é inserido.
  - **Erro na leitura das consultas:** devolve 0 e não lança.
  - **`planMessages`:** com a configuração `review` ligada, não devolve item `review`.
  - **`renderTemplate`:** substitui `{avaliacao}`.
  - **`variablesFor`:**
    - `variablesFor('review')` inclui `avaliacao`;
    - `variablesFor('confirmation')` não inclui.
- [ ] **Step 2: Rodar** `npx vitest run tests/messaging`. Esperado: os testes novos falham.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** `npx vitest run tests/messaging`, `npx next typegen` e `npx tsc --noEmit`. Esperado: PASS e nenhum erro.
- [ ] **Step 5: Commit** `feat(avaliacao): pedido de avaliação no ciclo de mensagens`.

### Task 4: Página pública e rotas do paciente

**Files:**
- Create:
  - `src/lib/avaliacao/publico.ts` (regras das rotas com deps injetadas)
  - `src/app/a/[token]/page.tsx` (servidor)
  - `src/components/avaliacao/TelaAvaliacao.tsx` (cliente)
  - `src/app/a/[token]/api/nota/route.ts`
  - `src/app/a/[token]/api/comentario/route.ts`
  - `src/app/a/[token]/api/google/route.ts`
- Modify: `src/lib/avaliacao/repo.ts` (deps públicas)
- Test: `tests/avaliacao/publico.test.ts`

**Interfaces:**
- Consumes: Task 2 (`notaBaixa`, `googleUrlValida`, `COMENTARIO_MAX`); `TOKEN_RE`; `publicJson`.
- Produces:
  - `type AvaliacaoPublica = { id: string; clinicaNome: string; googleUrl: string | null; rating: number | null; comment: string | null; expirada: boolean }`. O `googleUrl` vem de `message_settings.config.google_url` do tipo `review` da clínica e só é preenchido quando `googleUrlValida`.
  - `interface AvaliacaoDeps`:
    - `buscar(token: string, agora: Date): Promise<AvaliacaoPublica | null>`;
    - `gravarNota(id: string, nota: number, agora: Date): Promise<boolean>`. Faz `update … where rating is null` e devolve `false` se nada mudou;
    - `gravarComentario(id: string, texto: string): Promise<boolean>`. Faz `update … where comment is null and rating <= 3`;
    - `registrarGoogle(id: string, agora: Date): Promise<void>`. Grava só se `google_clicked_at` for nulo.
  - `type TelaPublica = { kind: 'indisponivel' } | { kind: 'respondida' } | { kind: 'aberta'; clinicaNome: string; temGoogle: boolean }`
  - `telaAvaliacao(token: string, agora: Date, deps: AvaliacaoDeps): Promise<TelaPublica>`
    - token inválido, inexistente ou expirado → `indisponivel`;
    - nota já dada e comentário já enviado ou não cabível → `respondida`;
    - nota baixa já dada e comentário ainda não enviado → `aberta`, para o paciente terminar.
  - `enviarNota(token: string, body: unknown, agora: Date, deps): Promise<{ status: number; body: Record<string, unknown> }>`
    - nota inteira de 1 a 5;
    - 200 devolve `{ ok: true, baixa: boolean, googleUrl: string | null }`;
    - 404 para token inválido ou expirado;
    - 409 para nota já dada;
    - 422 para corpo inválido.
  - `enviarComentario(token, body, agora, deps)`
    - texto aparado, de 1 a 2000 caracteres;
    - 200 devolve `{ ok: true }`;
    - 409 quando o comentário já existe ou a nota não é baixa;
    - 404 e 422 como em `enviarNota`.
  - `clicarGoogle(token, agora, deps)`
    - 200 devolve `{ ok: true, url }`;
    - 404 quando não há link do Google ou o token é inválido.
  - **Página:**
    - `robots: { index: false, follow: false }`;
    - mostra o nome da clínica e os textos fixos;
    - estrelas grandes acessíveis (`button` com `aria-label` "Nota 1 de 5" e assim por diante);
    - a nota é gravada ao tocar na estrela;
    - o botão do Google abre o link com `window.open(url, '_blank', 'noopener')` logo no clique (o link já veio de `enviarNota`) e dispara o `POST /google` sem esperar a resposta.

- [ ] **Step 1: Escrever os testes**, com deps falsas.
  - **Token:** formato inválido → 404 sem chamar `buscar`; expirado → 404.
  - **`enviarNota`:**
    - nota 0 → 422;
    - nota "5" (texto) → 422;
    - nota 2 → `baixa: true`;
    - nota 5 → `baixa: false` e a `googleUrl` da clínica;
    - segunda nota → 409.
  - **`enviarComentario`:**
    - depois de uma nota 4 → 409;
    - depois de uma nota 2 → 200;
    - um segundo comentário → 409;
    - texto com 2001 caracteres → 422;
    - texto só com espaços → 422.
  - **`clicarGoogle`:** sem link → 404.
  - **Respostas sem dados pessoais:** nenhuma resposta contém o nome do paciente nem o do dentista. As deps falsas guardam esses dados, e o teste confere com `JSON.stringify`.
  - **`telaAvaliacao`:** cobrir `indisponivel`, `respondida` e `aberta`, incluindo a nota baixa sem comentário.
- [ ] **Step 2: Rodar** os testes. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** `npx vitest run tests/avaliacao`, `npx next typegen` e `npx tsc --noEmit`. Esperado: PASS e nenhum erro.
- [ ] **Step 5: Commit** `feat(avaliacao): página pública de avaliação`.

### Task 5: Lado da clínica — cartão em Mensagens e tela Avaliações

**Files:**
- Modify:
  - `src/components/mensagens/TabAutomaticas.tsx` e `src/components/mensagens/helpers.ts`:
    - o cartão `review` ganha o campo "Link de avaliação do Google", gravado em `config.google_url`, com validação por `googleUrlValida` e os textos fixos;
    - salvar com o modelo sem `{avaliacao}` é recusado com o texto fixo;
    - sem link, o cartão mostra o aviso fixo;
    - `configToForm` e `validateConfig` cobrem `review`.
  - `src/components/mensagens/ModalEnviarWhatsApp.tsx`: confirmar que `review` não aparece no envio manual.
  - `src/app/(dashboard)/relatorios/page.tsx`: link ou aba "Avaliações" para `/relatorios/avaliacoes`.
- Create:
  - `src/app/(dashboard)/relatorios/avaliacoes/page.tsx` (cliente)
  - `src/app/api/avaliacoes/route.ts` (GET)
  - `src/app/api/avaliacoes/[id]/route.ts` (PATCH para resolver)
  - `src/lib/avaliacao/equipe.ts` (lógica das rotas, com deps)
- Test: `tests/avaliacao/equipe.test.ts`, `tests/messaging/mensagens-helpers.test.ts` (estender)

**Interfaces:**
- Consumes: Task 2 (`resumo`, `notaBaixa`, `googleUrlValida`, `modeloValido`).
- Produces:
  - `GET /api/avaliacoes?de=AAAA-MM-DD&ate=AAAA-MM-DD&filtro=retornar|todas`
    - usa `withClinic(…, { modulo: 'relatorios', nivel: 'read' })`;
    - devolve `{ resumo, itens: { id, appointment_date, paciente: { id, nome, whatsapp }, dentista: string | null, rating, comment, answered_at, google_clicked_at, resolved_at, paraRetornar: boolean }[], podeResolver: boolean }`;
    - lista só os pedidos respondidos (`rating` não nulo); o resumo considera todos os pedidos do período;
    - sem `de` e `ate`, usa o mês corrente no fuso da clínica;
    - `enviada` vem do status da mensagem com a mesma `dedupe_key`;
    - `podeResolver = pode(permissões, 'pacientes', 'write')`.
  - `PATCH /api/avaliacoes/[id]` com `{ resolvida: true }`
    - usa `withClinic(…, { modulo: 'pacientes', nivel: 'write' })`;
    - só resolve um pedido da clínica com nota de 1 a 3;
    - grava `resolved_at` e `resolved_by`;
    - 404 quando o pedido é de outra clínica ou não existe;
    - 409 quando a nota não é baixa;
    - 200 devolve `{ ok: true }`.
  - **Tela:**
    - título "Avaliações";
    - cartões de resumo com os rótulos fixos;
    - filtro "Para retornar" (o padrão quando `paraRetornar > 0`) ou "Todas";
    - seletor de mês;
    - cada item mostra a data, o paciente (link para `/pacientes/<id>`), o dentista, as estrelas e o comentário;
    - nos itens para retornar, o botão "Marcar como resolvida" (quando `podeResolver`) e o atalho WhatsApp (`wa.me`, com o helper que já existe em `src/lib/portal/whatsapp.ts` ou o equivalente).

- [ ] **Step 1: Escrever os testes**, com deps falsas.
  - **Lista e resumo:** a lista traz só os pedidos respondidos; o resumo usa todas as linhas do período.
  - **Isolamento:** a lista nunca traz um pedido de outra clínica (as deps recebem o `clinicId`, e o teste confere isso).
  - **Resolver:**
    - um pedido de outra clínica → 404;
    - nota 5 → 409;
    - nota 2 → grava `resolved_by` com o usuário.
  - **`validateConfig('review')`:**
    - `http://x` → erro fixo;
    - vazio → ok, sem link.
  - **Salvar `review`:** com o modelo sem `{avaliacao}`, devolve o erro fixo.
- [ ] **Step 2: Rodar** os testes. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Ler antes uma rota existente com `withClinic` (de `@/lib/ia/rotas`), como `src/app/api/portal/cuidados/guias/route.ts`.
- [ ] **Step 4: Rodar** `npx vitest run tests/avaliacao tests/messaging`, `npx next typegen`, `npx tsc --noEmit` e `npx eslint` nos arquivos tocados. Esperado: PASS e nenhum erro novo.
- [ ] **Step 5: Commit** `feat(avaliacao): cartão em Mensagens e tela de avaliações`.

### Task 6: Ajuda e roteiro de homologação

**Files:**
- Modify: `src/content/ajuda/config-mensagens.md`, com a seção "Avaliação após a consulta". Os testes exigem o número atual de capítulos, então não criar um capítulo novo.
- Create: `docs/superpowers/specs/2026-12-08-avaliacao-roteiro-homologacao.md`

O roteiro começa com **"PRIMEIRO O SQL, DEPOIS O DEPLOY"** e cobre estes passos, cada um conferido contra o código:
- **A.** Rodar o SQL.
- **B.** Ligar o cartão, colar o link do Google e ver o erro com `http://`.
- **C.** Tentar salvar o modelo sem `{avaliacao}` e ver o erro.
- **D.** Concluir uma consulta de teste e esperar o ciclo. Para não esperar um dia, mudar `start_time` para ontem na homologação, com o SQL exato.
- **E.** Abrir o link, dar nota 2, escrever o comentário e ver o botão do Google.
- **F.** Abrir de novo e ver "Obrigado pela sua avaliação!".
- **G.** Com outro paciente, dar nota 5 e tocar em "Avaliar no Google".
- **H.** Na tela Avaliações, conferir o resumo, o filtro "Para retornar", "Marcar como resolvida" e o atalho WhatsApp.
- **I.** Com um usuário sem permissão de pacientes, conferir que o botão de resolver não aparece.
- **J.** Conferir que o mesmo paciente não recebe outro pedido no dia seguinte.
- **K.** Desligar o cartão e conferir que nada mais é pedido.
- **L.** Produção.

- [ ] **Step 1: Escrever a ajuda e o roteiro.**
- [ ] **Step 2: Rodar** `npx vitest run` (suíte completa). Esperado: PASS.
- [ ] **Step 3: Commit** `docs(avaliacao): ajuda e roteiro de homologação`.
