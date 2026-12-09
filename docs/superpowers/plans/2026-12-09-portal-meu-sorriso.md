# Meu sorriso: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A aba Tratamento do portal vira "Meu sorriso". Ela mostra a barra de progresso e a boca desenhada, com cada dente pintado conforme o tratamento. Tocar num dente mostra o que foi feito ou o que falta nele. A lista atual continua embaixo.

**Architecture:**
- **Dados:** `PortalDeps.tratamentos()` passa a trazer os números dos dentes (`treatment_teeth.tooth_number`).
- **Regras puras:** em `src/lib/portal/sorriso.ts`, testadas com Vitest. Cobrem a cor de cada dente, o progresso, os nomes dos dentes e os rótulos.
- **Tela:** um componente de cliente desenha os dentes com a geometria de `src/components/paciente/odontogramaFormas.ts` e controla o dente selecionado. A página continua no servidor.
- **Banco:** nenhuma mudança, sem SQL.

**Tech Stack:** Next.js 16.2 (App Router; ler `node_modules/next/dist/docs/` antes de mexer em página), Supabase (service role), Vitest, Tailwind com os tokens de `globals.css`.

**Spec:** `docs/superpowers/specs/2026-12-09-portal-meu-sorriso-design.md`. A seção "Regras do desenho" é obrigatória.

## Global Constraints

- **Ambiente:**
  - Worktree `c:\Workspace\odontologia-portal`, branch `feat/portal-meu-sorriso`.
  - Rodar o Vitest a partir de `C:/` com C maiúsculo: `cd C:/Workspace/odontologia-portal && npx vitest run …`.
  - Antes de `npx tsc --noEmit`, rodar `npx next typegen`.
- **Dados do paciente:**
  - Valores (`value`) e faces nunca saem do servidor para o portal.
  - Toda leitura filtra `clinic_id` e `patient_id`.
  - Nada do paciente em `console.*`.
- **Cores:** só tokens, como classes (`fill-success`, `stroke-petroleo-medio`, `bg-petroleo-100`…) ou `var(--color-…)`. Nunca hex nem a paleta padrão do Tailwind (`green-500` etc.).
  - O `Odontograma.tsx` da clínica usa hex: não copie as cores dele, só a geometria.
  - **Concluído:** contorno `success`, fundo `success` claro (`fill-success/15` ou equivalente).
  - **Em andamento:** contorno `warning`, fundo `warning` claro.
  - **Previsto:** contorno `petroleo-medio`, fundo `petroleo-100`.
  - **Dente sem cor:** fundo branco, contorno `linha-forte`.
  - **Raízes:** `porcelana-2` com contorno `linha-forte`.
  - **Gengiva:** degradê de `gengiva`.
- **Textos exatos (pt-BR):**
  - Título da aba e do atalho: `Meu sorriso`.
  - Progresso: `{N} de {M} procedimentos concluídos`.
  - Legenda: `Concluído`, `Em andamento`, `Previsto`.
  - Dica: `Toque num dente colorido para ver o que foi feito nele.`
  - Vazio: `Seu plano de tratamento aparecerá aqui.`
  - Bloco de leite: `Dentes de leite`.
  - Selos: `Feito · dd/mm/aaaa` (só `Feito` sem data), `Em andamento`, `Falta`.
- **Dependências:** nenhuma nova.
- **Commits:** em pt-BR, terminando com `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Dente repetido no mesmo tratamento** (duas linhas de `treatment_teeth` com 26): `dentes` sai `[26]`, uma vez só. Coberto na Task 1.
2. **Número fora da numeração FDI** (19, 0, 99): não é desenhado nem entra em `estados`, mas a lista mostra "dente 19". Coberto na Task 2.
3. **Todos os tratamentos cancelados:** `total` = 0. A tela mostra o vazio e não mostra a barra. Coberto na Task 2.
4. **Dente com um tratamento cancelado e outro concluído:** fica verde. **Dente só com cancelados:** fica branco e não é tocável. Coberto na Task 2.
5. **Tratamento sem `treatment_teeth`** (o join devolve `[]` ou `null`): `dentes` = `[]`, sem quebrar. Coberto na Task 1.

---

### Task 1: Dentes nos tratamentos do portal

**Files:**
- Modify: `src/lib/portal/repo.ts` (o tipo `TratamentoPortal` e `tratamentos()` em `createPortalDeps`)
- Test: `tests/portal/isolamento.test.ts` (fixture `treatments` e o caso "tratamentos devolve só os de A")

**Interfaces:**
- Produces: `TratamentoPortal` ganha `dentes: number[]`, em ordem crescente e sem repetição.
  - O select passa a ser `'id, procedure, status, completed_at, date, treatment_teeth(tooth_number)'`.
  - `faces` não é lido.

- [ ] **Step 1: Write the failing test.** Na fixture de `isolamento.test.ts`:
  - O tratamento de A recebe `treatment_teeth: [{ tooth_number: 26 }, { tooth_number: 11 }, { tooth_number: 26 }]`.
  - Os de B e C recebem `treatment_teeth: null`.
  - Acrescente ao caso existente: `expect(r[0].dentes).toEqual([11, 26])` e `expect(r[0]).not.toHaveProperty('faces')`.
  - Novo caso, `'tratamento sem dentes devolve lista vazia'`: chamar com `('c1', 'B')` e esperar `dentes` `[]`.
- [ ] **Step 2: Run:** `npx vitest run tests/portal/isolamento.test.ts`. **Expected:** FAIL (`dentes` undefined).
- [ ] **Step 3: Implement.** Implemente em `tratamentos()` e ajuste o tipo. Se o join vier `null` ou ausente, use `[]`. Conserte qualquer outro lugar que monte um `TratamentoPortal` (testes de `visao.test.ts` e `fakeDeps.ts`) acrescentando `dentes: []`.
- [ ] **Step 4: Run:** `npx vitest run tests/portal`, depois `npx next typegen && npx tsc --noEmit`. **Expected:** PASS e 0 erros.
- [ ] **Step 5: Commit:** `feat(portal): tratamentos do portal trazem os dentes`.

### Task 2: Regras do Meu sorriso

**Files:**
- Create: `src/lib/portal/sorriso.ts`
- Test: `tests/portal/sorriso.test.ts`

**Interfaces:**
- Consumes: `TratamentoPortal` (com `dentes`) da Task 1.
- Produces (todos exportados de `src/lib/portal/sorriso.ts`):

```ts
export type EstadoDente = 'concluido' | 'andamento' | 'previsto'
export const ARCADAS: {
  superior: number[]       // 18..11, 21..28
  inferior: number[]       // 48..41, 31..38
  leiteSuperior: number[]  // 55..51, 61..65
  leiteInferior: number[]  // 85..81, 71..75
}
export function ehDenteFDI(n: number): boolean           // está em alguma lista de ARCADAS
export function ehDeLeite(n: number): boolean            // quadrante 5–8
export function estadoDoDente(status: TratamentoPortal['status'][]): EstadoDente | null
export interface SorrisoView {
  total: number          // tratamentos não cancelados
  concluidos: number
  emAndamento: number
  estados: Record<number, EstadoDente>          // só dentes FDI com tratamento não cancelado
  porDente: Record<number, TratamentoPortal[]>  // mesma chave de estados; ordem: in_progress, planned, completed (completed do mais recente ao mais antigo por executado_em)
  mostrarLeite: boolean                         // algum dente de leite em estados
}
export function montarSorriso(t: TratamentoPortal[]): SorrisoView
export function nomeDoDente(n: number): string       // 'Primeiro molar de cima, lado esquerdo'
export function tituloDoDente(n: number): string     // 'Dente 26 · Primeiro molar de cima, lado esquerdo' | 'Dente de leite 54 · Primeiro molar de cima, lado direito'
export function rotuloAria(n: number, e: EstadoDente): string // 'Dente 26, primeiro molar de cima, lado esquerdo: em andamento'
export function rotuloDentes(dentes: number[]): string // '' | 'dente 26' | 'dentes 11 e 21' | 'dentes 11, 21 e 22'
```

- **Nomes do dente:** as tabelas de tipo e as regras de lado e arcada estão na spec, em "Nome do dente em português".
  - Na `rotuloAria`, o nome entra começando com minúscula.
  - O estado em palavras é `concluído`, `em andamento` ou `previsto`.
  - Para dente de leite, a `rotuloAria` começa com `Dente de leite 54, …`.

- [ ] **Step 1: Write the failing tests** em `tests/portal/sorriso.test.ts`. Use um helper `t(id, status, dentes, executado_em = null)`. Casos:
  - **`estadoDoDente`:**
    - `['completed','in_progress']` → `'andamento'`;
    - `['completed','planned']` → `'previsto'`;
    - `['completed','completed']` → `'concluido'`;
    - `['cancelled','completed']` → `'concluido'`;
    - `['cancelled']` → `null`;
    - `[]` → `null`.
  - **`montarSorriso` com o caso da prévia:**
    - limpeza concluída `[]`; restauração concluída `[16]`; canal concluído `[26]`; restauração concluída `[36]`; coroa em andamento `[26]`; facetas planejadas `[11,21]`; restauração planejada `[47]`; extração planejada `[38]`; clareamento planejado `[]`; e um cancelado `[46]`.
    - Esperado: `total` 9, `concluidos` 4, `emAndamento` 1.
    - Esperado: `estados` igual a `{11:'previsto',16:'concluido',21:'previsto',26:'andamento',36:'concluido',38:'previsto',47:'previsto'}` (o 46 fica de fora).
    - Esperado: `porDente[26].map(x=>x.status)` igual a `['in_progress','completed']`.
    - Esperado: `mostrarLeite` false.
  - **Ordem dos concluídos:** dois concluídos no 16, de `'2026-11-01'` e `'2026-12-01'`, saem em `porDente[16]` com o de dezembro primeiro.
  - **Fora da FDI:** `[19, 99, 0]` concluído → `estados` `{}`, mas `total` 1.
  - **Tudo cancelado:** `total` 0, `estados` `{}`.
  - **Leite:** planejado `[54]` → `mostrarLeite` true e `estados[54]` `'previsto'`. Cancelado `[54]` → `mostrarLeite` false.
  - **`nomeDoDente`:**
    - 26 → `'Primeiro molar de cima, lado esquerdo'`;
    - 11 → `'Incisivo central de cima, lado direito'`;
    - 38 → `'Dente do siso de baixo, lado esquerdo'`;
    - 45 → `'Segundo pré-molar de baixo, lado direito'`;
    - 54 → `'Primeiro molar de cima, lado direito'`;
    - 75 → `'Segundo molar de baixo, lado esquerdo'`;
    - 83 → `'Canino de baixo, lado direito'`.
  - **`tituloDoDente`:**
    - 26 → `'Dente 26 · Primeiro molar de cima, lado esquerdo'`;
    - 54 → `'Dente de leite 54 · Primeiro molar de cima, lado direito'`.
  - **`rotuloAria`:**
    - `(26,'andamento')` → `'Dente 26, primeiro molar de cima, lado esquerdo: em andamento'`;
    - `(54,'concluido')` → `'Dente de leite 54, primeiro molar de cima, lado direito: concluído'`.
  - **`rotuloDentes`:**
    - `[]` → `''`;
    - `[26]` → `'dente 26'`;
    - `[11,21]` → `'dentes 11 e 21'`;
    - `[11,21,22]` → `'dentes 11, 21 e 22'`.
  - **`ARCADAS`:**
    - `superior` começa `[18,17]`, tem 16 itens e `superior[8]` é 21;
    - `leiteInferior` começa `[85,84]` e termina em 75;
    - `ehDenteFDI(19)` false, `ehDenteFDI(65)` true.
- [ ] **Step 2: Run:** `npx vitest run tests/portal/sorriso.test.ts`. **Expected:** FAIL (o módulo não existe).
- [ ] **Step 3: Implement.** Crie `src/lib/portal/sorriso.ts` com as assinaturas acima. O módulo é puro e não importa nada de React. Para o progresso, ignore os cancelados.
- [ ] **Step 4: Run:** `npx vitest run tests/portal/sorriso.test.ts`. **Expected:** PASS.
- [ ] **Step 5: Commit:** `feat(portal): regras do Meu sorriso`.

### Task 3: Tela Meu sorriso

**Files:**
- Create: `src/components/portal/MeuSorriso.tsx` (`'use client'`: progresso, arcadas, legenda, dica ou vazio, e detalhe do dente selecionado)
- Create: `src/components/portal/DenteSorriso.tsx` (SVG de um dente)
- Modify: `src/app/p/[token]/tratamento/page.tsx` (`montarSorriso` + `<MeuSorriso view={…} />` acima de `<ListaTratamento>`)
- Modify: `src/components/portal/ListaTratamento.tsx` (o sufixo de dentes no item)
- Modify: `src/components/portal/AbasPortal.tsx` (o rótulo `'Tratamento'` passa a `'Meu sorriso'`)
- Modify: `src/components/portal/AtalhosInicio.tsx` (o título `'Meu tratamento'` passa a `'Meu sorriso'`; o detalhe fica igual)

**Interfaces:**
- Consumes:
  - `montarSorriso`, `ARCADAS`, `tituloDoDente`, `rotuloAria`, `rotuloDentes` e `SorrisoView` da Task 2;
  - `coroa`, `raizes`, `tipoDoDente`, `ehSuperior`, `GENGIVA`, `LINHA_GENGIVA`, `LARGURA` e `ALTURA` de `@/components/paciente/odontogramaFormas`;
  - `dataCompleta` de `./formato`.
- Produces:
  - `MeuSorriso({ view }: { view: SorrisoView })`;
  - `DenteSorriso({ n, estado }: { n: number; estado: EstadoDente | null })`.

- [ ] **Step 1: Desenho de um dente.** Implemente `DenteSorriso` como na prévia aprovada:
  - **Dente de cima:** raízes, gengiva com degradê, linha da gengiva, e a coroa preenchida inteira com a cor do estado.
  - **Dente de baixo:** o mesmo desenho, espelhado com `matrix(1 0 0 -1 0 ALTURA)`.
  - **Dente de leite:** use `deciduo = n >= 50` em `coroa` e `raizes`.
  - **Contorno:** espessura 1.2 com estado e 0.8 sem estado.
  - **Ids do SVG:** únicos por dente, com `useId`.
  - **Cores:** as das Global Constraints.
- [ ] **Step 2: `MeuSorriso`.**
  - **Progresso:** cartão com o texto do progresso (o número em destaque) e a barra. A barra tem um trecho `bg-success` com largura `concluidos/total` e, depois, um trecho `bg-warning` com largura `emAndamento/total`. O cartão some quando `total === 0`.
  - **Arcadas:** cartão com as arcadas `superior` e `inferior`. Cada fileira mostra os 8 dentes da esquerda, um divisor vertical `bg-linha` e os 8 da direita. O número do dente fica pequeno, em cima (arcada de cima) ou embaixo (arcada de baixo), na cor do contorno quando há estado e `text-tinta-4` quando não há.
  - **Dentes de leite:** se `mostrarLeite`, o subtítulo `Dentes de leite` e as fileiras `leiteSuperior` e `leiteInferior`.
  - **Legenda:** a mesma do texto exato.
  - **Dente com estado:** é um `<button type="button" aria-label={rotuloAria(n, estado)} aria-pressed={selecionado}>`. Quando selecionado, fica com fundo `bg-petroleo-50`.
  - **Dente sem estado:** não é botão (`<div aria-hidden>`).
  - **Abaixo da legenda:**
    - antes da seleção, a dica (quando `total > 0`) ou o texto de vazio (quando `total === 0`);
    - com um dente selecionado, um `<section aria-live="polite">` com `tituloDoDente(n)` e a lista de `porDente[n]`, cada item com o selo.
  - **Selos:** reaproveitam as mesmas classes de `ListaTratamento`, com `Em andamento` igual a `Falta` no estilo atual dela.
  - **Largura:**
    - Cada fileira ocupa a largura do cartão, sem rolagem horizontal em 360 px.
    - Cada dente usa `flex-1 min-w-0 max-w-[22px]`, com o SVG em `width="100%"` e `viewBox` `-1 0 ${LARGURA+2} ${ALTURA}`.
- [ ] **Step 3: Página e lista.**
  - Em `tratamento/page.tsx`, chame `deps.tratamentos` uma vez só e passe o resultado tanto para `separarTratamento` quanto para `montarSorriso`.
  - Coloque um `<h1>` `Meu sorriso` no topo do conteúdo, como nas outras telas do portal (siga o estilo de título que elas já usam, se houver).
  - Em `ListaTratamento`, quando `rotuloDentes(t.dentes)` não for vazio, mostre ` · {rótulo}` depois do procedimento, em `text-tinta-4`.
  - Troque os dois rótulos em `AbasPortal` e `AtalhosInicio`.
- [ ] **Step 4: Verificar.**
  - Rode `npx next typegen && npx tsc --noEmit` e `npx vitest run tests/portal`. **Expected:** 0 erros, PASS.
  - Rode `npx eslint src/components/portal src/app/p`. **Expected:** sem erros.
  - `grep -nE "#[0-9A-Fa-f]{3,6}|(green|blue|orange|red|gray|slate)-[0-9]" src/components/portal/MeuSorriso.tsx src/components/portal/DenteSorriso.tsx` não deve encontrar nada.
- [ ] **Step 5: Commit:** `feat(portal): aba Meu sorriso com o desenho dos dentes`.

### Task 4: Ajuda e roteiro

**Files:**
- Modify: `src/content/ajuda/pacientes.md` (o parágrafo da linha "No odontograma, cada dente com tratamento aparece colorido…")
- Create: `docs/superpowers/specs/2026-12-09-portal-meu-sorriso-roteiro-homologacao.md`

- [ ] **Step 1: Ajuda.** Depois do parágrafo do odontograma, acrescente: `O paciente vê esse mesmo desenho no portal, na aba **Meu sorriso**: cada dente aparece com uma cor só (concluído, em andamento ou previsto) e, ao tocar, o nome do procedimento e a situação. Valores não aparecem.`
- [ ] **Step 2: Roteiro.** Siga o formato de `docs/superpowers/specs/2026-12-08-avaliacao-roteiro-homologacao.md`: preparação, passos numerados com o resultado esperado, e uma seção de produção. Cubra os cenários listados na spec, em "Ajuda e homologação", e mais estes:
  - o atalho do Início e a aba do rodapé com o nome novo;
  - "Nenhum SQL a rodar".
- [ ] **Step 3: Verificar.** `npx vitest run` completo. **Expected:** tudo PASS.
- [ ] **Step 4: Commit:** `docs(portal): ajuda e roteiro do Meu sorriso`.
