# Portal do paciente, parte 2 (cuidados pós-procedimento): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quando um tratamento que casa com um guia de cuidados é concluído, a clínica envia os cuidados com um clique, ou automaticamente se tiver ligado essa opção. O paciente recebe o link do portal no WhatsApp e lê o texto em "Docs e cuidados".

**Architecture:**
- **Regras puras** em `src/lib/portal/cuidados/*`, testadas com Vitest: correspondência por palavra-chave, texto formatado, validação dos guias e decisões do envio.
- **Acesso a dados** por um objeto de dependências (`CuidadosDeps`) que usa o cliente admin.
- **Rotas da equipe** em `src/app/api/portal/cuidados/*`. A rota `concluidos` atende os três caminhos de conclusão: aba Tratamentos, evolução e voz.
- **Envio de WhatsApp:** reaproveita `sendManual`, com o novo tipo `care` e o modelo de `message_settings`.
- **Lado do paciente:** estende `PortalDeps` e a página `/p/[token]/docs`.

**Tech Stack:** Next.js 16.2 (App Router; ler `node_modules/next/dist/docs/` antes de criar rotas ou páginas), Supabase (Postgres, service role), Vitest, PGlite (`npm run test:rls`), Tailwind com os tokens de `globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-08-portal-cuidados-design.md`. Ele parte de `docs/superpowers/specs/2026-12-04-portal-do-paciente-design.md`, §7. O plano da parte 1 (`docs/superpowers/plans/2026-12-04-portal-do-paciente-parte-1.md`) serve de referência para os padrões já usados.

## Global Constraints

- **Ambiente:**
  - Trabalhar na worktree `c:\Workspace\odontologia-portal`, branch `feat/portal-cuidados`. Os `node_modules` já existem.
  - Rodar o Vitest a partir de `C:/` maiúsculo: `cd C:/Workspace/odontologia-portal && npx vitest run …`.
  - Antes de `npx tsc --noEmit`, rodar `npx next typegen`. Sem isso aparecem erros falsos de tipos de rota.
- **SQL:**
  - Tudo vai em `supabase/2026-12-08-portal-cuidados.sql`, idempotente (pode rodar duas vezes sem erro e sem duplicar), com as mesmas definições refletidas em `supabase/schema.sql`.
  - Cabeçalho: "Rode depois de supabase/2026-12-07-bloqueios-agenda.sql".
  - Terminações de linha LF.
- **Dados do paciente e acesso:**
  - Nada do paciente (nome, telefone, data de nascimento, ids) em URL ou em `console.*`. No portal, a URL só leva o token opaco e o id do cuidado.
  - Toda leitura do portal filtra por `clinic_id` **e** `patient_id` da sessão.
  - Toda rota da equipe filtra por `clinic_id` (de `withClinic`) e confere os ids recebidos contra a clínica.
- **Interface:**
  - Cores só pelos tokens (`bg-petroleo`, `text-tinta`, `bg-gengiva`, `border-linha`, `bg-porcelana-2`…), nunca hex solto.
  - Textos de tela em português do Brasil.
  - Nunca duas janelas (modais) abertas ao mesmo tempo. O aviso de cuidados vem sempre **depois** da baixa de material.
- **Permissões:**
  - `concluidos` e `enviar`: `withClinic(…, { modulo: 'prontuario', nivel: 'write' })`.
  - Guias: `configuracoes`, `read` para GET e `write` para gravar.
  - No cliente, uma resposta 403 ou qualquer falha da rota `concluidos` **não mostra erro**: o aviso só não aparece.
- **Textos fixos (copiar exatamente):**
  - Modelo `care`: `Olá, {paciente}! Seguem os cuidados após seu procedimento na {clinica}: {portal}`
  - Aviso: `Enviar cuidados de <título> para <primeiro nome>?`, com os botões `Enviar` e `Agora não`
  - Salvo sem WhatsApp: `Cuidados salvos no portal, mas o WhatsApp não foi enviado.`
  - Automático: `Cuidados de <título> enviados para <primeiro nome>.`
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **O mesmo tratamento concluído duas vezes** (concluído, volta para "em andamento", concluído de novo): o guia não é sugerido nem enviado de novo para aquele tratamento. Teste na Tarefa 3 (`não repete guia já enviado para o tratamento`).
2. **Tratamento de outra clínica ou ainda não concluído** enviado à rota `concluidos` (id trocado no navegador): é ignorado em silêncio. Teste na Tarefa 3.
3. **Guia editado depois do envio:** o paciente continua vendo o texto que recebeu. Teste na Tarefa 3 (`grava cópia do título e do corpo`) e na Tarefa 6 (a página lê `patient_care_guides`, nunca `care_guides`).
4. **Texto do guia com `<script>`, `<img onerror>` ou `[link](javascript:…)`:** aparece como texto e nunca é interpretado. Teste na Tarefa 2 (`blocosDoTexto` mantém tudo literal) e na Tarefa 6 (a página usa os blocos, nunca `dangerouslySetInnerHTML`).
5. **Evolução com duas extrações e um implante:** sai um aviso por guia (dois, não três), depois das baixas de material, um de cada vez. Teste na Tarefa 2 (`acharGuias` agrupa) e checagem manual no roteiro (Tarefa 7).

---

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `supabase/2026-12-08-portal-cuidados.sql` (+ `schema.sql`) | tabelas, CHECKs, modelos iniciais, `seed_*`, `excluir_paciente`, evolução v2 |
| `docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md` | rascunhos para o dentista revisar (o mesmo texto que vai no SQL) |
| `tests/integracao/rls/run.mjs` | cenário de banco da parte 2 |
| `src/lib/portal/cuidados/regras.ts` | `casaGuia`, `acharGuias`, `validarGuia` (puro) |
| `src/lib/portal/cuidados/texto.ts` | `blocosDoTexto`: markdown mínimo em blocos (puro) |
| `src/lib/portal/cuidados/envio.ts` | `enviarCuidado`, `processarConcluidos` (com dependências injetadas) |
| `src/lib/portal/cuidados/repo.ts` | `createCuidadosDeps(admin)` |
| `src/lib/portal/cuidados/cliente.ts` | chamadas do navegador às rotas (`pedirCuidados`, `enviarCuidadoCliente`) |
| `src/lib/portal/config.ts` | `cuidados_automatico` |
| `src/lib/messaging/{types,templates,manual}.ts`, `src/components/mensagens/helpers.ts` | tipo `care` |
| `src/app/api/portal/cuidados/{concluidos,enviar,guias,guias/[id]}/route.ts` | rotas da equipe |
| `src/components/cuidados/{AvisoCuidados,AvisoEnviados,TextoCuidado}.tsx` | aviso, aviso rápido do automático, texto formatado |
| `src/components/configuracoes/SecaoCuidados.tsx` | Configurações → Portal → Cuidados |
| `src/components/paciente/{TabTratamentos,PortalDoPaciente}.tsx` | gatilho na aba e botão manual |
| `src/components/agenda/ModalEvolucao.tsx`, `src/app/api/evolucoes/route.ts`, `src/lib/ia/evolucao/salvar.ts` | gatilho na evolução |
| `src/store/vozStore.ts`, `src/lib/voz/pendencias.ts`, `src/components/voz/PainelVoz.tsx` | pendência de cuidados na voz |
| `src/lib/portal/repo.ts`, `src/app/p/[token]/docs/page.tsx`, `src/app/p/[token]/cuidados/[id]/page.tsx`, `src/components/portal/AtalhosInicio.tsx` | lado do paciente |
| `tests/portal/cuidados*.test.ts`, `tests/voz/*`, `tests/portal/isolamento.test.ts` | testes |

---

### Task 1: SQL, textos-rascunho e testes de banco

**Files:**
- Create: `supabase/2026-12-08-portal-cuidados.sql`, `docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md`
- Modify: `supabase/schema.sql`, `tests/integracao/rls/run.mjs`

**Interfaces:**
- Produces (SQL):
  - **`care_guides`**:
    - colunas `(id UUID PK DEFAULT gen_random_uuid(), clinic_id UUID NOT NULL → clinics ON DELETE CASCADE, titulo TEXT NOT NULL, palavras_chave TEXT[] NOT NULL DEFAULT '{}', exclusoes TEXT[] NOT NULL DEFAULT '{}', corpo TEXT NOT NULL, ativo BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    - índice único `(clinic_id, lower(titulo))`;
    - RLS ligada, **sem policies**, e `REVOKE ALL … FROM PUBLIC, anon, authenticated`.
  - **`patient_care_guides`**:
    - colunas `(id UUID PK, clinic_id UUID NOT NULL → clinics ON DELETE CASCADE, patient_id UUID NOT NULL → patients ON DELETE CASCADE, guide_id UUID → care_guides ON DELETE SET NULL, treatment_ids UUID[] NOT NULL DEFAULT '{}', titulo TEXT NOT NULL, corpo TEXT NOT NULL, via TEXT NOT NULL CHECK (via IN ('aviso','automatico','manual')), sent_by UUID NULL, sent_at TIMESTAMPTZ NOT NULL DEFAULT now())`;
    - índice `(clinic_id, patient_id, sent_at DESC)`;
    - RLS e revoke iguais aos de `care_guides`.
  - **CHECKs e configuração de mensagens:**
    - Recriar os CHECKs: `message_settings_type_check` com `'care'` a mais, e `messages_type_check` com `'care'` a mais, a partir da lista atual de `schema.sql:2192`.
    - `INSERT INTO message_settings (clinic_id, type, enabled, template, config) SELECT id, 'care', true, '<texto do modelo care>', '{}' FROM clinics ON CONFLICT (clinic_id, type) DO NOTHING`.
  - **Modelos iniciais:**
    - `seed_care_guides(p_clinic UUID) RETURNS VOID` insere os três modelos com `ON CONFLICT DO NOTHING` (pelo índice único de título):
      - Extração: palavras `{extração,exodontia,exo}`, sem exclusões;
      - Implante: palavras `{implante}`, exclusões `{remoção de implante,explante}`;
      - Clareamento: palavras `{clareamento}`, sem exclusões.
    - O corpo de cada modelo é o rascunho do arquivo de textos.
    - Grant só para `service_role`.
    - Rodar a função para todas as clínicas existentes.
  - **`seed_message_settings(p_clinic)`:** redefinir com o corpo de `2026-12-04-portal-paciente.sql:250` mais a linha `care`, terminando com `PERFORM public.seed_care_guides(p_clinic);`. Assim a clínica nova ganha os guias sem mexer na função de cadastro.
  - **`excluir_paciente`:** redefinir com o corpo atual (`2026-12-04-portal-paciente.sql`, perto da linha 322), acrescentando `'patient_care_guides'` na lista `NOT IN` da verificação.
  - **Evolução v2:**
    - `save_evolution_with_actions_v2(<mesmos 9 parâmetros>) RETURNS JSONB` devolve `{"id": <uuid da evolução>, "concluidos": [<uuid>, …]}`.
    - O corpo é o atual de `save_evolution_with_actions` (`schema.sql:1977`), mais um array que recebe o id de cada tratamento cujo status passou a `'completed'` nesta chamada: `tratamento` com `v_new_status = 'completed'` e o `id` do `tratamento_novo` inserido com `'completed'`.
    - Grant igual ao da função antiga.
  - **Evolução antiga:** `save_evolution_with_actions` é redefinida com a **mesma assinatura e retorno UUID**, como capa: `RETURN (public.save_evolution_with_actions_v2(…)->>'id')::uuid;`. Assim o código atual continua funcionando entre o SQL e o deploy.

- [ ] **Step 1: Textos-rascunho**
  - Escrever `2026-12-08-cuidados-textos-rascunho.md` com os três textos, cada um com 8 a 14 linhas em linguagem simples, usando só `**negrito**`, linhas `- ` e parágrafos.
  - Temas: sangramento e compressa, gelo, alimentação, higiene, remédios só como o dentista receitou, e sinais para procurar a clínica (sangramento que não para, febre, inchaço que aumenta depois de 3 dias, dor forte).
  - No topo do arquivo: **"RASCUNHO, precisa de revisão de um dentista antes de rodar o SQL na produção."**
- [ ] **Step 2: Cenário de banco que falha**
  - Em `run.mjs`, criar `export const CUIDADOS = ler(path.join(REPO, 'supabase/2026-12-08-portal-cuidados.sql'))`.
  - Criar `await cenario('Portal: cuidados (banco novo + arquivo 2x)', …)` com `novoBanco(SCHEMA_NOVO)`, rodando `PORTAL` uma vez e `CUIDADOS` duas vezes. O cenário verifica:
    - `anon` e `authenticated` não leem nem gravam `care_guides` e `patient_care_guides`;
    - cada clínica tem exatamente 3 guias e 1 linha `message_settings` do tipo `care`, mesmo depois da segunda execução;
    - `seed_message_settings` numa clínica nova cria a linha `care` e os 3 guias;
    - `messages` aceita `type='care'`;
    - `excluir_paciente` de um paciente que só tem uma linha em `patient_care_guides` exclui o paciente e apaga essa linha;
    - `save_evolution_with_actions_v2` com uma ação `tratamento` `planned→completed` e um `tratamento_novo` `completed` devolve `concluidos` com os dois ids, e uma ação `in_progress` fica fora;
    - `save_evolution_with_actions` (a antiga) com as mesmas ações devolve um UUID igual ao `id` da evolução gravada.
  - Acrescentar `CUIDADOS` depois de `PORTAL` nas duas cadeias de banco antigo (`run.mjs:1515` e `:1634`).
- [ ] **Step 3:** `npm run test:rls` → FAIL, porque o arquivo não existe.
- [ ] **Step 4:** Escrever o SQL, no estilo de cabeçalho de `2026-12-04-portal-paciente.sql`, e refletir tudo em `schema.sql`.
- [ ] **Step 5:** `npm run test:rls` → todos os cenários OK, inclusive os antigos.
- [ ] **Step 6: Commit:** `feat(cuidados): tabelas, modelos iniciais, evolução v2 e testes de banco`.

---

### Task 2: Regras puras: correspondência, texto formatado, validação, configuração e tipo `care`

**Files:**
- Create: `src/lib/portal/cuidados/regras.ts`, `src/lib/portal/cuidados/texto.ts`
- Modify:
  - `src/lib/portal/config.ts`
  - `src/lib/messaging/types.ts`, `src/lib/messaging/templates.ts`, `src/lib/messaging/manual.ts`
  - `src/components/mensagens/helpers.ts`, além de qualquer `Record<MessageType, …>` que o `tsc` apontar
- Test: `tests/portal/cuidadosRegras.test.ts`, `tests/portal/cuidadosTexto.test.ts`, `tests/portal/config.test.ts` (a existente), `tests/messaging/*` (a que cobre `sendManual`)

**Interfaces:**
- Produces:
  - `type GuiaCuidado = { id: string; titulo: string; palavras_chave: string[]; exclusoes: string[]; corpo: string; ativo: boolean }`
  - `casaGuia(procedimento: string, guia: GuiaCuidado): boolean`:
    - texto e termos passam por `semAcento` e são quebrados em palavras por `/[^a-z0-9]+/`;
    - um termo casa quando suas palavras aparecem **em sequência** nas palavras do procedimento;
    - casa se algum termo de `palavras_chave` casar e nenhum de `exclusoes` casar;
    - guia inativo nunca casa.
  - `acharGuias(tratamentos: { id: string; procedure: string }[], guias: GuiaCuidado[]): { guia: GuiaCuidado; treatment_ids: string[] }[]`: um item por guia, na ordem dos guias, sem guias vazios.
  - `validarGuia(raw: unknown): { ok: true; guia: Omit<GuiaCuidado, 'id'> } | { ok: false; error: string }`:
    - `titulo`: de 1 a 60 caracteres, sem espaços nas pontas;
    - `palavras_chave`: de 1 a 20 termos, cada um de 1 a 40 caracteres, com vazios e duplicados removidos;
    - `exclusoes`: de 0 a 20 termos, com a mesma regra de tamanho;
    - `corpo`: de 1 a 4000 caracteres;
    - `ativo`: boolean, com padrão `true`.
    - Aceita os termos como array ou como string separada por vírgula.
    - Mensagens de erro: `Informe o título.`, `Informe ao menos uma palavra-chave.`, `Texto dos cuidados vazio ou muito longo.`.
  - `type Parte = { texto: string; negrito: boolean }`; `type Bloco = { tipo: 'paragrafo'; partes: Parte[] } | { tipo: 'lista'; itens: Parte[][] }`; `blocosDoTexto(corpo: string): Bloco[]`:
    - uma linha em branco separa blocos;
    - linhas seguidas que começam com `- ` formam uma lista;
    - `**x**` vira negrito, e um `**` sem par fica literal;
    - todo o resto é texto literal.
  - `PortalConfig` ganha `cuidados_automatico: boolean`, com padrão `false`, normalizado e validado como boolean.
  - Tipo `care`:
    - `MessageType` ganha `'care'`;
    - `DEFAULT_TEMPLATES.care` recebe o texto do modelo `care` das Global Constraints;
    - `SETTING_META.care = { title: 'Cuidados após o procedimento', description: 'Mensagem com o link do portal quando a clínica envia os cuidados.' }`;
    - `care` entra em `SETTING_ORDER`, e as variáveis aceitas são as de `budget` mais `{portal}`;
    - `sendManual` aceita `kind: 'manual' | 'budget' | 'care'`, e `ManualRow.type` também;
    - o ciclo automático (`cycle`/`schedule`) **ignora** `care`, como já ignora `budget`.

- [ ] **Step 1: Testes que falham**
  - `casaGuia`:
    - casam com Extração: `'Exo 48'`, `'EXTRAÇÃO do 38'` e `'exodontia'`;
    - não casam com Extração: `'exótico'` e `'Endo'`;
    - `'Implante 36'` casa com Implante, e `'Remoção de implante'` e `'Explante'` não casam;
    - a palavra-chave `'dente siso'` casa com `'extração dente siso 18'` e não casa com `'siso dente'`;
    - guia `ativo:false` → `false`.
  - `acharGuias`: com `[{id:'a',procedure:'Exo 18'},{id:'b',procedure:'Exo 28'},{id:'c',procedure:'Implante 36'}]` e os três guias, devolve dois itens, Extração com `['a','b']` e Implante com `['c']`.
  - `validarGuia`:
    - `{titulo:' Siso ', palavras_chave:'siso, siso, ', corpo:'x'}` → `ok`, com `titulo` `'Siso'` e `palavras_chave` `['siso']`;
    - sem palavras → `Informe ao menos uma palavra-chave.`;
    - corpo com 4001 caracteres → erro.
  - `blocosDoTexto`:
    - `'Oi **forte** fim'` → um parágrafo com partes `Oi ` (normal), `forte` (negrito) e ` fim` (normal);
    - `'- a\n- b\n\nfim'` → uma lista de dois itens e um parágrafo;
    - `'<script>alert(1)</script>'` → um parágrafo cuja única parte tem exatamente esse texto;
    - `'a **b'` → texto literal `a **b`.
  - `config.test.ts`: `normalizePortalConfig({})` tem `cuidados_automatico: false`, e `validatePortalConfig` com `cuidados_automatico: 'sim'` → `ok:false`.
  - Teste de `sendManual` com `kind: 'care'`: a linha entregue tem `type: 'care'`.
- [ ] **Step 2:** `npx vitest run tests/portal tests/messaging` → FAIL.
- [ ] **Step 3:** Implementar os itens acima e rodar `npx next typegen && npx tsc --noEmit` até ficar limpo.
- [ ] **Step 4:** `npx vitest run tests/portal tests/messaging` → PASS.
- [ ] **Step 5: Commit:** `feat(cuidados): correspondência, texto formatado e tipo de mensagem care`.

---

### Task 3: Envio e rotas da equipe

**Files:**
- Create:
  - `src/lib/portal/cuidados/envio.ts`, `src/lib/portal/cuidados/repo.ts`
  - `src/app/api/portal/cuidados/concluidos/route.ts`, `src/app/api/portal/cuidados/enviar/route.ts`
  - `src/app/api/portal/cuidados/guias/route.ts`, `src/app/api/portal/cuidados/guias/[id]/route.ts`
- Test: `tests/portal/cuidadosEnvio.test.ts`, `tests/portal/cuidadosRotas.test.ts`

**Interfaces:**
- Consumes: `GuiaCuidado`, `acharGuias` e `validarGuia` (Tarefa 2); `garantirLinkPortal` e `portalUrl` (`src/lib/portal/links.ts`); `sendManual` e `createManualDeps`; `renderTemplate`, `buildContext` e `DEFAULT_TEMPLATES`; `normalizePortalConfig`; o RPC `modulo_no_plano`, como em `src/app/api/portal/pacientes/[id]/route.ts`.
- Produces:
  - `type ViaCuidado = 'aviso' | 'automatico' | 'manual'`
  - `type SugestaoCuidado = { patient_id: string; paciente_nome: string /* primeiro nome */; guide_id: string; titulo: string; treatment_ids: string[] }`
  - `type ResultadoEnvio = { resultado: 'enviado' } | { resultado: 'salvo_sem_whatsapp'; aviso: string; link: string } | { resultado: 'sem_acesso'; titulo: string; corpo: string }`
  - `type RespostaConcluidos = { modo: 'aviso'; sugestoes: SugestaoCuidado[] } | { modo: 'automatico'; enviados: (SugestaoCuidado & ResultadoEnvio)[] }`
  - `interface CuidadosDeps`:
    - `tratamentosConcluidos(clinicId: string, ids: string[]): Promise<{ id: string; patient_id: string; procedure: string }[]>`, que retorna só os da clínica com `status='completed'`;
    - `guiasAtivos(clinicId: string): Promise<GuiaCuidado[]>`;
    - `guia(clinicId: string, id: string): Promise<GuiaCuidado | null>`;
    - `jaEnviados(clinicId: string, guideId: string, treatmentIds: string[]): Promise<Set<string>>`, com os ids de tratamento já cobertos por uma linha desse guia;
    - `paciente(clinicId: string, id: string): Promise<{ id: string; name: string; birthdate: string | null } | null>`;
    - `portalAtivo(clinicId: string): Promise<{ ligado: boolean; automatico: boolean; clinicaNome: string; tz: string; modeloCare: { enabled: boolean; template: string } | null }>`, onde `ligado` é a configuração do portal **e** o plano;
    - `gravarEnvio(row: { clinic_id: string; patient_id: string; guide_id: string; treatment_ids: string[]; titulo: string; corpo: string; via: ViaCuidado; sent_by: string | null }): Promise<void>`;
    - `garantirLink(clinicId: string, patientId: string): Promise<string /* url */>`;
    - `mandarWhatsApp(clinicId: string, patientId: string, body: string): Promise<{ ok: true } | { ok: false; error: string }>`, que usa `sendManual` com `kind: 'care'`.
  - `enviarCuidado(input: { clinicId: string; patientId: string; guideId: string; treatmentIds: string[]; via: ViaCuidado; actorId: string | null }, deps: CuidadosDeps): Promise<{ status: number; body: ResultadoEnvio | { error: string } }>`
  - `processarConcluidos(input: { clinicId: string; treatmentIds: unknown; actorId: string | null }, deps: CuidadosDeps): Promise<{ status: number; body: RespostaConcluidos | { error: string } }>`
  - `createCuidadosDeps(admin: SupabaseClient): CuidadosDeps`
  - **Rotas:**
    - `POST /api/portal/cuidados/concluidos` recebe `{ treatment_ids }` e devolve `RespostaConcluidos`;
    - `POST /api/portal/cuidados/enviar` recebe `{ patient_id, guide_id, treatment_ids?, via: 'aviso'|'manual' }` e devolve `ResultadoEnvio`;
    - `GET /api/portal/cuidados/guias` devolve `{ guias: GuiaCuidado[] }`, com todos os guias, ativos e inativos, por título;
    - `POST /api/portal/cuidados/guias` recebe um guia e devolve `{ guia }`;
    - `PATCH /api/portal/cuidados/guias/[id]` recebe um guia (com `ativo`) e devolve `{ guia }`;
    - título repetido → 409 `Já existe um guia com esse título.`;
    - ids que não são UUID → 404.

**Regras do envio (`enviarCuidado`):**
1. Guia de outra clínica, ou inexistente, → 404. Paciente idem.
2. Se o portal está desligado ou o paciente não tem data de nascimento → `sem_acesso`, com o título e o corpo do guia, **sem gravar**.
3. Gravar uma linha com o título e o corpo **copiados** do guia.
4. Se `modeloCare?.enabled === false` → `salvo_sem_whatsapp`, sem chamar `mandarWhatsApp`.
5. Nos outros casos, montar o texto com `renderTemplate(modeloCare?.template || DEFAULT_TEMPLATES.care, buildContext({ patient, clinicName, tz, portal: url }))` e enviar.
6. Se o envio falhar → `salvo_sem_whatsapp`, com `aviso` = texto fixo + `' '` + o erro de `sendManual` e `link` = url.

**Regras de `processarConcluidos`:**
- `treatment_ids` precisa ser um array de 1 a 50 UUIDs. Se não for → 422 `Lista de tratamentos inválida.`.
- Portal desligado → `{ modo: 'aviso', sugestoes: [] }`.
- Agrupar por paciente e por guia com `acharGuias`, e tirar os ids que já estão em `jaEnviados`. Sem ids restantes, o grupo sai da lista.
- Se `automatico`, chamar `enviarCuidado` com `via:'automatico'` para cada grupo, em sequência, e devolver `enviados`.

- [ ] **Step 1: Testes que falham** (`cuidadosEnvio.test.ts`, com dependências falsas no estilo de `tests/portal/fakeDeps.ts`):
  - `grava cópia do título e do corpo`: depois do envio, mudar o guia falso não altera a linha gravada;
  - `grava antes de enviar`: a ordem das chamadas é `gravarEnvio` e depois `mandarWhatsApp`;
  - `falha do WhatsApp mantém a linha`: `mandarWhatsApp` devolve `{ok:false, error:'WhatsApp da clínica desconectado'}`, o resultado é `salvo_sem_whatsapp` e a linha está gravada;
  - `modelo care desligado não manda WhatsApp`;
  - `paciente sem data de nascimento`: resultado `sem_acesso`, nada gravado;
  - `processarConcluidos`:
    - ignora tratamento de outra clínica ou não concluído (a dependência falsa só devolve os da clínica);
    - `não repete guia já enviado para o tratamento`;
    - portal desligado → lista vazia;
    - modo aviso não chama `gravarEnvio`;
    - modo automático grava com `via:'automatico'` e `sent_by: null`;
    - `treatment_ids: 'x'` → 422.
  - `cuidadosRotas.test.ts`, no padrão de `tests/portal/configRota.test.ts`: o PATCH de guia de outra clínica → 404; título repetido → 409.
- [ ] **Step 2:** `npx vitest run tests/portal` → FAIL.
- [ ] **Step 3:** Implementar `envio.ts`, `repo.ts` e as quatro rotas. As rotas são finas: fazem o parse, chamam `withClinic` e delegam. Em `guias/route.ts`, o GET usa `configuracoes`/`read` e o POST usa `configuracoes`/`write`; o PATCH também usa `write`. `actorId` é o usuário de `withClinic` (ver como `src/app/api/portal/pacientes/[id]/route.ts` ou `src/lib/ia/rotas.ts` expõem o usuário).
- [ ] **Step 4:** `npx vitest run tests/portal` → PASS; `npx next typegen && npx tsc --noEmit` limpo.
- [ ] **Step 5: Commit:** `feat(cuidados): envio, correspondência no servidor e rotas da equipe`.

---

### Task 4: Telas da equipe: Configurações, modelo de mensagem e botão manual

**Files:**
- Create: `src/components/configuracoes/SecaoCuidados.tsx`, `src/components/cuidados/TextoCuidado.tsx`, `src/lib/portal/cuidados/cliente.ts`
- Modify:
  - `src/app/(dashboard)/configuracoes/portal/page.tsx`
  - `src/components/paciente/PortalDoPaciente.tsx`
  - `src/components/mensagens/TabAutomaticas.tsx`, se o card `care` precisar de ajuste além do `SETTING_META`
- Test: `tests/portal/cuidadosCliente.test.ts`

**Interfaces:**
- Consumes: as rotas da Tarefa 3, `blocosDoTexto` e `validarGuia` (Tarefa 2) e `PortalConfig.cuidados_automatico`.
- Produces:
  - `TextoCuidado({ corpo }: { corpo: string })` desenha os `Bloco[]` com `<p>`, `<ul><li>` e `<strong>`, **sem `dangerouslySetInnerHTML`**. Também é usado no portal (Tarefa 6).
  - `cliente.ts`:
    - `pedirCuidados(treatmentIds: string[]): Promise<RespostaConcluidos | null>` devolve `null` quando a lista está vazia, em qualquer status diferente de 200 e em erro de rede;
    - `enviarCuidadoCliente(input: { patient_id: string; guide_id: string; treatment_ids?: string[]; via: 'aviso' | 'manual' }): Promise<ResultadoEnvio | { error: string }>`.

- [ ] **Step 1: Teste que falha** (`cuidadosCliente.test.ts`, com `fetch` falso): `pedirCuidados([])` não chama `fetch` e devolve `null`; 403 → `null`; rejeição do `fetch` → `null`; 200 → o corpo.
- [ ] **Step 2:** `npx vitest run tests/portal/cuidadosCliente.test.ts` → FAIL; implementar `cliente.ts` → PASS.
- [ ] **Step 3: Configurações**
  - Na página do portal, abaixo do que já existe, entra a seção **Cuidados após o procedimento**, com:
    - a chave `Enviar cuidados automaticamente ao concluir o procedimento`, gravada no mesmo `PUT` da configuração, pelo campo `cuidados_automatico`;
    - a lista de guias com título, palavras-chave e um selo "Inativo";
    - os botões `Novo guia`, `Editar` e `Ativar`/`Desativar`.
  - O formulário do guia tem:
    - título;
    - palavras-chave e exclusões, cada uma num campo de texto separado por vírgulas;
    - um textarea do corpo, com a ajuda `Use **negrito**, linhas começando com "- " para listas e uma linha em branco entre parágrafos.`;
    - a prévia com `TextoCuidado`.
  - Os erros da rota aparecem abaixo do formulário.
- [ ] **Step 4: Botão manual**
  - Em `PortalDoPaciente.tsx`, o botão `Enviar cuidados` abre uma lista dos guias ativos, carregada de `GET /api/portal/cuidados/guias` e filtrada por `ativo`.
  - Escolher um guia chama `enviarCuidadoCliente` com `via: 'manual'`.
  - O resultado aparece no próprio cartão:
    - `enviado`: `Cuidados enviados.`;
    - `salvo_sem_whatsapp`: o aviso e o botão `Copiar link`;
    - `sem_acesso`: `Paciente sem acesso ao portal.` e o botão `Copiar texto dos cuidados`.
  - O botão fica desabilitado quando o portal está desligado (`estado.portalLigado`).
- [ ] **Step 5:** `npx next typegen && npx tsc --noEmit` limpo; `npm run build` OK.
- [ ] **Step 6: Commit:** `feat(cuidados): guias em Configurações, modelo de mensagem e envio manual`.

---

### Task 5: Os três gatilhos de conclusão: aba Tratamentos, evolução e voz

**Files:**
- Create: `src/components/cuidados/AvisoCuidados.tsx`, `src/components/cuidados/AvisoEnviados.tsx`
- Modify:
  - `src/components/paciente/TabTratamentos.tsx`
  - `src/components/agenda/ModalEvolucao.tsx`, `src/app/api/evolucoes/route.ts`, `src/lib/ia/evolucao/salvar.ts`
  - `src/store/vozStore.ts`, `src/lib/voz/pendencias.ts`, `src/components/voz/PainelVoz.tsx`, além de todo lugar que cria `PendenciasVoz` (`grep -rn "baixas:" src`)
- Test: `tests/ia/evolucao/salvar.test.ts` (ou o arquivo existente que testa `salvarEvolucao`; localizar com `grep -rln "salvarEvolucao" tests`), `tests/voz/pendencias.test.ts` (ou o existente)

**Interfaces:**
- Consumes: `pedirCuidados`, `enviarCuidadoCliente` e `RespostaConcluidos` (Tarefas 3 e 4).
- Produces:
  - `AvisoCuidados({ sugestao, onFechar }: { sugestao: SugestaoCuidado; onFechar(): void })` é o modal pequeno:
    - texto e botões fixos;
    - `Enviar` chama `enviarCuidadoCliente({ …, via: 'aviso' })` e mostra o resultado como no botão manual;
    - `enviado` fecha sozinho depois de 1,5 s.
  - `AvisoEnviados({ enviados, onFechar }: { enviados: (SugestaoCuidado & ResultadoEnvio)[]; onFechar(): void })`:
    - aviso fixo no canto, que some depois de 5 s;
    - uma linha por item: `enviado` usa o texto fixo do automático, `salvo_sem_whatsapp` usa o aviso, e `sem_acesso` mostra `<primeiro nome> não tem acesso ao portal; cuidados não enviados.`.
  - `salvarEvolucao` passa a chamar `save_evolution_with_actions_v2` e a devolver `{ id: string; concluidos: string[] }`. A dependência `rpc` muda para `data: { id: string; concluidos: string[] } | null`, e a rota troca o nome do RPC.
  - `PendenciasVoz` ganha `cuidados: { guide_id: string; titulo: string; treatment_ids: string[] }[]`. `vazia` considera `cuidados`.
  - `semCuidado(lista: PendenciasVoz[], pacienteId: string, guideId: string): PendenciasVoz[]` tira o cuidado e remove a linha se nada mais restar.

- [ ] **Step 1: Testes que falham**
  - `salvarEvolucao`: com o `rpc` falso devolvendo `{ id: 'e1', concluidos: ['t1'] }`, a resposta tem status 200 e corpo `{ id: 'e1', concluidos: ['t1'] }`. O `rpc` falso recebe os mesmos argumentos de antes.
  - `pendencias`:
    - `semCuidado` tira só o guia indicado;
    - uma pendência só com `cuidados` não é vazia;
    - `semBaixa` numa linha que ainda tem cuidados mantém a linha.
- [ ] **Step 2:** rodar os dois arquivos → FAIL; implementar `salvar.ts`, a rota, `vozStore.ts` e `pendencias.ts` → PASS.
- [ ] **Step 3: Aba Tratamentos** (`aposSalvar`):
  - Quando o tratamento acabou de virar `completed`, chamar `pedirCuidados([id])`.
  - Guardar as sugestões numa fila (`useState<SugestaoCuidado[]>`).
  - Se houver baixa de material pendente, a fila só aparece quando o `ModalBaixaMaterial` fecha; senão aparece logo.
  - Mostrar um `AvisoCuidados` por vez.
  - No modo `automatico`, mostrar `AvisoEnviados`.
- [ ] **Step 4: Evolução** (`ModalEvolucao.tsx`):
  - Ler `j.concluidos` da resposta do POST, ou `[]`. Se não for vazio, chamar `pedirCuidados(concluidos)`.
  - **Com o Ok Dental ativo:**
    - no modo `aviso`, juntar as sugestões do paciente em `cuidados` da pendência, ao lado de `baixas` e `retorno`, por `comPendencias`. Toda criação de `PendenciasVoz` passa a incluir `cuidados`;
    - no modo `automatico`, não criar pendência.
  - **Sem voz:**
    - a fila de avisos começa depois que a fila de baixas (`fila`/`proximaBaixa`) acaba;
    - `onSaved(retornoRef.current)` e `onClose()` só rodam depois do último aviso;
    - no modo `automatico`, mostrar `AvisoEnviados` e seguir.
- [ ] **Step 5: Faixa do Ok Dental** (`PainelVoz.tsx`):
  - A descrição da linha ganha `cuidados (<n>)`, e entra o botão `Enviar cuidados`.
  - O botão envia cada item com `enviarCuidadoCliente({ via: 'aviso' })` e aplica `semCuidado` a cada `enviado`, `salvo_sem_whatsapp` ou `sem_acesso`.
  - Erro de rede mantém a pendência.
- [ ] **Step 6:** `npx vitest run` (a suíte toda) → PASS; `npx next typegen && npx tsc --noEmit` limpo; `npm run build` OK.
- [ ] **Step 7: Commit:** `feat(cuidados): aviso ao concluir na aba Tratamentos, na evolução e na voz`.

---

### Task 6: Cuidados no portal do paciente

**Files:**
- Create: `src/app/p/[token]/cuidados/[id]/page.tsx`
- Modify:
  - `src/lib/portal/repo.ts` (`PortalDeps` e `createPortalDeps`)
  - `src/app/p/[token]/docs/page.tsx`, `src/app/p/[token]/page.tsx` (Início)
  - `src/components/portal/AtalhosInicio.tsx`
  - `tests/portal/fakeDeps.ts`
- Test: `tests/portal/isolamento.test.ts` (a existente), `tests/portal/repo.test.ts` (a existente)

**Interfaces:**
- Consumes: `TextoCuidado` (Tarefa 4) e `exigirSessao`.
- Produces, em `PortalDeps`:
  - `cuidados(clinicId: string, patientId: string): Promise<{ id: string; titulo: string; sent_at: string }[]>`, os mais recentes primeiro, lidos de `patient_care_guides`;
  - `cuidado(clinicId: string, patientId: string, id: string): Promise<{ id: string; titulo: string; corpo: string; sent_at: string } | null>`.

- [ ] **Step 1: Testes que falham**
  - `isolamento.test.ts`: com a sessão do paciente A, `deps.cuidado(clinicaA, pacienteA, idDoCuidadoDeB)` → `null`, e o mesmo com o id de um cuidado de outra clínica. A página usa só esse retorno, então não há segundo caminho.
  - `repo.test.ts`: `cuidados` filtra por `clinic_id` e `patient_id` e ordena por `sent_at` decrescente (checar os filtros que o cliente falso recebe, no padrão dos testes existentes).
- [ ] **Step 2:** `npx vitest run tests/portal` → FAIL; implementar as duas funções no repo e no `fakeDeps` → PASS.
- [ ] **Step 3: Página Docs e cuidados**
  - Uma seção `Cuidados após o procedimento` lista título e data (`dd/MM/yyyy`). Cada item é um link para `/p/<token>/cuidados/<id>`.
  - Sem cuidados, continua o texto vazio atual.
  - A página da Tarefa 3 da parte 1 para documentos continua como está (a parte 3 vem depois).
- [ ] **Step 4: Página do cuidado**
  - Usa `exigirSessao(token)` e `deps.cuidado(sessao.clinicId, sessao.patientId, id)`. Se o id não for UUID ou o retorno for `null` → `notFound()`.
  - Mostra o título, `Recebido em dd/MM/yyyy`, o `TextoCuidado` e o link `Voltar` para `/docs`.
  - `robots: { index: false, follow: false }` e `dynamic = 'force-dynamic'`, como as outras páginas do portal.
- [ ] **Step 5: Início:** o atalho "Docs e cuidados" mostra o detalhe `<n> novo(s)` quando há cuidados com `sent_at` nos últimos 7 dias. Senão, mantém `documentos e orientações`.
- [ ] **Step 6:** `npx vitest run tests/portal` → PASS; `npx next typegen && npx tsc --noEmit` limpo; `npm run build` OK.
- [ ] **Step 7: Commit:** `feat(cuidados): cuidados recebidos no portal do paciente`.

---

### Task 7: Verificação final e roteiro de homologação

**Files:**
- Create: `docs/superpowers/specs/2026-12-08-portal-cuidados-roteiro-homologacao.md`

- [ ] **Step 1: Verificação completa.** Tudo precisa passar, e o lint não pode ter erros **novos** em relação à `develop`:
  - `npx vitest run`
  - `npm run test:rls`
  - `npx next typegen && npx tsc --noEmit`
  - `npm run build`
  - `npm run lint`
- [ ] **Step 2: Roteiro**, no estilo de `2026-12-04-portal-paciente-roteiro-homologacao.md`, com o aviso no topo **"PRIMEIRO O SQL, DEPOIS O DEPLOY"**. O SQL de produção só roda depois que um dentista revisar os textos (`2026-12-08-cuidados-textos-rascunho.md`). Seções:
  - A. SQL na homologação (rodar duas vezes), e conferir que os 3 guias e o modelo `care` existem.
  - B. Configurações: editar um guia, criar um guia novo, desativar, e ver a prévia.
  - C. Aba Tratamentos:
    - concluir uma "Exo 48" com baixa de material: primeiro a baixa, depois o aviso;
    - `Enviar` chega no WhatsApp;
    - concluir de novo não repete o aviso.
  - D. Evolução:
    - concluir duas extrações e um implante de uma vez: dois avisos, depois das baixas, um de cada vez;
    - com o Ok Dental ligado: a pendência "cuidados" aparece na faixa, e "Enviar cuidados" resolve.
  - E. Modo automático ligado: o aviso "Cuidados de … enviados" aparece e nenhuma pergunta é feita.
  - F. Casos sem WhatsApp:
    - WhatsApp desconectado mostra "Cuidados salvos no portal…" e "Copiar link";
    - paciente sem data de nascimento mostra "Copiar texto dos cuidados";
    - modelo `care` desligado em Mensagens → Automáticas salva sem enviar.
  - G. No celular:
    - abrir o link e ver o cuidado em "Docs e cuidados";
    - conferir o "novo" na Início, o texto formatado e o "Voltar";
    - editar o guia em Configurações e conferir que o texto já recebido não muda.
  - H. Botão manual na ficha.
  - I. Produção: revisão dos textos, depois o SQL, e só então o merge develop → main.
- [ ] **Step 3: Commit:** `docs(cuidados): roteiro de homologação`.
