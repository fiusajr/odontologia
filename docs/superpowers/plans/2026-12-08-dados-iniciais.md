# Dados iniciais da clínica e primeiros passos — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Clínica nova (e as existentes) ganham uma tabela de procedimentos particular só com nomes, 3 modelos de anamnese a mais e, só as novas, um cartão de primeiros passos na agenda.

**Architecture:** Um arquivo SQL novo e idempotente (`supabase/2026-12-08-dados-iniciais.sql`, espelhado em `supabase/schema.sql`) cria a tabela `private_procedures` com RLS por cargo, as seeds (por gatilho em `clinics`, como a anamnese) e duas RPCs dos primeiros passos. No app: um módulo de dados `src/lib/tabela-particular/`, a tela `/configuracoes/tabela-particular`, uma busca reutilizável no tratamento e no orçamento, e o cartão `PrimeirosPassos` na agenda.

**Tech Stack:** Next.js (versão do repo — ler `node_modules/next/dist/docs/` antes de escrever código), Supabase/Postgres, Vitest, testes de banco PGlite (`npm run test:rls`).

**Spec:** `docs/superpowers/specs/2026-12-08-dados-iniciais-clinica-design.md`

## Global Constraints

- Trabalhar na worktree `C:\Workspace\odontologia-dados-iniciais`, branch `feat/dados-iniciais` (sobre `origin/develop`). Não usar a pasta `C:\Workspace\odontologia` (outra sessão trabalha nela).
- Repositório público: nenhum dado de clínica real em código, testes, commits ou docs.
- SQL idempotente (rodar 2x no SQL Editor não muda nada nem dá erro), com o cabeçalho "Como aplicar" no estilo dos arquivos de `supabase/`. Tudo o que o arquivo cria também entra em `supabase/schema.sql`.
- Policies com nome `<tabela>_(ler|inserir|alterar|apagar)` (o verificador genérico em `tests/integracao/rls/rls.mjs` exige).
- Funções SECURITY DEFINER com `SET search_path = public` e `REVOKE ALL ... FROM PUBLIC, anon, authenticated` (GRANT a `authenticated` só nas RPCs chamadas pelo app).
- Cores pelos tokens do layout (`petroleo`, `tinta`, `linha`, `porcelana`…), nunca hex solto em tela nova.
- "Particular" continua sendo `insurance_plan_id` vazio; escolher da tabela particular **nunca** preenche `insurance_procedure_id`.
- Commits terminam com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

**Desvio consciente da spec:** a seed da tabela particular é feita por gatilho `AFTER INSERT ON clinics` (mesmo mecanismo da anamnese), e não chamada dentro de `criar_clinica_cadastro`. Efeito igual para o cadastro, sem redefinir aquela função longa.

## Review Focus

1. **SQL rodado de novo na produção depois de clínicas novas se cadastrarem** — não pode dispensar o cartão delas nem recriar procedimento ou modelo que a clínica apagou/desativou. Teste na Task 3 (e Task 1/2 para as seeds).
2. **Clínica B lendo ou alterando a tabela da A**, e cargo sem `configuracoes` alterando a tabela — tem de falhar. Teste na Task 1.
3. **Escolher um procedimento sem valor e depois editar o texto** — a regra do valor obrigatório deixa de valer (vira texto livre). Teste na Task 6.
4. **Orçamento com um item extra em branco no fim** — continua salvando, sem erro. Teste na Task 7.
5. **Clínica cujo plano não tem `mensagens`** — o item WhatsApp some e os primeiros passos concluem com os outros 4. Testes nas Tasks 3 e 8.

---

### Task 1: Tabela `private_procedures`, RLS e seed dos nomes

**Files:**
- Create: `supabase/2026-12-08-dados-iniciais.sql`
- Modify: `supabase/schema.sql` (acrescentar a mesma seção no fim)
- Modify: `tests/integracao/rls/run.mjs` (constante `DADOS` e cenários)

**Interfaces:**
- Produces (banco): tabela `private_procedures(id uuid pk, clinic_id uuid not null fk clinics on delete cascade, name text not null check char_length(btrim(name)) between 1 and 120, category text null, value numeric(10,2) null check (value >= 0), active boolean not null default true, created_at timestamptz default now())`; índice único `private_procedures_clinic_name_uidx (clinic_id, lower(btrim(name)))`; função `public.seed_private_procedures(p_clinic uuid) returns void`; gatilho `clinics_seed_private_procedures` (AFTER INSERT ON clinics).

- [ ] **Step 1: Escrever os cenários que falham** — em `run.mjs`, `export const DADOS = ler(path.join(REPO, 'supabase/2026-12-08-dados-iniciais.sql'))` e uma função `verificarDadosIniciais(db, pre)` usada por dois cenários, no mesmo formato de `verificarFicha`:
  - `'Dados iniciais (banco novo + arquivo 2x)'`: `novoBanco(SCHEMA_NOVO)`, `rodar(DADOS)` 2x, `verificarDadosIniciais(db, 'din-novo')`.
  - `'Dados iniciais no banco da produção (antigo + entregas até a ficha; arquivo 2x)'`: `novoBanco(SCHEMA_ANTIGO)`, rodar `[MIGRACAO, PLANOS, CADASTRO, FLUXO, VOZ, EXCLUIR, DOCS, ETIQUETAS, PORTAL, CUIDADOS, BLOQUEIOS, FICHA]`, **criar uma clínica com `cadastrar` antes de rodar DADOS** (clínica "existente"), depois `rodar(DADOS)` 2x e `verificarDadosIniciais`; `{ precisaAntigo: true }`.

  Verificações desta task (`confere`):
  - clínica criada por `cadastrar` depois do arquivo tem 47 procedimentos, todos `value IS NULL` e `active`; e a lista contém `'Restauração em resina – 1 face'` com categoria `'Dentística'`.
  - (cenário produção) a clínica existente antes do arquivo também tem 47.
  - rodar o arquivo de novo não duplica (47); depois de `UPDATE private_procedures SET active = false` num item e de um `DELETE` via superusuário de outro, rodar de novo mantém o desativado desativado e **não** recria o apagado (a clínica já tem procedimentos).
  - RLS: Dono da A lê os 47 da A e 0 da B; Dono da A não consegue `INSERT` com `clinic_id` da B; Recepcionista (cargo pronto, sem `configuracoes` write) lê mas `UPDATE ... SET value = 10` afeta 0 linhas e `INSERT` dá erro de RLS; cargo personalizado só `{ configuracoes: 'write' }` insere e altera; `DELETE` pelo Dono afeta 0 linhas (sem policy de apagar); `INSERT` de nome duplicado (`'  restauração em resina – 1 FACE '`) dá `23505`.
  - `verificarRls(db, ...)` do `rls.mjs` continua passando nos dois bancos (chamar como nos cenários "RLS:" existentes).

- [ ] **Step 2: Rodar e ver falhar**

  Run: `npm run test:rls`
  Expected: os dois cenários novos com `FALHA` (tabela não existe).

- [ ] **Step 3: Escrever a seção 1 do SQL** — tabela, índice, `ENABLE ROW LEVEL SECURITY`, policies:
  - `private_procedures_ler` SELECT: `clinic_id IN (SELECT public.clinicas_leitura(ARRAY['prontuario','orcamentos','financeiro','configuracoes']))`
  - `private_procedures_inserir` INSERT e `private_procedures_alterar` UPDATE: `public.clinicas_escrita(ARRAY['configuracoes'])`
  - sem policy de DELETE (desativar no lugar de apagar).

  `seed_private_procedures(p_clinic)` insere a lista abaixo com `ON CONFLICT DO NOTHING`, só se a clínica não tem nenhum procedimento (`IF EXISTS ... RETURN`). Gatilho `clinics_seed_private_procedures` chama a seed para `NEW.id`. Bloco final: `PERFORM public.seed_private_procedures(c.id) FROM clinics c` (a própria função pula quem já tem). Lista exata (categoria → nomes, 47 no total):

  | Categoria | Nomes |
  |---|---|
  | Clínico geral | Consulta / avaliação; Consulta de urgência; Profilaxia (limpeza); Aplicação tópica de flúor; Raspagem supragengival; Radiografia periapical; Radiografia interproximal (bite-wing); Selante (por dente) |
  | Dentística | Restauração em resina – 1 face; Restauração em resina – 2 faces; Restauração em resina – 3 ou mais faces; Faceta em resina; Clareamento caseiro; Clareamento de consultório |
  | Endodontia | Tratamento de canal – incisivo/canino; Tratamento de canal – pré-molar; Tratamento de canal – molar; Retratamento de canal; Pulpotomia |
  | Periodontia | Raspagem subgengival (por sextante); Gengivoplastia; Cirurgia periodontal |
  | Cirurgia | Extração simples; Extração de dente incluso/semi-incluso (siso); Frenectomia; Biópsia |
  | Prótese | Coroa provisória; Coroa em porcelana / cerâmica; Coroa metalocerâmica; Núcleo / pino; Prótese total (dentadura); Prótese parcial removível; Placa de bruxismo; Restauração indireta (onlay/inlay) |
  | Implantodontia | Implante dentário (unidade); Coroa sobre implante; Enxerto ósseo; Prótese protocolo |
  | Ortodontia | Documentação ortodôntica; Instalação de aparelho fixo; Manutenção de aparelho fixo; Aparelho removível; Alinhadores; Contenção |
  | Odontopediatria | Consulta infantil; Restauração em dente decíduo; Extração de dente decíduo |


  Copiar a seção inteira para o fim de `supabase/schema.sql`.

- [ ] **Step 4: Rodar e ver passar**

  Run: `npm run test:rls`
  Expected: `0 falha(s)` (todos os cenários, antigos e novos).

- [ ] **Step 5: Commit**

  ```bash
  git add supabase/2026-12-08-dados-iniciais.sql supabase/schema.sql tests/integracao/rls/run.mjs
  git commit -m "feat(banco): tabela de procedimentos particular com os nomes padrão"
  ```

### Task 2: Os 4 modelos de anamnese e o modelo padrão

**Files:**
- Modify: `supabase/2026-12-08-dados-iniciais.sql` (seção 2), `supabase/schema.sql` (substituir a `seed_anamnesis_template` existente, linha ~2174, pela nova)
- Modify: `tests/integracao/rls/run.mjs` (`verificarDadosIniciais`)

**Interfaces:**
- Produces (banco): `seed_anamnesis_template(p_clinic)` (mesma assinatura; o gatilho `clinics_seed_anamnesis` já existente continua chamando) e `seed_anamnesis_novos_modelos(p_clinic uuid) returns void`.

- [ ] **Step 1: Testes que falham** (em `verificarDadosIniciais`):
  - clínica nova: 4 modelos com nomes exatos `'Anamnese Geral'`, `'Anamnese Infantil'`, `'Anamnese Ortodôntica'`, `'Anamnese Cirurgia/Implante'`; só a Geral com `is_default`; contagem de perguntas 11 / 12 / 9 / 11; toda pergunta tem `id`, `text`, `type` ∈ {text, yesno, options} e `options` só quando `type = 'options'`.
  - (cenário produção) a clínica existente — antes do arquivo, apagar a "Anamnese Geral" dela e criar `'Minha anamnese'` — fica com `'Minha anamnese'` como `is_default` (o mais antigo, já que não há Geral), ganha os 3 novos e **não** recebe a Geral de volta.
  - Segunda clínica existente com a Geral e sem padrão marcado: a Geral vira `is_default`.
  - Clínica com padrão já marcado em outro modelo: continua com o mesmo padrão.
  - Apagar 1 dos 3 novos e rodar o arquivo de novo: não volta (a clínica ainda tem os outros 2).

- [ ] **Step 2: Rodar e ver falhar** — `npm run test:rls`, FALHA nos itens acima.

- [ ] **Step 3: SQL**
  - `seed_anamnesis_template(p_clinic)`: mantém "sai se já existe algum modelo"; senão insere os 4, a Geral com `is_default = true`. Perguntas da Geral: as 11 atuais, iguais. As outras três: exatamente as da spec (seção 2), com `options` para "Usa ou usou chupeta ou mamadeira?" `["Não","Chupeta","Mamadeira","Ambos"]`, "Quantas vezes escova os dentes por dia?" `["1 vez","2 vezes","3 ou mais vezes"]`, "Tem diabetes? Está controlada?" `["Não","Sim, controlada","Sim, não controlada"]`, "Fuma?" `["Não","Sim","Ex-fumante"]`; as que a spec marca "(sim/não)" ou que são pergunta de sim/não viram `yesno`; "Nome do responsável", "Toma algum medicamento? Qual?", "O que mais incomoda no seu sorriso?", "Qual o motivo da consulta?" e "Já fez cirurgia odontológica antes? Teve complicação?" viram `text`.
  - `seed_anamnesis_novos_modelos(p_clinic)`: se a clínica não tem **nenhum** dos 3 nomes novos (`lower(btrim(name))`), insere os 3 (sem `is_default`).
  - Bloco final, nesta ordem e para todas as clínicas: (a) onde nenhum modelo tem `is_default`, marcar a Geral (por nome) ou, sem ela, o mais antigo (`created_at, id`); (b) `seed_anamnesis_novos_modelos`.
  - Evitar duplicar o texto das perguntas: uma função interna `anamnese_modelo_padrao(p_nome text) returns jsonb` (perguntas com `gen_random_uuid()` como `id`) usada pelas duas seeds é aceitável.

- [ ] **Step 4: Rodar e ver passar** — `npm run test:rls`, `0 falha(s)`.

- [ ] **Step 5: Commit** — `feat(banco): modelos de anamnese infantil, ortodôntica e cirurgia/implante`

### Task 3: Primeiros passos no banco

**Files:**
- Modify: `supabase/2026-12-08-dados-iniciais.sql` (seção 3), `supabase/schema.sql`
- Modify: `tests/integracao/rls/run.mjs`

**Interfaces:**
- Produces (banco):
  - `clinics.onboarding_dismissed_at timestamptz`, `clinics.onboarding_completed_at timestamptz` (fora do `GRANT UPDATE` de `clinics`).
  - `public.primeiros_passos() returns jsonb` (VOLATILE, SECURITY DEFINER, GRANT a authenticated). Devolve `NULL` se quem chama não é Dono ativo de uma clínica, ou se a clínica tem `onboarding_dismissed_at` ou `onboarding_completed_at`. Senão `{"clinica": bool, "tabela": bool, "horario": bool, "whatsapp": bool|null, "paciente": bool, "equipe": bool}`. Se todos os obrigatórios (os 5 primeiros; `whatsapp` nulo não conta) são `true`, grava `onboarding_completed_at = now()` e devolve `NULL`.
  - `public.dispensar_primeiros_passos() returns void` — grava `onboarding_dismissed_at = now()`; quem não é Dono ativo recebe `RAISE EXCEPTION 'SO_DONO'`.
  - Regras de cada item:
    - `clinica`: `coalesce(nullif(btrim(cnpj),''), nullif(btrim(billing_document),''))` e `nullif(btrim(address),'')` não nulos
    - `tabela`: existe `private_procedures` ativo com `value IS NOT NULL`
    - `horario`: existe `professionals` da clínica com `working_hours` não nulo e diferente de `'{}'` e `'null'`
    - `whatsapp`: `NULL` se `NOT public.modulo_no_plano(clinic, 'mensagens')`; senão existe `whatsapp_connections` com `status = 'connected'`
    - `paciente`: existe paciente
    - `equipe`: mais de um `clinic_users` ativo

- [ ] **Step 1: Testes que falham** (`verificarDadosIniciais`):
  - Dono de clínica recém-cadastrada: `clinica` true (o cadastro preenche documento e endereço), `tabela`/`horario`/`paciente`/`equipe` false, `whatsapp` false se o plano tem `mensagens`.
  - Recepcionista da mesma clínica: `primeiros_passos()` = `null`; `dispensar_primeiros_passos()` → erro `SO_DONO`.
  - Preencher os 4 pendentes (valor num procedimento, `working_hours = '{"seg":[["08:00","12:00"]]}'`, um paciente, `whatsapp_connections` connected) → retorno `null` e `onboarding_completed_at` preenchido; desconectar o WhatsApp depois → continua `null`.
  - Clínica com plano sem `mensagens` (`novoPlano(..., { modules: [] })` + `cadastrar` com esse plano): `whatsapp` = `null`; com os outros 4 feitos, conclui.
  - `dispensar_primeiros_passos()` pelo Dono → próximo `primeiros_passos()` = `null`.
  - (cenário produção) a clínica que existia antes do arquivo tem `onboarding_dismissed_at` preenchido; uma clínica cadastrada **entre** a 1ª e a 2ª execução do arquivo **não** é dispensada (cartão continua aparecendo).
  - `authenticated` não consegue `UPDATE clinics SET onboarding_dismissed_at = now()` direto (erro de permissão de coluna).

- [ ] **Step 2: Rodar e ver falhar** — `npm run test:rls`.

- [ ] **Step 3: SQL** — colunas dentro de um `DO $$` que, só quando `onboarding_dismissed_at` ainda não existe, faz `ALTER TABLE ... ADD COLUMN` das duas e `UPDATE clinics SET onboarding_dismissed_at = now()` (é isso que impede a 2ª execução de dispensar clínicas novas). As duas funções como descrito em Interfaces. Em `schema.sql`, as colunas entram direto (banco novo não tem clínica para dispensar).

- [ ] **Step 4: Rodar e ver passar** — `npm run test:rls`, `0 falha(s)`.

- [ ] **Step 5: Commit** — `feat(banco): primeiros passos da clínica nova`

### Task 4: Módulo de dados da tabela particular

**Files:**
- Create: `src/lib/tabela-particular/tipos.ts`, `src/lib/tabela-particular/dados.ts`, `src/lib/tabela-particular/categorias.ts`
- Test: `tests/tabela-particular/dados.test.ts`, `tests/tabela-particular/categorias.test.ts` (usar `fakeAdmin` de `tests/fakeSupabase.ts`, como `tests/agenda/etiquetas-dados.test.ts`)

**Interfaces:**
- Produces:
  - `type ProcedimentoParticular = { id: string; clinic_id: string; name: string; category: string | null; value: number | null; active: boolean }`
  - `CATEGORIAS: readonly string[]` = as 9 da Task 1 na ordem da tabela
  - `agruparPorCategoria(itens: ProcedimentoParticular[]): { categoria: string; itens: ProcedimentoParticular[] }[]` — ordem de `CATEGORIAS`, depois categorias desconhecidas em ordem alfabética, por fim `'Outros'` para `category` nula; dentro do grupo, por nome (`localeCompare` pt-BR); grupos vazios não aparecem.
  - `resumoValores(itens): { comValor: number; total: number }` — só ativos.
  - `carregarTabela(sb, clinicId): Promise<ProcedimentoParticular[]>` (todos, inclusive inativos; lança em erro)
  - `buscarProcedimentosParticulares(sb, clinicId, termo: string): Promise<ProcedimentoParticular[]>` — ativos, `ilike` no nome com o termo limpo de `,()%*_\`, `order('name')`, `limit(20)`
  - `criarProcedimento(sb, clinicId, dados: { name: string; category: string | null; value: number | null }): Promise<{ ok: true; item: ProcedimentoParticular } | { ok: false; erro: string }>`
  - `atualizarProcedimento(sb, id, patch: Partial<Pick<ProcedimentoParticular, 'name' | 'category' | 'value' | 'active'>>): Promise<{ ok: true } | { ok: false; erro: string }>`
  - Mensagens: `'Já existe um procedimento com esse nome.'` (código `23505`), `'Informe o nome do procedimento.'` (nome vazio após trim, sem chamar o banco), `'Não foi possível salvar o procedimento. Tente de novo.'` (outros erros). Nome gravado com `trim()`; valor negativo → `'O valor não pode ser negativo.'`.

- [ ] **Step 1: Testes que falham** — um `it` por regra acima: agrupamento e ordem (incluindo desconhecida e nula), `resumoValores` ignora inativos, `buscar` limpa o termo e filtra `active`, `criar` com nome em branco não chama o banco, `23505` vira a mensagem de duplicado, `atualizar` com valor negativo não chama o banco.
- [ ] **Step 2:** `npx vitest run tests/tabela-particular` → FAIL (módulos não existem).
- [ ] **Step 3:** implementar os três arquivos.
- [ ] **Step 4:** `npx vitest run tests/tabela-particular` → PASS.
- [ ] **Step 5: Commit** — `feat(tabela-particular): leitura, busca e gravação`

### Task 5: Tela Configurações > Tabela particular

**Files:**
- Create: `src/app/(dashboard)/configuracoes/tabela-particular/page.tsx`
- Modify: `src/app/(dashboard)/configuracoes/page.tsx` (cartão novo logo depois de "Gestão de convênios": `id: 'tabela-particular'`, título `'Tabela particular'`, descrição `'Procedimentos e valores cobrados dos pacientes particulares.'`, ícone `ListChecks` do lucide, `color: '#173B47'` como o cartão da clínica — os cartões vizinhos usam hex nesse campo)
- Test: `tests/acesso/` — acrescentar ao teste existente de `acessoDaRota`/`rotaPermitida` que `/configuracoes/tabela-particular` exige `configuracoes` (cai na regra padrão; não mexer em `REGRAS`)

**Interfaces:**
- Consumes: tudo da Task 4; `usePode('configuracoes', 'write')`, `useClinicStore((s) => s.clinicId)`, `useSomenteLeitura()`.

Comportamento (no padrão visual de `configuracoes/etiquetas/page.tsx`):
- Cabeçalho com voltar para Configurações, título "Tabela particular", subtítulo "X de Y com valor definido" (`resumoValores`), campo de busca (filtra no cliente por nome, sem acento/maiúscula).
- Lista por `agruparPorCategoria`; cada linha: nome, valor editável (campo `R$`, salva ao sair do campo ou Enter via `atualizarProcedimento`; vazio grava `null`), selo "valor não definido" quando nulo, ações renomear e desativar/reativar. Inativos ficam numa seção recolhida "Desativados".
- Botão "Novo procedimento": nome, categoria (select com `CATEGORIAS` + "Outros"), valor opcional.
- Sem permissão de escrita (ou somente leitura): tudo em leitura, sem botões.

- [ ] **Step 1:** teste de rota que falha (se a regra já cobrir, o teste passa de cara — registrar e seguir).
- [ ] **Step 2:** `npx vitest run tests/acesso` → resultado esperado do passo 1.
- [ ] **Step 3:** implementar página e cartão.
- [ ] **Step 4:** `npx vitest run tests/acesso` PASS; `npm run lint` sem erros novos; `npx tsc --noEmit` sem erros.
- [ ] **Step 5: Commit** — `feat(configuracoes): tela da tabela particular`

### Task 6: Busca da tabela no tratamento particular

**Files:**
- Create: `src/components/tabela-particular/ProcedimentoParticularPicker.tsx`, `src/lib/tabela-particular/regras.ts`
- Modify: `src/components/paciente/TabTratamentos.tsx` (modal novo ~linha 667 e modal editar ~linha 1068: o `<input>` de texto livre do ramo Particular vira o picker; validação antes do insert ~555 e do update ~938)
- Test: `tests/tabela-particular/regras.test.ts`

**Interfaces:**
- Consumes: `buscarProcedimentosParticulares`, `ProcedimentoParticular` (Task 4).
- Produces:
  - `<ProcedimentoParticularPicker clinicId text onText onPick placeholder required />` — mesmo comportamento e visual do `ProcedimentoPicker` de `TabTratamentos.tsx:431` (debounce 250 ms, descarta resposta velha por sequência, lista até 20, texto livre aceito). `onPick(p: ProcedimentoParticular)`.
  - `valorFaltandoDaTabela(escolhido: ProcedimentoParticular | null, valorTexto: string): boolean` — `true` só quando `escolhido` existe, `escolhido.value === null` e `valorTexto.trim() === ''`.
  - Constante `MSG_VALOR_TABELA = 'Informe o valor (o procedimento não tem valor na tabela).'`

No modal: estado `escolhidoParticular: ProcedimentoParticular | null`; `onPick` → `setProcedure(p.name)`, `setEscolhidoParticular(p)`, `setValue(p.value === null ? '' : String(p.value))`; `onText` → `setProcedure(t)` **e** `setEscolhidoParticular(null)`; trocar o convênio também zera. Com `escolhido.value === null`, mostrar abaixo do valor a dica "valor não definido na tabela". No submit, se `valorFaltandoDaTabela(...)`, mostrar `MSG_VALOR_TABELA` e não gravar. `insurance_procedure_id` continua `null` no particular. Texto livre mantém `parseFloat(value) || 0`.

- [ ] **Step 1: Testes que falham** — `valorFaltandoDaTabela`: (null, '') → false; (sem valor, '') → true; (sem valor, '  ') → true; (sem valor, '0') → false; (com valor 150, '') → false.
- [ ] **Step 2:** `npx vitest run tests/tabela-particular/regras.test.ts` → FAIL.
- [ ] **Step 3:** implementar regra, picker e as duas trocas no `TabTratamentos.tsx`.
- [ ] **Step 4:** testes PASS; `npx tsc --noEmit` e `npm run lint` limpos; `npx vitest run tests/tratamentos tests/pacientes` sem regressão.
- [ ] **Step 5: Commit** — `feat(tratamentos): escolher procedimento da tabela particular`

### Task 7: Busca da tabela e validação no orçamento

**Files:**
- Modify: `src/components/paciente/TabOrcamentos.tsx` (`ModalNovoOrcamento`, ~linhas 449–530)
- Modify: `src/lib/tabela-particular/regras.ts`
- Test: `tests/tabela-particular/regras.test.ts`

**Interfaces:**
- Consumes: `ProcedimentoParticularPicker` (Task 6).
- Produces: `validarItensOrcamento(itens: { procedure: string; unit_price: string }[]): { ok: true; indicesValidos: number[] } | { ok: false; erro: string }`
  - item com `procedure` e `unit_price` vazios (após trim) → ignorado
  - procedimento preenchido e preço vazio, não numérico ou ≤ 0 → `Informe o valor do procedimento ${n}.` (n = posição 1-based na lista original)
  - preço preenchido e procedimento vazio → `Informe o nome do procedimento ${n}.`
  - nenhum válido → `'Adicione ao menos um procedimento com valor.'`
  - primeiro erro encontrado é o devolvido.

No modal: o campo de procedimento de cada item vira o picker; `onPick` preenche `procedure` e `unit_price` (`''` se `value` nulo, com a dica "valor não definido na tabela" no item). `handleSave` usa `validarItensOrcamento` e grava só os `indicesValidos`.

- [ ] **Step 1: Testes que falham** — um `it` por regra; inclui `[{ 'Canal', '800' }, { '', '' }]` → ok com `[0]` (Review Focus 4) e `[{ 'Canal', '' }, { 'Limpeza', '100' }]` → erro do procedimento 1.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** implementar e ligar no modal.
- [ ] **Step 4:** vitest PASS (incluindo `tests/orcamentos`); tsc e lint limpos.
- [ ] **Step 5: Commit** — `feat(orcamentos): tabela particular e item sem valor bloqueia o salvar`

### Task 8: Cartão de primeiros passos na agenda

**Files:**
- Create: `src/lib/primeiros-passos.ts`, `src/components/agenda/PrimeirosPassos.tsx`
- Modify: `src/app/(dashboard)/agenda/page.tsx` (renderizar o cartão no topo do cabeçalho, ~linha 721, só se `isOwner`)
- Test: `tests/agenda/primeiros-passos.test.ts`

**Interfaces:**
- Consumes: RPCs `primeiros_passos` e `dispensar_primeiros_passos` (Task 3).
- Produces:
  - `type ItensPrimeirosPassos = { clinica: boolean; tabela: boolean; horario: boolean; whatsapp: boolean | null; paciente: boolean; equipe: boolean }`
  - `type Passo = { chave: keyof ItensPrimeirosPassos; titulo: string; href: string; feito: boolean; opcional: boolean }`
  - `montarPassos(itens: ItensPrimeirosPassos): Passo[]` — ordem e textos exatos: `clinica` "Complete os dados da clínica" `/configuracoes/clinica`; `tabela` "Defina os valores da sua tabela particular" `/configuracoes/tabela-particular`; `horario` "Configure seu horário de atendimento" `/configuracoes/profissionais`; `whatsapp` "Conecte o WhatsApp" `/configuracoes/mensagens` (omitido quando `null`); `paciente` "Cadastre seu primeiro paciente" `/pacientes`; `equipe` "Convide sua equipe (opcional)" `/configuracoes/usuarios`, `opcional: true`.
  - `progresso(passos: Passo[]): { feitos: number; total: number }` — só os não opcionais.
  - `carregarPrimeirosPassos(sb): Promise<ItensPrimeirosPassos | null>` (erro → `null`, loga) e `dispensarPrimeirosPassos(sb): Promise<boolean>`.

Cartão: título "Primeiros passos", barra "N de M", lista com check nos feitos e link nos pendentes, botão "Dispensar" (confirma em linha: "Esconder os primeiros passos? Eles não voltam."). Some quando o carregamento devolve `null` ou após dispensar. Carrega uma vez ao abrir a agenda.

- [ ] **Step 1: Testes que falham** — `montarPassos` com `whatsapp: null` tem 5 passos e sem a chave `whatsapp`; com `whatsapp: false` tem 6; `progresso` com tudo pendente e plano sem WhatsApp → `{ feitos: 0, total: 4 }`; com `equipe: true` e o resto pendente → `feitos` 0 (opcional não conta); `carregarPrimeirosPassos` com erro do rpc → `null`.
- [ ] **Step 2:** vitest → FAIL.
- [ ] **Step 3:** implementar lib, componente e encaixe na agenda.
- [ ] **Step 4:** vitest PASS; tsc e lint limpos.
- [ ] **Step 5: Commit** — `feat(agenda): primeiros passos para a clínica nova`

### Task 9: Manual de ajuda

**Files:**
- Create: `src/content/ajuda/tabela-particular.md`
- Modify: `src/content/ajuda/indice.ts` (`{ parte: 'Configuração inicial', slug: 'tabela-particular', titulo: 'Tabela particular' }` logo depois de `config-convenios`), `src/content/ajuda/anamnese.md` (os 4 modelos que já vêm prontos e qual é o padrão), `src/content/ajuda/checklist.md` (o cartão de primeiros passos e seus itens), `src/content/ajuda/orcamentos.md` e `src/content/ajuda/pacientes.md` (escolher da tabela; aviso de valor não definido)

Capítulo novo no tom de `config-etiquetas.md`: "Para que serve", "Procedimentos que já vêm cadastrados" (só nomes, sem valores; defina os seus), "Definir ou mudar um valor", "Criar um procedimento", "Desativar", "Usar no tratamento e no orçamento". Sem imagens novas (não citar `/ajuda/img/` inexistente).

- [ ] **Step 1:** `npx vitest run tests/ajuda` → registrar o estado (passa hoje).
- [ ] **Step 2:** escrever/editar os arquivos.
- [ ] **Step 3:** `npx vitest run tests/ajuda` → PASS (índice ↔ arquivos, links internos válidos).
- [ ] **Step 4: Commit** — `docs(ajuda): tabela particular, anamneses prontas e primeiros passos`

### Task 10: Verificação final e roteiro de homologação

**Files:**
- Create: `docs/superpowers/specs/2026-12-08-dados-iniciais-roteiro-homologacao.md`

Roteiro curto no formato dos anteriores: (1) rodar `supabase/2026-12-08-dados-iniciais.sql` na homologação antes do merge; conferir `SELECT count(*) FROM private_procedures` por clínica e os 4/3 modelos; (2) cadastro novo → cartão aparece, tabela com 47 nomes, 4 anamneses; (3) tratamento e orçamento particular escolhendo da tabela, incluindo item sem valor; (4) Recepcionista não edita a tabela; (5) dispensar o cartão; (6) clínicas antigas sem cartão. Produção só com autorização do dono, SQL antes do merge na main.

- [ ] **Step 1:** `npm test` → todos passam.
- [ ] **Step 2:** `npm run test:rls` → `0 falha(s)`.
- [ ] **Step 3:** `npx tsc --noEmit` e `npm run lint` limpos; `npm run build` conclui.
- [ ] **Step 4:** escrever o roteiro.
- [ ] **Step 5: Commit** — `docs(dados-iniciais): roteiro de homologação`
