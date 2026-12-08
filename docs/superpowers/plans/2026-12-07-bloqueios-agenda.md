# Bloqueios de agenda: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Permitir bloquear períodos da agenda (um profissional ou todos), refletir isso nos canais automáticos e avisar pelo WhatsApp os pacientes já marcados, com remarcação facilitada.

**Architecture:**
- Nova tabela `agenda_blocks` com RLS por clínica. A página da agenda lê e grava nela pelo cliente Supabase, como já faz com `appointments`.
- O carregador único de ocupados (`createAgendaDeps().carregar`) converte bloqueios em ocupados. Isso cobre WhatsApp, portal e voz. As funções SQL de marcação ganham a mesma trava.
- O aviso aos pacientes roda numa rota de servidor, que reaproveita `sendManual` e `garantirLinkPortal` e carimba `appointments.block_id`/`block_notified_at`. Gatilhos no banco limpam esse carimbo quando ele deixa de valer.

**Tech Stack:** Next.js (ler `node_modules/next/dist/docs/` antes de criar rota, conforme AGENTS.md), Supabase/Postgres (SQL manual em `supabase/`), FullCalendar 6, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-07-bloqueios-agenda-design.md`

## Global Constraints

- Branch `feat/bloqueios-agenda`. O PR vai para `develop`.
- O SQL novo, `supabase/2026-12-07-bloqueios-agenda.sql`, é idempotente, segue o cabeçalho padrão ("Como aplicar…") e **roda em cada ambiente antes do deploy**. Toda mudança dele é espelhada em `supabase/schema.sql`, com as funções idênticas byte a byte.
- Motivos: `ferias` → "Férias", `ausencia` → "Ausência", `evento` → "Evento", `outro` → "Outro".
- `professional_id` null significa "Todos os profissionais"; o rótulo na agenda é "Clínica".
- Dia inteiro grava de 00:00 do primeiro dia até 00:00 do dia seguinte ao último, no fuso da clínica (`clinics.timezone`).
- O motivo nunca entra na mensagem ao paciente.
- Selo: "Avisado: aguardando remarcação".
- Texto que substitui o link quando não há portal: `Responda esta mensagem para combinarmos um novo horário.`
- Permissões: criar, editar, excluir e avisar exigem `agenda` com nível `write`; ver exige `agenda` com nível `read`.
- Visual com os tokens de cor do layout petróleo/gengiva. Nada de cor solta.
- Repositório público: nenhum dado real de clínica em testes, commits ou docs.

## Review Focus

1. **Consulta que só encosta no bloqueio** (termina às 09:00 e o bloqueio começa às 09:00) não é afetada e não perde horário. Teste na Task 2.
2. **Bloqueio de "todos" com o filtro de profissional ligado** continua aparecendo e bloqueando. Testes nas Tasks 2 e 3.
3. **"Avisar" clicado duas vezes**, ou "avisar pendentes" depois de um envio parcial, não manda segunda mensagem a quem já foi avisado por este bloqueio. Teste na Task 4.
4. **Portal ligado e paciente sem data de nascimento:** o portal exige a data para entrar, então essa pessoa recebe o texto sem link. Teste na Task 4.
5. **Bloqueio de dia inteiro de vários dias** grava as datas certas no fuso da clínica, sem cortar o último dia. Teste na Task 2.

---

### Task 1: Banco: tabela, colunas, gatilhos e trava nas marcações

**Files:**
- Create: `supabase/2026-12-07-bloqueios-agenda.sql`
- Modify: `supabase/schema.sql` (espelho)
- Modify: `src/types/index.ts` (`Appointment`)
- Test: `tests/supabase/bloqueios-agenda.test.ts`

**Interfaces:**
- Produces:
  - tabela `agenda_blocks(id, clinic_id, professional_id null, start_time, end_time, all_day, reason, notes, created_by, created_at)`, com `CHECK (end_time > start_time)`, `CHECK (reason IN ('ferias','ausencia','evento','outro'))` e índice `(clinic_id, start_time, end_time)`;
  - `appointments.block_id UUID REFERENCES agenda_blocks(id) ON DELETE SET NULL` e `appointments.block_notified_at TIMESTAMPTZ`;
  - `public.horario_bloqueado(p_clinic UUID, p_professional UUID, p_start TIMESTAMPTZ, p_end TIMESTAMPTZ) RETURNS boolean`;
  - `Appointment.block_id?: string | null`, `Appointment.block_notified_at?: string | null`.

- [ ] **Step 1: Write the failing test.** Siga o modelo de `tests/supabase/etiquetas-consulta.test.ts`: um `describe.each([ARQUIVO, 'schema.sql'])` com o helper `funcao`. Testes:
  - `'tabela, colunas e checks'`: contém `CREATE TABLE IF NOT EXISTS agenda_blocks`, `CHECK (reason IN ('ferias','ausencia','evento','outro'))`, `ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES agenda_blocks(id) ON DELETE SET NULL` e `ADD COLUMN IF NOT EXISTS block_notified_at TIMESTAMPTZ`.
  - `'policies por agenda'`: contém `clinicas_leitura(ARRAY['agenda'])` e `clinicas_escrita(ARRAY['agenda'])` nas policies `agenda_blocks_ler`, `agenda_blocks_inserir`, `agenda_blocks_alterar` e `agenda_blocks_excluir`.
  - `'trava nas marcações'`: `funcao(sql,'book_whatsapp_appointment')` e `funcao(sql,'book_voice_appointment')` contêm `horario_bloqueado(p_clinic_id, p_professional_id, p_start, p_end)` seguido de `RAISE EXCEPTION 'HORARIO_OCUPADO'`.
  - `'aviso some quando deixa de valer'`:
    - `funcao(sql,'limpar_aviso_bloqueio_consulta')` testa `NEW.start_time IS DISTINCT FROM OLD.start_time`, o mesmo para `end_time` e `professional_id`, e zera `block_id` e `block_notified_at`;
    - `funcao(sql,'limpar_avisos_do_bloqueio')` faz `UPDATE appointments SET block_id = NULL, block_notified_at = NULL`.
  - `'funções idênticas no arquivo e no schema'`: as funções `horario_bloqueado`, `book_whatsapp_appointment`, `book_voice_appointment`, `limpar_aviso_bloqueio_consulta` e `limpar_avisos_do_bloqueio`.

- [ ] **Step 2: Run** `npx vitest run tests/supabase/bloqueios-agenda.test.ts`. Expected: FAIL (arquivo não existe).

- [ ] **Step 3: Write the SQL.**
  - **Tabela e policies.** Policies no padrão de `appointment_tags`, mas com `agenda` apenas e com policy de DELETE. Também um gatilho que impede trocar `clinic_id`, como `impedir_troca_clinica_etiqueta`, e que recusa `professional_id` de outra clínica.
  - **`horario_bloqueado`.** `LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public`. Corpo: `EXISTS (SELECT 1 FROM agenda_blocks b WHERE b.clinic_id = p_clinic AND (b.professional_id IS NULL OR b.professional_id = p_professional) AND b.start_time < p_end AND b.end_time > p_start)`.
  - **`book_whatsapp_appointment` e `book_voice_appointment`.** Recriar copiando as versões mais recentes: `supabase/2026-12-04-portal-paciente.sql` e `supabase/2026-12-03-comando-de-voz.sql`. A mudança é só uma: `OR public.horario_bloqueado(p_clinic_id, p_professional_id, p_start, p_end)` dentro do `IF` que dispara `HORARIO_OCUPADO`. Manter `REVOKE`/`GRANT` iguais.
  - **`limpar_aviso_bloqueio_consulta`.** `BEFORE UPDATE OF start_time, end_time, professional_id ON appointments`. Se algum dos três mudou e `NEW.block_id IS NOT NULL OR NEW.block_notified_at IS NOT NULL`, zera os dois.
  - **`limpar_avisos_do_bloqueio`.**
    - Em `BEFORE DELETE ON agenda_blocks`, zera os dois campos de `appointments WHERE block_id = OLD.id`.
    - Em `AFTER UPDATE ON agenda_blocks`, zera os mesmos campos onde `block_id = NEW.id AND NOT (start_time < NEW.end_time AND end_time > NEW.start_time AND (NEW.professional_id IS NULL OR professional_id = NEW.professional_id))`.
  - **Espelhar tudo em `schema.sql`.**

- [ ] **Step 4: Run** `npx vitest run tests/supabase`. Expected: PASS, inclusive `migration.test.ts`. Se `tests/integracao/rls/stubs.sql` ou `run.mjs` listarem as tabelas, inclua `agenda_blocks`.

- [ ] **Step 5: Add the fields to `Appointment`** em `src/types/index.ts` (comentário: "Aviso de bloqueio da agenda: preenchidos quando o paciente foi avisado"). Run `npx tsc --noEmit`. Expected: sem erros novos.

- [ ] **Step 6: Commit** `feat(agenda): tabela de bloqueios e trava nas marcações automáticas`.

---

### Task 2: Regras puras do bloqueio

**Files:**
- Create: `src/lib/agenda/bloqueios.ts`
- Test: `tests/agenda/bloqueios.test.ts`

**Interfaces:**
- Produces (todas exportadas de `@/lib/agenda/bloqueios`):
  - `type MotivoBloqueio = 'ferias' | 'ausencia' | 'evento' | 'outro'`
  - `const MOTIVOS_BLOQUEIO: Record<MotivoBloqueio, string>`
  - `type Bloqueio = { id: string; clinic_id: string; professional_id: string | null; start_time: string; end_time: string; all_day: boolean; reason: MotivoBloqueio; notes: string | null }`
  - `type FormBloqueio = { professionalId: string | null; de: string /*yyyy-mm-dd*/; ate: string; diaTodo: boolean; horaInicio: string /*HH:mm*/; horaFim: string }`
  - `periodoDoBloqueio(f: FormBloqueio, tz: string): { start: string; end: string } | { erro: string }`
  - `sobrepoe(a: { start_time: string; end_time: string }, b: { start_time: string; end_time: string }): boolean` (estrito: `a.start < b.end && a.end > b.start`)
  - `vale(b: Pick<Bloqueio,'professional_id'>, professionalId: string): boolean`
  - `consultasAfetadas<T extends Pick<Appointment,'start_time'|'end_time'|'status'|'professional_id'>>(apts: T[], b: Pick<Bloqueio,'professional_id'|'start_time'|'end_time'>, agora: Date): T[]`
  - `bloqueioNoHorario(bs: Bloqueio[], professionalId: string | null, start: Date, end: Date): Bloqueio | null`
  - `bloqueiosVisiveis(bs: Bloqueio[], professionalId: string | null): Bloqueio[]`
  - `ocupadosDosBloqueios(bs: Pick<Bloqueio,'professional_id'|'start_time'|'end_time'>[], profissionalIds: string[]): Ocupado[]` (`Ocupado` vem de `@/lib/agente/agendamento/horarios`)
  - `rotuloBloqueio(b: Bloqueio, nomeProfissional: (id: string) => string): string` → `"Férias · Clínica"` ou `"Férias · Dra. Anne"`

- [ ] **Step 1: Write the failing tests** (tz `America/Sao_Paulo`):
  - `periodoDoBloqueio` com dia todo, de `2027-01-12` até `2027-01-26` → `{ start: '2027-01-12T03:00:00.000Z', end: '2027-01-27T03:00:00.000Z' }`.
  - Com horas, em `2027-01-12` das `08:00` às `12:00` → `start '…T11:00:00.000Z'`, `end '…T15:00:00.000Z'`.
  - `ate < de` → `{ erro: 'A data final é anterior à inicial.' }`. Mesmo dia com `horaFim <= horaInicio` → `{ erro: 'O horário final precisa ser depois do inicial.' }`.
  - `consultasAfetadas`:
    - inclui `scheduled` e `confirmed` futuras que se sobrepõem;
    - exclui `cancelled`, `no_show`, as passadas (`start_time <= agora`) e a consulta que termina exatamente no início do bloqueio;
    - com `professional_id: null` pega todos os profissionais, e com profissional definido só o dele.
  - `bloqueioNoHorario`: acha o bloqueio de "todos" com qualquer profissional; com `professionalId` null (sem filtro) acha qualquer bloqueio no intervalo; devolve null quando só encosta.
  - `bloqueiosVisiveis(bs, 'p1')` → os de `p1` e os de "todos". Com `null` → todos.
  - `ocupadosDosBloqueios([{professional_id:null,...}], ['p1','p2'])` → 2 ocupados; com `professional_id:'p1'` → 1.
  - `rotuloBloqueio` nos dois formatos.

- [ ] **Step 2: Run** `npx vitest run tests/agenda/bloqueios.test.ts`. Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implement** `src/lib/agenda/bloqueios.ts`. Use `zonedDateTime` de `@/lib/messaging/time` e calcule o dia seguinte em UTC sobre a data civil, como `addDays` em `horarios.ts`. Os status ativos são os que não estão em `cancelled` nem `no_show`, como no carregador.

- [ ] **Step 4: Run.** Expected: PASS.

- [ ] **Step 5: Commit** `feat(agenda): regras puras dos bloqueios`.

---

### Task 3: Canais automáticos respeitam os bloqueios

**Files:**
- Modify: `src/lib/agente/agendamento/repo.ts:13-37` (`carregar`)
- Test: `tests/agente/agendamento/` (arquivo de testes do repo, se existir; senão `tests/agente/agendamento/repoBloqueios.test.ts` com `tests/fakeSupabase.ts`) e `tests/agente/agendamento/horarios*.test.ts`

**Interfaces:**
- Consumes: `ocupadosDosBloqueios` (Task 2).
- Produces: o retorno de `carregar` não muda de forma; os `ocupados` passam a incluir os bloqueios.

- [ ] **Step 1: Write the failing tests.**
  - `carregar` com um fake que devolve 2 profissionais, nenhuma consulta e um bloqueio `professional_id: null` → `ocupados` tem 2 itens, um por profissional, com o período do bloqueio.
  - `calcularHorarios` com esses ocupados não oferece horário dentro do bloqueio e oferece o horário colado no fim dele.

- [ ] **Step 2: Run.** Expected: FAIL.

- [ ] **Step 3: Implement.** Uma terceira consulta no `Promise.all`: `admin.from('agenda_blocks').select('professional_id, start_time, end_time').eq('clinic_id', clinicId).lt('start_time', to).gt('end_time', from)`. Concatene `ocupadosDosBloqueios(blocos, profs.map(p => p.id))`.

- [ ] **Step 4: Run** `npx vitest run tests/agente tests/portal tests/voz`. Expected: PASS. Os fakes antigos que não respondem a `agenda_blocks` precisam devolver lista vazia; ajuste o fake compartilhado, não cada teste.

- [ ] **Step 5: Commit** `feat(agenda): WhatsApp, portal e voz não oferecem horário bloqueado`.

---

### Task 4: Aviso aos pacientes (servidor)

**Files:**
- Create: `src/lib/agenda/aviso-bloqueio.ts`
- Create: `src/app/api/agenda/bloqueios/[id]/avisar/route.ts`
- Test: `tests/agenda/aviso-bloqueio.test.ts`

**Interfaces:**
- Consumes: `sobrepoe`, `vale` (Task 2); `sendManual`/`createManualDeps` (`src/lib/messaging/manual.ts`, `manualDeps.ts`); `garantirLinkPortal` (`src/lib/portal/links.ts`); `buildContext`/`renderTemplate` (`src/lib/messaging/templates.ts`); `normalizePortalConfig`; RPC `modulo_no_plano(p_clinic, 'portal_paciente')`.
- Produces:
  - `TEXTO_AVISO_BLOQUEIO`, cópia fixa:
    ```
    Olá, {paciente}! Sua consulta de {data} às {hora} com {profissional} precisará ser remarcada, pois não haverá atendimento nesse horário.
    Escolha um novo horário pelo portal: {portal}
    ```
  - `TEXTO_SEM_PORTAL = 'Responda esta mensagem para combinarmos um novo horário.'`
  - `textoAviso(modelo: string, ctx: TemplateContext): string`: `renderTemplate`. Se o modelo contém `{portal}` e `ctx.portal` está vazio, acrescenta `\n` + `TEXTO_SEM_PORTAL`.
  - `type ResultadoAviso = { id: string; ok: true } | { id: string; ok: false; motivo: 'nao_encontrada' | 'fora_do_bloqueio' | 'ja_avisado' | string }`. A string é o erro do envio, por exemplo `'Paciente sem WhatsApp válido'` ou `'Limite diário de mensagens atingido'`.
  - `avisarAfetados(input: { clinicId: string; bloqueio: Bloqueio; consultaIds: string[]; modelo: string; agora: Date }, deps: DepsAviso): Promise<ResultadoAviso[]>`
  - `interface DepsAviso`:
    - `consultas(clinicId, ids): Promise<ConsultaAviso[]>`, com `ConsultaAviso = { id; patient_id; professional_id; start_time; end_time; status; block_id; block_notified_at; patient: { name; birthdate }; professional_name }`;
    - `portalLigado(clinicId): Promise<boolean>`;
    - `linkPortal(clinicId, patientId): Promise<string>`;
    - `clinica(clinicId): Promise<{ name: string; timezone: string }>`;
    - `enviar(clinicId, patientId, body): Promise<{ status: number; body: unknown }>`;
    - `carimbar(clinicId, bloqueioId, consultaId, agora): Promise<void>`.
  - Rota `POST /api/agenda/bloqueios/[id]/avisar`:
    - corpo `{ consultaIds: string[]; modelo: string }`;
    - responde `200 { resultados: ResultadoAviso[] }`;
    - `404` se o bloqueio não é da clínica; `422` se o corpo for inválido (ids não-UUID, mais de 200 ids, modelo vazio ou maior que `MAX_MANUAL_LENGTH`).

- [ ] **Step 1: Write the failing tests** com deps falsas:
  - envia só para consultas ativas, futuras, sobrepostas e do profissional do bloqueio (ou de qualquer um, se o bloqueio é de todos). As demais voltam com `fora_do_bloqueio` ou `nao_encontrada`;
  - consulta com `block_id === bloqueio.id` e `block_notified_at` preenchido → `ja_avisado`, sem envio (Review Focus 3);
  - portal ligado e paciente com data de nascimento → texto com o link;
  - portal ligado e paciente **sem** data de nascimento → texto termina em `TEXTO_SEM_PORTAL` e `linkPortal` não é chamado (Review Focus 4);
  - portal desligado → texto termina em `TEXTO_SEM_PORTAL`;
  - envio com `status !== 200` → `ok:false` com a mensagem de erro do corpo, e `carimbar` não é chamado; envio ok → `carimbar` é chamado uma vez;
  - o texto enviado não contém o motivo nem as observações do bloqueio;
  - `textoAviso` sem `{portal}` no modelo e sem link → não acrescenta nada.

- [ ] **Step 2: Run** `npx vitest run tests/agenda/aviso-bloqueio.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `avisarAfetados`.** `aviso-bloqueio.ts` não importa nada de servidor (admin client, `next/*`), porque a Task 8 importa dele `TEXTO_AVISO_BLOQUEIO` e `ResultadoAviso` no cliente; as deps reais ficam na rota. Os envios são sequenciais (o limite diário é contado a cada envio). Para o contexto, monte `buildContext` com `appointment: { start_time, professionals: { name } }` no fuso da clínica.

- [ ] **Step 4: Implement the route.**
  - Antes de escrever, leia o guia de rotas em `node_modules/next/dist/docs/`.
  - A guarda é `exigirAcesso({ modulo: 'agenda', nivel: 'write' })`, como em `src/app/api/messages/send/route.ts`, e os params seguem `RouteContext<'/api/agenda/bloqueios/[id]/avisar'>`.
  - As deps reais usam o admin client:
    - `enviar` → `sendManual({ clinicId, patient_id, body }, createManualDeps(admin))`;
    - `carimbar` → `update({ block_id, block_notified_at: agora })` com `.eq('id').eq('clinic_id')`;
    - `portalLigado` → `normalizePortalConfig(clinics.portal_config).enabled && modulo_no_plano`.

- [ ] **Step 5: Run** `npx vitest run tests/agenda tests/acesso`. Expected: PASS, inclusive `rotas-cobertas.test.ts`.

- [ ] **Step 6: Commit** `feat(agenda): aviso aos pacientes afetados por bloqueio`.

---

### Task 5: Lembretes param para consultas avisadas

**Files:**
- Modify: `src/lib/messaging/cycleData.ts:64-73` (consulta `upcoming`)
- Modify: `src/lib/messaging/schedule.ts:320-342` (`staleReason`, tipo `StaleReason`)
- Modify: `src/lib/messaging/cycle.ts:140-142` (`cancelStale` lê `block_notified_at`)
- Test: `tests/messaging/schedule.test.ts`, `tests/messaging/repo.test.ts` ou `cycle.test.ts` (onde `loadPlanInput` já é testado)

**Interfaces:**
- Produces: `StaleReason` ganha `'block_notice'`; `ctx.appointment` de `staleReason` ganha `block_notified_at?: string | null`.

- [ ] **Step 1: Write the failing tests.**
  - `staleReason` de `confirmation` e de `reminder` com `appointment.block_notified_at` preenchido → `'block_notice'`.
  - `loadPlanInput` filtra `upcoming` com `.is('block_notified_at', null)`. Verifique no fake que o filtro foi aplicado, no mesmo estilo dos testes existentes.

- [ ] **Step 2: Run** `npx vitest run tests/messaging`. Expected: FAIL nos novos.

- [ ] **Step 3: Implement.** Em `staleReason`, a checagem entra logo depois da de `cancelled`/`no_show`. Em `cancelStale`, o select de `appointments` passa a `'id, start_time, status, block_notified_at'`.

- [ ] **Step 4: Run** `npx vitest run tests/messaging`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(mensagens): sem lembrete para consulta avisada de bloqueio`.

---

### Task 6: Portal: remarcação de consulta avisada

**Files:**
- Modify: `src/lib/portal/repo.ts:41-50,99-103` (`ConsultaPortal`, `CAMPOS_CONSULTA`, `paraConsulta`)
- Modify: `src/lib/portal/agenda.ts` (`podeAlterar`, `candidatosRemarcar`, `consultarHorarios` modo remarcar)
- Test: `tests/portal/agenda.test.ts` (e `tests/portal/fakeDeps.ts`)

**Interfaces:**
- Produces:
  - `ConsultaPortal` ganha `block_notified_at: string | null` e `bloqueio_fim: string | null`. O valor sai de `block:agenda_blocks(end_time)` no select, achatado em `paraConsulta`.
  - `regrasRemarcar(c: ConsultaPortal, regras: RegrasAgendamento, agora: Date): RegrasAgendamento`. Se `bloqueio_fim` for futuro, devolve `dias_a_frente + ceil((bloqueio_fim - agora) / dia)`; senão devolve `regras`.
  - `podeAlterar(c, agora, horasMinimas)`: com `block_notified_at` preenchido, ignora o prazo (continua exigindo consulta ativa).

- [ ] **Step 1: Write the failing tests.**
  - `podeAlterar` de consulta avisada que começa daqui a 2 h, com `horasMinimas: 24` → `true`. A mesma sem aviso → `false`.
  - `consultarHorarios` modo remarcar, com bloqueio terminando 40 dias à frente e `dias_a_frente: 30`:
    - `dias` começa no dia de `bloqueio_fim` (fuso da clínica) e vai até 30 dias depois dele;
    - há horários depois do bloqueio;
    - `carregar` é chamado com `to` cobrindo a janela estendida.
  - `executarAcao` remarcar da mesma consulta, dentro do prazo, grava com `replaceId`.

- [ ] **Step 2: Run** `npx vitest run tests/portal/agenda.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**
  - Use `regrasRemarcar` em `candidatosRemarcar` e no modo remarcar de `consultarHorarios`, tanto em `fimJanela` quanto em `diasDisponiveis` e `janelaRemarcar`.
  - No modo remarcar, filtre `dias` para `>= todayYmd(new Date(c.bloqueio_fim), tz)` quando houver.
  - As telas `/p/[token]` já chamam `podeAlterar`, então não mudam.

- [ ] **Step 4: Run** `npx vitest run tests/portal`. Expected: PASS.

- [ ] **Step 5: Commit** `feat(portal): remarcação facilitada de consulta afetada por bloqueio`.

---

### Task 7: Agenda: ver, criar, editar e excluir bloqueios

**Files:**
- Create: `src/components/agenda/ModalBloqueio.tsx` (formulário de criar e editar; a lista de afetados entra na Task 8)
- Create: `src/components/agenda/PopoverBloqueio.tsx`
- Modify: `src/components/agenda/CalendarioAgenda.tsx` (prop `bloqueios`, eventos de fundo)
- Modify: `src/app/(dashboard)/agenda/page.tsx` (carregar, botão, cliques)
- Modify: `src/app/globals.css` (ou o CSS da agenda já usado): classe `.ev-bloqueio` listrada com tokens

**Interfaces:**
- Consumes: Task 2 inteira.
- Produces:
  - `CalendarioAgenda` ganha a prop `bloqueios: { bloqueio: Bloqueio; rotulo: string }[]`, renderizados como eventos `display: 'background'` com `classNames: ['ev-bloqueio']` e o rótulo como título.
  - `PopoverBloqueio({ bloqueio, rotulo, podeEditar, onEditar, onExcluir, onMarcarMesmoAssim, onFechar })`.
  - `ModalBloqueio({ clinicId, timezone, profissionais, inicial?: Bloqueio, padrao?: { professionalId, data }, onSalvo(b: Bloqueio), onFechar })`.

- [ ] **Step 1: Load blocks.** Na página, os bloqueios da janela (`janela.de`/`janela.ate`) são lidos junto com as consultas: `from('agenda_blocks').select('*').eq('clinic_id').lt('start_time', ate).gt('end_time', de)`. O `recarregar()` recarrega os dois.

- [ ] **Step 2: Render.** Passe `bloqueiosVisiveis(bloqueios, selectedProfessional?.id ?? null)` ao calendário, com `rotuloBloqueio`. As listras vêm do CSS `repeating-linear-gradient` com tokens de cor, e o rótulo fica no topo da faixa.

- [ ] **Step 3: Clicks.** No `onDateClick` da página, antes de abrir a Nova consulta, rode `bloqueioNoHorario(bloqueios, selectedProfessional?.id ?? null, inicio, inicio + 15 min)`. Se achar um bloqueio, abra o `PopoverBloqueio`. Nele:
  - **Editar** abre `ModalBloqueio` com `inicial`;
  - **Excluir** confirma e apaga (`delete().eq('id')`);
  - **Marcar consulta mesmo assim** segue para `abrirNovaConsulta`.

  Sem permissão de escrita, o popover só mostra os dados.

- [ ] **Step 4: Button.** "Bloquear agenda" ao lado de "Nova consulta", só com `editarAgenda`, abre `ModalBloqueio`. Campos:
  - profissional: select com "Todos os profissionais" (valor null) e os profissionais da clínica; o padrão é o do filtro atual;
  - de/até: o padrão é o dia atual;
  - "dia todo" ligado por padrão; desligado, mostra os horários;
  - motivo: o padrão é Férias;
  - observação.

  Salvar valida com `periodoDoBloqueio`, que mostra `erro` no próprio modal, e faz `insert`/`update` em `agenda_blocks` com `all_day` e `created_by`.

- [ ] **Step 5: Verify in the app.** Use o skill `run` ou `npm run dev` na homologação local:
  - criar bloqueio de um profissional e de todos;
  - conferir a faixa com e sem filtro;
  - clicar na faixa, editar e excluir;
  - "Marcar consulta mesmo assim" abre a Nova consulta.

  Depois rode `npx tsc --noEmit` e `npm run lint`. Expected: sem erros.

- [ ] **Step 6: Commit** `feat(agenda): bloquear agenda na tela da agenda`.

---

### Task 8: Agenda: afetados, aviso, selo e alerta na Nova consulta

**Files:**
- Modify: `src/components/agenda/ModalBloqueio.tsx` (lista de afetados e mensagem)
- Modify: `src/components/agenda/PopoverBloqueio.tsx` ("Avisar pacientes pendentes")
- Modify: `src/components/agenda/CalendarioAgenda.tsx` e `PopoverConsulta.tsx` (selo)
- Modify: `src/components/agenda/ModalNovaConsulta.tsx` (alerta)
- Create: `src/lib/agenda/avisoCliente.ts` (chamada da rota e resumo)
- Test: `tests/agenda/avisoCliente.test.ts`

**Interfaces:**
- Consumes: rota e tipos da Task 4; `consultasAfetadas`, `bloqueioNoHorario` (Task 2); `TEXTO_AVISO_BLOQUEIO`.
- Produces:
  - `resumoAviso(rs: ResultadoAviso[]): string`. Exemplos: `"6 avisados"`, `"6 avisados, 1 falhou"`, `"Nenhum aviso enviado"`.
  - `avisar(bloqueioId: string, consultaIds: string[], modelo: string): Promise<ResultadoAviso[]>` (`fetch` POST).
  - `podeReceber(p: Pick<Patient,'whatsapp'|'phone'|'whatsapp_opt_out'>): { ok: true } | { ok: false; motivo: 'sem WhatsApp' | 'recusou mensagens' }`, com `normalizePhone` (`src/lib/messaging/phone.ts`).
  - `seloAvisado(apt: Pick<Appointment,'status'|'block_notified_at'>): boolean`: verdadeiro com `block_notified_at` preenchido e status `scheduled`/`confirmed`.

- [ ] **Step 1: Write the failing tests** para `resumoAviso` (os três textos acima), `podeReceber` (opt-out → `recusou mensagens`; sem números válidos → `sem WhatsApp`) e `seloAvisado` (cancelada com carimbo → false).

- [ ] **Step 2: Run** `npx vitest run tests/agenda/avisoCliente.test.ts`. Expected: FAIL. Implemente e rode de novo. Expected: PASS.

- [ ] **Step 3: Affected list in the modal.**
  - Sempre que profissional ou período mudam e são válidos, busque as consultas da clínica que cruzam o período (`SELECT_CONSULTA`, `lt start_time fim`, `gt end_time início`) e aplique `consultasAfetadas`.
  - Mostre `⚠ N pacientes marcados neste período` e a lista com data, hora, nome e profissional.
  - Quem passa em `podeReceber` vem com caixa marcada. Quem não passa vem sem caixa, com o motivo e um link `waMe` ou o telefone.
  - Na edição, quem já tem `block_id === inicial.id` aparece como "já avisado", sem caixa.
  - A mensagem é um `textarea` com `TEXTO_AVISO_BLOQUEIO` e a legenda das variáveis `{paciente} {data} {hora} {profissional} {portal}`.
  - Botão: `Bloquear e avisar N` quando N > 0; senão `Bloquear`.

- [ ] **Step 4: Send.** Salvar grava o bloqueio. Depois, se houver marcados, chama `avisar` e mostra `resumoAviso` no modal, com "Tentar de novo" para os que falharam (mesmo fluxo, só os ids que falharam). Ao fechar, `recarregar()`.

- [ ] **Step 5: Pending notices.** No `PopoverBloqueio`, com escrita: "Avisar pacientes pendentes" abre o `ModalBloqueio` do bloqueio já salvo, com a lista dos afetados não avisados.

- [ ] **Step 6: Delete warning.** Na confirmação de excluir, se houver consultas com `block_id` igual ao do bloqueio, mostrar "N pacientes foram avisados desta ausência" com a lista (nome, data, hora).

- [ ] **Step 7: Badge.** Selo "Avisado: aguardando remarcação" no card do calendário (ícone pequeno com `title`, no padrão dos ícones existentes) e no `PopoverConsulta`, quando `seloAvisado`.

- [ ] **Step 8: Alert in Nova consulta.** O `ModalNovaConsulta` recebe `bloqueios` por prop. Quando profissional, data e hora escolhidos caem num bloqueio (`bloqueioNoHorario`), mostra acima do botão salvar: `"<Profissional | A clínica> está bloqueada neste horário: <Motivo>"`. Não impede salvar.

- [ ] **Step 9: Verify in the app** (WhatsApp da clínica de teste ligado, pacientes fictícios):
  - bloquear um período com 2 consultas, uma com data de nascimento e outra sem, com o portal ligado;
  - conferir as duas mensagens, uma com link e outra com o texto sem portal;
  - conferir o selo e que o portal deixa remarcar dentro do prazo;
  - remarcar e ver o selo sumir;
  - mover outra consulta avisada pela agenda e ver o selo sumir.

  Depois rode `npx tsc --noEmit`, `npm run lint` e `npx vitest run`. Expected: tudo verde.

- [ ] **Step 10: Commit** `feat(agenda): avisar pacientes afetados e selo de remarcação`.

---

### Task 9: Ajuda e verificação final

**Files:**
- Modify: `src/content/ajuda/agenda.md`

- [ ] **Step 1: Write the help section** "Bloquear a agenda (férias, ausências, feriados)":
  - como criar;
  - "Todos os profissionais";
  - o que acontece com WhatsApp, portal e voz;
  - aviso aos pacientes e selo;
  - excluir não avisa os pacientes;
  - folgas fixas continuam em Configurações → Profissionais.

  Se existir teste de ajuda (`tests/ajuda`) que liste as seções, atualize.

- [ ] **Step 2: Run** `npx vitest run`, `npm run lint` e `npm run build`. Expected: tudo passa.

- [ ] **Step 3: Commit** `docs(ajuda): bloquear a agenda`.
