# Portal do paciente — ficha de saúde e cadastro: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O paciente confere os próprios dados e preenche (ou revisa) a ficha de saúde pelo portal. A ficha é pedida a quem não tem nenhuma ou tem uma com mais de 6 meses, pelo cartão no Início, por uma linha na confirmação automática e por um botão da recepção.

**Architecture:**
- **Regras puras** em `src/lib/portal/ficha/*`, testadas com Vitest: situação da ficha, escolha do modelo, respostas levadas para a revisão, comparação e validação do envio.
- **Gravação atômica** pela função SQL `portal_salvar_ficha` (service role), que grava o cadastro e a anamnese juntos.
- **Rota do paciente** em `/p/[token]/api/ficha`, no padrão de `src/lib/portal/rotasAgenda.ts`, com a sessão do cookie.
- **Página** `/p/[token]/ficha`, com um componente cliente de dois passos.
- **Lado da equipe:**
  - linha na confirmação, no ciclo de mensagens;
  - selos e destaque na aba Anamneses;
  - ação `ficha` no cartão do portal da ficha do paciente;
  - opção em Configurações → Portal do paciente.

**Tech Stack:** Next.js 16.2 (App Router; ler `node_modules/next/dist/docs/` antes de criar rotas ou páginas), Supabase (Postgres, service role), Vitest, PGlite (`npm run test:rls`), Tailwind com os tokens de `globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-08-portal-ficha-saude-design.md`. O §6.8 traz decisões de casos de borda, que são obrigatórias.

## Global Constraints

- **Ambiente e ferramentas:**
  - Trabalhar na worktree `c:\Workspace\odontologia-portal`, branch `feat/portal-ficha`. Os `node_modules` já existem.
  - Rodar o Vitest a partir de `C:/` maiúsculo: `cd C:/Workspace/odontologia-portal && npx vitest run …`.
  - Antes de `npx tsc --noEmit`, rodar `npx next typegen`.
- **SQL:**
  - Tudo em `supabase/2026-12-08-portal-ficha.sql`, idempotente, com as mesmas definições refletidas em `supabase/schema.sql`, que só recebe acréscimos no fim, no padrão existente. Terminações de linha LF.
  - Cabeçalho: "Rode depois de supabase/2026-12-08-portal-cuidados.sql".
- **Dados do paciente e acesso:**
  - Nada do paciente (nome, telefone, data de nascimento, respostas, ids) em URL ou em `console.*`. Logs de erro levam só `(e as Error).message`.
  - O `clinicId` e o `patientId` vêm sempre da sessão do portal, nunca do corpo da requisição.
- **Interface:**
  - Cores só pelos tokens (`petroleo*`, `tinta*`, `linha*`, `porcelana*`, `gengiva*`), nunca hex solto. O destaque de "Sim" usa `bg-gengiva-50 text-gengiva-escuro`.
  - Textos de tela em português do Brasil. Máscaras de telefone e CPF reaproveitam `src/lib/mascaras.ts`.
- **Regras da ficha:**
  - Seis meses: exatamente 6 meses ainda é `em_dia`. Do dia seguinte em diante, `revisar`. Os meses são somados no fuso da clínica.
  - Respostas: no máximo 1000 caracteres por resposta de texto. Nenhuma pergunta é obrigatória.
- **Validação do cadastro:**
  - `phone`: vazio, ou 10 a 11 dígitos depois de `soDigitos`.
  - `email`: vazio, ou até 254 caracteres com o formato `x@y.z`.
  - Endereço: cada campo até 120 caracteres; `state` vazio ou 2 letras (gravado em maiúsculas); `zip` vazio ou 8 dígitos. Um endereço com todos os campos vazios é gravado como `NULL`.
  - Convênio: `insurance_card` até 30 caracteres; `insurance_card_valid_until` vazio ou uma data válida `AAAA-MM-DD`. "Particular" grava `insurance_plan_id`, `insurance_card` e `insurance_card_valid_until` como `NULL`.
- **Textos fixos (copiar exatamente):**
  - Cartão do Início: título "Atualize sua ficha de saúde", subtítulo "Leva uns 2 minutos", botão "Começar".
  - Passos: "Seus dados", "Sua saúde". Na revisão, o botão é "Nada mudou" e o envio final é "Enviar".
  - Campos protegidos: "Para mudar, fale com a clínica".
  - Fim: "Obrigado! A clínica já recebeu." e o botão "Voltar ao início".
  - Ficha em dia: "Sua ficha de saúde está em dia" e o botão "Atualizar mesmo assim".
  - Indisponível: "A ficha de saúde não está disponível agora" e o botão "Voltar ao início".
  - Linha na confirmação: `\n\nAntes da consulta, atualize sua ficha de saúde: ${urlPortal}/ficha`.
  - Botão da recepção: "Enviar ficha de saúde". Mensagem: `Olá, {paciente}! Antes da sua próxima consulta na {clinica}, preencha sua ficha de saúde: {portal}` (com `{portal}` = url do portal + `/ficha`).
  - Selos: "Preenchida pelo paciente em dd/mm/aaaa" e "Confirmada pelo paciente sem mudanças em dd/mm/aaaa".
  - Configuração: rótulo "Pedir ficha de saúde aos pacientes"; explicação "Pede a ficha a quem não tem ou tem ficha com mais de 6 meses, no Início do portal e na mensagem de confirmação."
  - Aba do portal: rótulo "Cuidados". Texto vazio: "Aqui vão aparecer os cuidados após os seus procedimentos."
- **Erros da rota do portal:**
  - Sem sessão: 401, `SEM_SESSAO`.
  - Clínica bloqueada: 403, `ERRO_BLOQUEADA` de `src/lib/portal/agenda.ts`.
  - `ficha_saude` desligada ou clínica sem modelo: 403, "A ficha de saúde não está disponível agora".
  - Pedido inválido: 422, "Confira os dados e tente de novo.".
  - Falha inesperada: 500, `INTERNAL_ERROR`.

## Review Focus

1. **A clínica mudou o modelo desde a última ficha** (pergunta apagada, opção removida ou pergunta nova). A revisão leva só as respostas válidas, e "Nada mudou" é aceito com esse conjunto. Testes na Task 2 e na Task 3.
2. **Toque duplo em "Enviar".** Só uma anamnese é gravada. Teste na Task 1 (SQL) e trava do botão na Task 4.
3. **Clínica sem nenhum modelo de anamnese.** O cartão não aparece, nenhuma linha vai na confirmação e a rota responde 403 sem gravar. Testes nas Tasks 3 e 5.
4. **Modelo de confirmação sem `{portal}`.** O paciente com ficha pendente recebe a linha mesmo assim. Teste na Task 5.
5. **Paciente escolhe "Particular" com carteirinha preenchida.** Convênio, carteirinha e validade ficam `NULL`. Testes na Task 2 e na Task 1.

---

### Task 1: SQL — origem da anamnese, evento e gravação atômica

**Files:**
- Create: `supabase/2026-12-08-portal-ficha.sql`
- Modify: `supabase/schema.sql` (acréscimo no fim)
- Modify: `tests/integracao/rls/run.mjs` (constante `FICHA` e cenários)

**Interfaces:**
- Produces:
  - `anamneses.source TEXT NOT NULL DEFAULT 'clinica' CHECK (source IN ('clinica','paciente'))`.
  - `anamneses.unchanged_from UUID REFERENCES anamneses(id) ON DELETE SET NULL`.
  - `portal_events.kind` passa a aceitar também `'ficha_enviada'` (recriar a CHECK com a lista atual + o novo valor).
  - Função `public.portal_salvar_ficha(p_clinic UUID, p_patient UUID, p_dados JSONB, p_template UUID, p_answers JSONB, p_notes TEXT, p_unchanged_from UUID) RETURNS UUID`, `SECURITY DEFINER SET search_path = public`. `REVOKE` de `PUBLIC, anon, authenticated` e `GRANT EXECUTE` só para `service_role`.
    - `p_dados` tem as chaves `phone, email, address, insurance_plan_id, insurance_card, insurance_card_valid_until`, já validadas pelo servidor. `address` é um objeto ou `null`.
    - Confere: o paciente é da clínica; o modelo é da clínica; `insurance_plan_id`, quando não nulo, é da clínica; `p_unchanged_from`, quando não nulo, é uma anamnese do mesmo paciente e clínica. Qualquer falha lança `RAISE EXCEPTION 'ficha_invalida'`.
    - Faz o `UPDATE` só desses seis campos de `patients`.
    - Idempotência: se a anamnese mais recente do paciente tiver `source = 'paciente'`, `created_at > now() - interval '2 minutes'`, o mesmo `template_id` e `answers = p_answers`, devolve o id dela sem inserir.
    - Caso contrário, insere a anamnese com `source = 'paciente'`, `ai_used = false`, `notes = p_notes`, `unchanged_from = p_unchanged_from` e devolve o id novo.

- [ ] **Step 1: Escrever os cenários de `test:rls`** em `run.mjs`, seguindo o padrão dos cenários de `CUIDADOS`. O SQL é carregado sobre o schema antigo e sobre o novo, e os cenários verificam:
  - rodar o SQL duas vezes não dá erro;
  - `anon` e `authenticated` não conseguem executar `portal_salvar_ficha`;
  - com o service role, a chamada grava o cadastro e a anamnese, e a anamnese fica com `source = 'paciente'`;
  - modelo de outra clínica → exceção, e nem o cadastro nem a anamnese mudam;
  - `p_unchanged_from` de outro paciente → exceção, sem gravar nada;
  - convênio de outra clínica → exceção;
  - duas chamadas iguais seguidas → uma só anamnese, e o mesmo id devolvido;
  - `p_dados` com `insurance_plan_id`, `insurance_card` e validade nulos → os três ficam `NULL`;
  - anamnese antiga sem `source` → vale `'clinica'`;
  - `INSERT` em `portal_events` com `kind = 'ficha_enviada'` é aceito.
- [ ] **Step 2: Rodar** `npm run test:rls`. Esperado: os cenários novos falham porque o arquivo SQL ainda não existe.
- [ ] **Step 3: Escrever o SQL e refletir em `schema.sql`.**
- [ ] **Step 4: Rodar** `npm run test:rls`. Esperado: tudo ok.
- [ ] **Step 5: Commit** `feat(ficha): anamnese do paciente, evento e gravação atômica`.

### Task 2: Regras puras da ficha

**Files:**
- Create: `src/lib/portal/ficha/regra.ts`, `src/lib/portal/ficha/validar.ts`
- Test: `tests/portal/fichaRegra.test.ts`, `tests/portal/fichaValidar.test.ts`

**Interfaces:**
- Consumes: `AnamnesisQuestion` e `AnamnesisTemplate` de `@/types`; `soDigitos` de `@/lib/mascaras`.
- Produces:
  - `type SituacaoFicha = 'nova' | 'revisar' | 'em_dia'`
  - `situacaoFicha(ultimaCriadaEm: string | null, agora: Date, tz: string): SituacaoFicha`
  - `escolherModelo<T extends { id: string; is_default?: boolean; created_at: string }>(modelos: T[], preferidoId?: string | null): T | null`. Devolve o preferido se ele existir na lista; senão o padrão; senão o mais antigo; senão `null`.
  - `respostasLevadas(anteriores: Record<string, string>, perguntas: AnamnesisQuestion[]): Record<string, string>`. Mantém só as perguntas que existem no modelo e cujo valor é válido: `yesno` ∈ {"Sim","Não"}, `options` ∈ `options`, `text` sempre. Os valores saem normalizados.
  - `normalizarRespostas(r: Record<string, string>): Record<string, string>`. Tira os espaços das pontas e remove as chaves com valor vazio.
  - `respostasIguais(a: Record<string, string>, b: Record<string, string>): boolean`. Compara depois de normalizar.
  - `type DadosCadastro = { phone: string | null; email: string | null; address: { street: string; number: string; complement: string; neighborhood: string; city: string; state: string; zip: string } | null; insurance_plan_id: string | null; insurance_card: string | null; insurance_card_valid_until: string | null }`
  - `type EnvioFicha = { dados: DadosCadastro; ficha: { template_id: string; answers: Record<string, string>; nada_mudou: boolean; revisada_id: string | null } }`
  - `lerEnvioFicha(body: unknown, perguntas: (templateId: string) => AnamnesisQuestion[] | null): EnvioFicha | null`
    - Devolve `null` em qualquer campo inválido, conforme Global Constraints. Ignora chaves desconhecidas.
    - Valida os ids com `isUuid`.
    - Valida cada resposta contra as perguntas do modelo: id existente e valor válido para o tipo.
    - Normaliza as respostas, os vazios do cadastro (viram `null`) e "Particular".

- [ ] **Step 1: Escrever os testes.**
  - `situacaoFicha`:
    - `null` → `'nova'`;
    - criada em `2026-06-08T12:00:00Z` com agora `2026-12-08T12:00:00Z` e tz `America/Sao_Paulo` → `'em_dia'`;
    - agora `2026-12-09T12:00:00Z` → `'revisar'`;
    - criada em 31/05 com agora em 30/11 → `'em_dia'` (dia limitado ao fim do mês);
    - criada em `2026-06-08T02:00:00Z` (07/06 em São Paulo) com agora `2026-12-08T01:00:00Z` (07/12 em São Paulo) → `'em_dia'`.
  - `escolherModelo`:
    - o preferido existente vence;
    - um preferido inexistente cai no padrão;
    - sem padrão, fica o mais antigo;
    - uma lista vazia dá `null`.
  - `respostasLevadas`:
    - uma pergunta apagada some;
    - uma opção removida some;
    - "Sim" continua;
    - um texto com espaços sai aparado;
    - uma pergunta nova fica ausente.
  - `respostasIguais`: `{a:'Sim', b:''}` é igual a `{a:' Sim '}`, e `{a:'Sim'}` é diferente de `{a:'Não'}`.
  - `lerEnvioFicha`:
    - um corpo válido completo passa;
    - telefone com 9 dígitos → `null`;
    - telefone com máscara `(11) 98888-7777` → `'11988887777'`;
    - e-mail sem `@` → `null`;
    - CEP `01310-100` → `'01310100'`;
    - UF `sp` → `'SP'`;
    - endereço todo vazio → `address: null`;
    - validade `2026-02-30` → `null`;
    - carteirinha com 31 caracteres → `null`;
    - `insurance_plan_id: null` com carteirinha preenchida → carteirinha e validade `null`;
    - resposta de `options` fora da lista → `null`;
    - id de pergunta que não existe no modelo → `null`;
    - texto com 1001 caracteres → `null`;
    - chave extra `name` → ignorada (não aparece em `dados`);
    - `template_id` desconhecido (`perguntas` devolve `null`) → `null`.
- [ ] **Step 2: Rodar** `npx vitest run tests/portal/fichaRegra.test.ts tests/portal/fichaValidar.test.ts`. Esperado: FAIL, porque os módulos ainda não existem.
- [ ] **Step 3: Implementar.** Somar os meses reaproveitando a lógica de `addMonthsUtc` de `src/lib/messaging/schedule.ts`, aplicada sobre a data local da clínica (`todayYmd` de `src/lib/messaging/time.ts`). Comparar as datas `AAAA-MM-DD` locais: `revisar` quando a data local de agora é maior que a data local da criação + 6 meses.
- [ ] **Step 4: Rodar os testes.** Esperado: PASS.
- [ ] **Step 5: Commit** `feat(ficha): regras da ficha de saúde e validação do envio`.

### Task 3: Dados, envio e rota do portal + chave `ficha_saude`

**Files:**
- Create: `src/lib/portal/ficha/envio.ts`, `src/lib/portal/ficha/repo.ts`, `src/app/p/[token]/api/ficha/route.ts`
- Modify:
  - `src/lib/portal/config.ts` (`ficha_saude: boolean`, padrão `true`, em `PortalConfig`, `PORTAL_CONFIG_PADRAO`, `normalizePortalConfig` e `validatePortalConfig`, que aceita ausente ou boolean);
  - `src/lib/portal/repo.ts` (`EventoPortal.kind` ganha `'ficha_enviada'`);
  - `src/lib/portal/rotasAgenda.ts` (extrair `comSessao` para reaproveitar, sem mudar o comportamento da agenda).
- Test: `tests/portal/fichaEnvio.test.ts`, `tests/portal/config.test.ts`

**Interfaces:**
- Consumes: Task 2 (`lerEnvioFicha`, `escolherModelo`, `respostasLevadas`, `respostasIguais`, `situacaoFicha`); Task 1 (`portal_salvar_ficha`).
- Produces:
  - `interface FichaDeps`:
    - `modelos(clinicId: string): Promise<AnamnesisTemplate[]>`;
    - `ultimaAnamnese(clinicId: string, patientId: string): Promise<{ id: string; template_id: string | null; answers: Record<string, string>; notes: string | null; created_at: string } | null>`;
    - `cadastro(clinicId: string, patientId: string): Promise<CadastroPortal>`;
    - `convenios(clinicId: string): Promise<{ id: string; name: string }[]>`;
    - `salvar(p: { clinicId: string; patientId: string; dados: DadosCadastro; templateId: string; answers: Record<string, string>; notes: string | null; unchangedFrom: string | null }): Promise<string>`;
    - `registrarEvento(e: EventoPortal): Promise<void>`.
  - `type CadastroPortal = DadosCadastro & { name: string; cpf: string | null; birthdate: string | null; whatsapp: string | null }`
  - `type TelaFicha`:
    - `{ kind: 'indisponivel' }`
    - `{ kind: 'em_dia' | 'nova' | 'revisar'; cadastro: CadastroPortal; convenios: { id: string; name: string }[]; modelo: AnamnesisTemplate; respostas: Record<string, string>; revisadaId: string | null }`
    - `respostas` traz as `respostasLevadas` quando há uma ficha anterior, e `{}` quando não há. `revisadaId` é o id da última ficha, quando ela existe.
  - `montarTelaFicha(sessao: SessaoPortal, agora: Date, deps: FichaDeps): Promise<TelaFicha>`:
    - devolve `indisponivel` quando `ficha_saude` está desligada, quando `sessao.somenteLeitura` é verdadeiro ou quando não há modelo;
    - o modelo vem de `escolherModelo(modelos, ultima?.template_id)`.
  - `enviarFicha(body: unknown, sessao: SessaoPortal, agora: Date, deps: FichaDeps): Promise<Resposta>`, com `Resposta` vinda de `src/lib/portal/agenda.ts`:
    - quando a ficha está indisponível, devolve 403;
    - quando `lerEnvioFicha` devolve `null`, devolve 422;
    - com `nada_mudou: true`, exige `revisada_id === ultima.id` e `respostasIguais(answers, respostasLevadas(ultima.answers, perguntas))`; se falhar, 422. Nesse caso grava com `notes = ultima.notes` e `unchangedFrom = ultima.id`;
    - com `nada_mudou: false`, grava com `notes = null` e `unchangedFrom = null`;
    - se o `salvar` lançar `ficha_invalida`, devolve 422;
    - registra o evento `ficha_enviada` e devolve `{ status: 200, body: { ok: true } }`.
  - `createFichaDeps(admin: SupabaseClient): FichaDeps`, em `repo.ts`. Toda consulta filtra `clinic_id` e, quando cabe, também `patient_id`.
  - `POST /p/[token]/api/ficha`, que chama `comSessao('ficha', token, …)` e `enviarFicha`.
    - Atenção: `comSessao` hoje recusa `somenteLeitura` antes de tudo, com `ERRO_BLOQUEADA`. Isso continua igual.

- [ ] **Step 1: Escrever os testes** com `FichaDeps` falso, seguindo o padrão de `tests/portal/fakeDeps.ts`.
  - `montarTelaFicha`:
    - `ficha_saude: false` → `indisponivel`;
    - sem modelos → `indisponivel`;
    - sem anamnese → `nova` com `respostas: {}`;
    - anamnese de 7 meses → `revisar` com as respostas levadas e o `revisadaId`;
    - anamnese de 2 meses → `em_dia`, ainda com as respostas e o `revisadaId`, porque "Atualizar mesmo assim" usa os mesmos dados.
  - `enviarFicha`:
    - um envio válido chama `salvar` com o `clinicId` e o `patientId` da sessão, mesmo que o corpo traga outros ids em chaves extras;
    - "Nada mudou" com respostas iguais grava `unchangedFrom` e as `notes` da anterior;
    - "Nada mudou" com respostas diferentes → 422, sem chamar `salvar`;
    - "Nada mudou" com `revisada_id` diferente da última → 422;
    - o modelo foi alterado (pergunta apagada) e "Nada mudou" é enviado com o conjunto levado → 200;
    - `salvar` lança `Error('ficha_invalida')` → 422;
    - `ficha_saude` desligada → 403;
    - sem modelo → 403;
    - o evento registrado é `ficha_enviada`, sem conteúdo.
  - `config.test.ts`:
    - sem a chave, `normalizePortalConfig` dá `ficha_saude: true`;
    - `false` é mantido;
    - `validatePortalConfig` com `ficha_saude: 'x'` → erro.
- [ ] **Step 2: Rodar** os testes. Esperado: FAIL.
- [ ] **Step 3: Implementar** as dependências, o envio, a rota e a configuração. A rota responde por `publicJson`.
- [ ] **Step 4: Rodar** `npx vitest run tests/portal`. Esperado: PASS, incluindo os testes antigos de agenda depois da extração de `comSessao`.
- [ ] **Step 5: Commit** `feat(ficha): envio da ficha pelo portal e opção ficha_saude`.

### Task 4: Telas do portal — ficha, cartão do Início e aba "Cuidados"

**Files:**
- Create:
  - `src/app/p/[token]/ficha/page.tsx` (servidor: `exigirSessao` + `montarTelaFicha`);
  - `src/components/portal/FormFicha.tsx` (cliente: dois passos, envio e tela de obrigado);
  - `src/components/portal/CartaoFicha.tsx`.
- Modify:
  - `src/app/p/[token]/page.tsx` (busca a situação e mostra `CartaoFicha` acima de `AtalhosInicio` quando é `nova` ou `revisar` e a ficha não está indisponível);
  - `src/components/portal/AbasPortal.tsx` (rótulo "Cuidados");
  - `src/app/p/[token]/docs/page.tsx` (título e texto vazio);
  - `AtalhosInicio.tsx`, se o atalho usar o rótulo antigo.
- Test: `tests/portal/fichaTela.test.ts` (só a lógica de cliente extraída: `montarCorpoEnvio(estado): unknown`, em `src/lib/portal/ficha/cliente.ts`)

**Interfaces:**
- Consumes: Task 3 (`TelaFicha`, rota `POST /p/[token]/api/ficha`), Task 2 (`respostasIguais`).
- Produces: `montarCorpoEnvio(e: { dados: DadosCadastro; templateId: string; respostas: Record<string, string>; nadaMudou: boolean; revisadaId: string | null }): EnvioFicha`.

Comportamento, conforme o §6.4 do spec:
- **Passo 1, "Seus dados":** campos editáveis já preenchidos. Telefone com `mascaraTelefone`. Convênio é um `<select>` com "Particular" e os convênios da clínica. Carteirinha e validade só aparecem com convênio escolhido.
- **Campos só de leitura:** nome, CPF exibido como `***.***.***-` seguido dos 2 últimos dígitos (ou "—"), data de nascimento `dd/mm/aaaa` e WhatsApp com `exibirTelefone`. Abaixo deles, "Para mudar, fale com a clínica".
- **Passo 2, "Sua saúde":** usa os mesmos controles da aba Anamneses (Sim/Não e opções como botões, texto como `textarea` com `maxLength=1000`). Na revisão, o botão "Nada mudou" aparece no topo e envia com `nadaMudou: true` e as respostas levadas, sem as edições do passo 2. Os dados do passo 1 vão como estiverem. Se o paciente mexeu em alguma resposta, o envio sai com `nadaMudou: false`.
- **`em_dia`:** a página mostra primeiro "Sua ficha de saúde está em dia" com "Atualizar mesmo assim", que abre o caminho de revisão. `indisponivel` mostra o texto fixo com o botão "Voltar ao início".
- **Botões e retorno:** "Enviar" e "Nada mudou" ficam desabilitados durante o envio. Um erro mostra o `error` da resposta acima do botão. Sucesso mostra "Obrigado! A clínica já recebeu." com "Voltar ao início" (`/p/${token}`). Depois do sucesso, o cartão do Início some, porque a página é `force-dynamic`.

- [ ] **Step 1: Escrever o teste de `montarCorpoEnvio`.**
  - "Particular" zera convênio, carteirinha e validade.
  - `nadaMudou: true` mantém as respostas recebidas.
  - Os campos vazios viram `null`.
- [ ] **Step 2: Rodar** o teste. Esperado: FAIL.
- [ ] **Step 3: Implementar** as telas e o cartão. Ler antes `node_modules/next/dist/docs/` sobre `PageProps` e params como Promise.
- [ ] **Step 4: Rodar** `npx vitest run tests/portal`, `npx next typegen` e `npx tsc --noEmit`. Esperado: PASS e nenhum erro.
- [ ] **Step 5: Commit** `feat(ficha): telas da ficha no portal, cartão no Início e aba Cuidados`.

### Task 5: Linha da ficha na confirmação automática

**Files:**
- Modify:
  - `src/lib/messaging/schedule.ts` (`PlanInput.fichaPendente: Set<string>`; em `planAppointmentReminders`, só quando `type === 'confirmation'`, a linha fixa é acrescentada ao `body` se o paciente está em `fichaPendente` e tem entrada em `portalLinks`);
  - `src/lib/messaging/cycleData.ts` (inicializa `fichaPendente: new Set()`);
  - `src/lib/messaging/cycle.ts` (veja abaixo).
- Test: `tests/messaging/schedule.test.ts` e `tests/messaging/cycle.test.ts` (ou os arquivos de teste existentes do ciclo; usar o que já cobre `carregarLinksPortal`)

**Interfaces:**
- Consumes: Task 2 (`situacaoFicha`); Task 3 (`normalizePortalConfig(...).ficha_saude`).
- Produces: `carregarFichasPendentes(admin, clinicId, portalConfig, input): Promise<void>`, em `cycle.ts`. Ela roda antes de `carregarLinksPortal`.
  - Só roda com o portal ligado, `ficha_saude` ligada, alguma configuração `confirmation` ativa e a clínica com pelo menos um modelo.
  - Os alvos são os pacientes de `input.upcoming` com `birthdate` e consulta `scheduled`.
  - Busca o `max(created_at)` das anamneses por paciente, em lotes de `PORTAL_IN_CHUNK`, filtrando `clinic_id`.
  - Põe em `input.fichaPendente` os pacientes com situação `nova` ou `revisar`, calculada no fuso `input.cfg.timezone`.
  - Qualquer erro só é logado (`console.error('[cron] ficha', clinicId, errorMessage(err))`) e deixa o conjunto como estiver.
- `carregarLinksPortal` passa a seguir também quando `input.fichaPendente.size > 0`, mesmo sem `{portal}` em nenhum modelo. Os alvos continuam iguais.

- [ ] **Step 1: Escrever os testes.**
  - `planMessages`:
    - confirmação de um paciente em `fichaPendente` com link → o body termina com `\n\nAntes da consulta, atualize sua ficha de saúde: https://x/p/tok/ficha`;
    - o mesmo paciente sem link → sem a linha;
    - um paciente fora do conjunto → sem a linha;
    - um lembrete (`reminder`) → nunca leva a linha;
    - um modelo de confirmação sem `{portal}` → a linha aparece.
  - `carregarFichasPendentes`, com um admin falso:
    - sem anamnese → pendente;
    - anamnese de 1 mês → não pendente;
    - de 7 meses → pendente;
    - `ficha_saude: false` → conjunto vazio;
    - clínica sem modelo → conjunto vazio;
    - erro do banco → não lança e o conjunto fica vazio.
  - `carregarLinksPortal`: nenhum modelo com `{portal}` e `fichaPendente` não vazio → busca os links.
- [ ] **Step 2: Rodar** os testes. Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** `npx vitest run tests/messaging`. Esperado: PASS.
- [ ] **Step 5: Commit** `feat(ficha): pedido da ficha na mensagem de confirmação`.

### Task 6: Lado da equipe — selos, destaque, botão e configuração

**Files:**
- Modify:
  - `src/components/paciente/TabAnamneses.tsx` (selos e destaque);
  - `src/lib/portal/pacienteAcao.ts` (ação `ficha` e `TEXTO_FICHA_PORTAL`);
  - `src/app/api/portal/pacientes/[id]/route.ts` (aceitar `ficha`; com `ficha_saude` desligada, 422 "Ligue a ficha de saúde em Configurações → Portal do paciente.");
  - `src/components/paciente/PortalDoPaciente.tsx` (botão "Enviar ficha de saúde" ao lado de "Enviar link", com o mesmo estado de carregamento e a mesma mensagem de resultado);
  - `src/app/(dashboard)/configuracoes/portal/page.tsx` (opção `ficha_saude` com o rótulo e a explicação fixos);
  - `src/types/index.ts` (o tipo da anamnese, se houver, ganha `source` e `unchanged_from`).
- Test: `tests/portal/pacienteRota.test.ts` (estender), `tests/portal/fichaSelos.test.ts`

**Interfaces:**
- Produces:
  - `seloAnamnese(a: { source: 'clinica' | 'paciente'; unchanged_from: string | null; created_at: string }, tz: string): string | null`, em `src/lib/portal/ficha/selos.ts`. Devolve um dos dois textos fixos, com a data `dd/mm/aaaa` no fuso, ou `null` para as fichas da clínica.
  - `destacarResposta(q: AnamnesisQuestion, valor: string | undefined): boolean`. Verdadeiro só quando `q.type === 'yesno'` e o valor é `'Sim'`.
  - `AcaoPortal` ganha `'ficha'`. O contexto passa a incluir `fichaLigada: boolean`. A ação `ficha` exige data de nascimento e portal ligado, com as mesmas mensagens de `enviar`, e `fichaLigada`. Ela garante o link e envia `TEXTO_FICHA_PORTAL`, com `portal = url + '/ficha'`. A permissão continua a da rota: `pacientes`, `write`.

- [ ] **Step 1: Escrever os testes.**
  - `seloAnamnese`:
    - origem `paciente` sem `unchanged_from` → "Preenchida pelo paciente em 08/12/2026";
    - com `unchanged_from` → "Confirmada pelo paciente sem mudanças em 08/12/2026";
    - origem `clinica` → `null`;
    - `created_at` `2026-12-09T01:00:00Z` em São Paulo → "08/12/2026".
  - `destacarResposta`:
    - `yesno` com "Sim" → true;
    - `yesno` com "Não" → false;
    - `options` com "Sim" → false.
  - Ação `ficha`:
    - sem data de nascimento → 422 com a mensagem de `enviar`;
    - com o portal desligado → 422;
    - com a ficha desligada → 422 com a mensagem fixa;
    - no caso válido, envia o texto com `.../ficha` e o primeiro nome.
- [ ] **Step 2: Rodar** os testes. Esperado: FAIL.
- [ ] **Step 3: Implementar.** Na aba Anamneses, o selo aparece abaixo do nome do modelo e o destaque se aplica ao valor exibido. O fuso vem de onde a aba já obtém a data. Se ela não usa fuso, usar `America/Sao_Paulo`, como o resto da ficha do paciente.
- [ ] **Step 4: Rodar** `npx vitest run tests/portal`, `npx next typegen` e `npx tsc --noEmit`. Esperado: PASS e nenhum erro.
- [ ] **Step 5: Commit** `feat(ficha): selos e destaque na anamnese, botão de envio e opção nas configurações`.

### Task 7: Ajuda e roteiro de homologação

**Files:**
- Modify: a página de ajuda do portal em `src/lib/ajuda/` (onde estiver o artigo do portal do paciente), com uma seção "Ficha de saúde".
- Create: `docs/superpowers/specs/2026-12-08-portal-ficha-roteiro-homologacao.md`

O roteiro começa com **"PRIMEIRO O SQL, DEPOIS O DEPLOY"** e cobre:
- **A.** Rodar o SQL.
- **B.** Paciente sem ficha recebe o cartão, preenche e a ficha aparece na aba Anamneses com o selo.
- **C.** Paciente com ficha de 7 meses (ajustar `created_at` na homologação) faz a revisão com "Nada mudou" e recebe o selo de confirmação, com as observações copiadas.
- **D.** A revisão com uma resposta alterada grava uma ficha normal.
- **E.** O cadastro é atualizado e "Particular" limpa o convênio.
- **F.** Campos protegidos não são editáveis.
- **G.** A confirmação automática traz a linha para quem tem ficha pendente e não traz para quem está em dia.
- **H.** O botão "Enviar ficha de saúde" funciona.
- **I.** Desligar a opção nas configurações faz o cartão e a linha sumirem.
- **J.** A clínica bloqueada não aceita o envio.
- **K.** A aba se chama "Cuidados".

- [ ] **Step 1: Escrever a ajuda e o roteiro.**
- [ ] **Step 2: Rodar** `npx vitest run`, que inclui os testes de ajuda se existirem. Esperado: PASS.
- [ ] **Step 3: Commit** `docs(ficha): ajuda e roteiro de homologação`.
