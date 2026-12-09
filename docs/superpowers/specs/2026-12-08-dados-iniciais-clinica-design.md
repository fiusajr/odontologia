# Dados iniciais da clínica e primeiros passos — design

Data: 2026-12-08

## Intenção

Quem se cadastra sozinho (site, Instagram) entra num sistema vazio e não sabe por onde começar. Queremos que a clínica nova já encontre o básico pronto e um roteiro curto do que fazer primeiro. O dono pediu para só incluir o que for realmente útil ou o que o mercado já faz: o Codental (de onde vêm as clínicas que migramos) entrega 4 modelos de anamnese (Padrão, Infantil, Ortodôntica, Cirurgia de Implante) e uma tabela padrão de procedimentos ligada ao "Particular"; o Clinix também carrega tabela de preços pronta.

## O que já existe hoje

Toda clínica nasce com: cargos (`seed_clinic_roles`), 8 modelos de mensagem (`seed_message_settings`), 7 etiquetas (`seed_appointment_tags`) — chamados em `criar_clinica_cadastro` — e a "Anamnese Geral" (11 perguntas), criada pelo trigger `clinics_seed_anamnesis` via `seed_anamnesis_template` (`supabase/2026-11-06-anamnese-padrao.sql`). Globais: lista TUSS (370), motivos de glosa; modelos de receita/atestado ficam no código.

"Particular" **não é convênio**: é `insurance_plan_id` vazio. Nesse caso o procedimento é texto livre e o valor é digitado à mão, no tratamento (`src/components/paciente/TabTratamentos.tsx`, modais de novo e de editar tratamento) e no orçamento (`ModalNovoOrcamento` em `src/components/paciente/TabOrcamentos.tsx`). Comissões, relatórios, guias TISS e a saída do atendimento distinguem particular de convênio pela presença de `insurance_plan_id`.

## Objetivos

1. **Tabela de procedimentos particular** por clínica, que já nasce com uma lista de nomes comuns (sem valores), editável numa tela de Configurações, e que aparece para escolha no tratamento e no orçamento quando o convênio é Particular.
2. **3 modelos de anamnese novos** além da "Anamnese Geral": Infantil, Ortodôntica e Cirurgia/Implante.
3. **Primeiros passos**: lista curta na tela inicial, para o Dono, com itens que se marcam sozinhos.
4. **Clínicas existentes** (decisão do dono): também recebem a tabela particular com os nomes e os 3 modelos de anamnese, sem duplicar o que já têm.

## Fora do escopo

- Convênios pré-cadastrados, estoque, kits, laboratórios, horários, taxas de cartão (variam demais por clínica; mercado não entrega pronto).
- Valores sugeridos (VRPO ou outros): a tabela vem **só com os nomes** (decisão do dono).
- Procedimento da consulta na agenda (`ModalNovaConsulta`) continua texto livre.
- Importar a tabela particular do backup Codental.

## Anti-objetivos

- Mudar o significado de "Particular" (continua sendo "sem convênio"). Nada em comissões, relatórios, guias e saída do atendimento pode passar a tratar particular como convênio.
- Obrigar o uso da lista: digitar um procedimento que não está nela continua possível.
- Orçar ou lançar com valor que a pessoa não escolheu: procedimento sem valor na tabela não pode virar R$ 0 sem ela digitar.

## Abordagens consideradas

- **A. Tabela própria do particular (escolhida).** Tabela nova por clínica, tela própria, busca no tratamento e no orçamento. Não toca no que separa particular de convênio.
- **B. Convênio "Particular" escondido.** Reaproveitaria `TabelaOperadora` e `ProcedimentoPicker`, mas o tratamento passaria a ter `insurance_plan_id`; comissões, relatórios, guias e saída do atendimento teriam de ser corrigidos um a um. Descartada pelo risco.
- **C. `insurance_plan_procedures` com operadora nula = particular.** Exige afrouxar `code` obrigatório e `UNIQUE (insurance_plan_id, code)`, e confunde o nome "convênio" no código todo. Descartada.

## Design

### 1. Tabela de procedimentos particular

**Banco** (arquivo novo `supabase/2026-12-08-dados-iniciais.sql`, idempotente, mesmo estilo dos anteriores, e `supabase/schema.sql` atualizado):

- `private_procedures`: `id`, `clinic_id` (FK clinics, cascade), `name` (1–120, trim), `category` (texto, opcional), `value NUMERIC(10,2) NULL CHECK (value >= 0)` (nulo = "valor não definido"), `active BOOLEAN DEFAULT true`, `created_at`.
- Índice único `(clinic_id, lower(btrim(name)))`.
- RLS no padrão de cargos (`clinicas_leitura` / `clinicas_escrita`): leitura para `prontuario`, `orcamentos`, `financeiro`, `configuracoes`; escrita para `configuracoes`. Sem DELETE se a tela só desativar; se a tela apagar, policy de DELETE com escrita em `configuracoes` (chamada do builder).
- `seed_private_procedures(p_clinic)`: insere a lista padrão com `ON CONFLICT DO NOTHING` (pelo índice de nome), SECURITY DEFINER, REVOKE de `authenticated`. Chamada em `criar_clinica_cadastro` (junto das outras seeds) e, no fim do arquivo, para clínicas existentes **que ainda não têm nenhum procedimento particular** (rodar de novo não ressuscita o que a clínica apagou).
- Tratamentos e itens de orçamento **não** ganham FK para a tabela: continuam guardando o nome (texto) e o valor, como hoje. A tabela é só um atalho de preenchimento. (Evita mexer em tudo que lê `treatments` e `budget_items`.)

**Lista padrão** (proposta; o dono revisa na leitura do plano). Categoria → nomes:

- Clínico geral / prevenção: Consulta / avaliação; Consulta de urgência; Profilaxia (limpeza); Aplicação tópica de flúor; Raspagem supragengival; Radiografia periapical; Radiografia interproximal (bite-wing); Selante (por dente)
- Dentística: Restauração em resina – 1 face; Restauração em resina – 2 faces; Restauração em resina – 3 ou mais faces; Faceta em resina; Clareamento caseiro; Clareamento de consultório
- Endodontia: Tratamento de canal – incisivo/canino; Tratamento de canal – pré-molar; Tratamento de canal – molar; Retratamento de canal; Pulpotomia
- Periodontia: Raspagem subgengival (por sextante); Gengivoplastia; Cirurgia periodontal
- Cirurgia: Extração simples; Extração de dente incluso/semi-incluso (siso); Frenectomia; Biópsia
- Prótese: Coroa provisória; Coroa em porcelana / cerâmica; Coroa metalocerâmica; Núcleo / pino; Prótese total (dentadura); Prótese parcial removível; Placa de bruxismo; Restauração indireta (onlay/inlay)
- Implantodontia: Implante dentário (unidade); Coroa sobre implante; Enxerto ósseo; Prótese protocolo
- Ortodontia: Documentação ortodôntica; Instalação de aparelho fixo; Manutenção de aparelho fixo; Aparelho removível; Alinhadores; Contenção
- Odontopediatria: Consulta infantil; Restauração em dente decíduo; Extração de dente decíduo

**Tela** `Configurações > Tabela particular` (`/configuracoes/tabela-particular`, registrada em `src/lib/acesso/permissoes.ts` com módulo `configuracoes` e no índice de Configurações): lista agrupada por categoria, busca, valor editável em linha, "valor não definido" destacado, adicionar, renomear, desativar/reativar. Contador "X de Y com valor definido".

**Escolha no tratamento e no orçamento:** quando o convênio é Particular (tratamento) e em cada item do novo orçamento, o campo de procedimento vira uma busca na tabela particular (mesmo comportamento do `ProcedimentoPicker` de convênio: digitar filtra; escolher preenche nome e valor). Texto livre continua aceito. Se o escolhido não tem valor, o campo de valor fica **vazio**, com a dica "valor não definido na tabela". Mudar o valor no formulário não altera a tabela.

Regra do valor vazio (chamada do Claude, para cumprir o anti-objetivo sem mudar o comportamento de quem não usa a lista):
- **Tratamento:** se o procedimento veio da tabela particular sem valor e o campo de valor continua vazio, salvar é bloqueado com "Informe o valor (o procedimento não tem valor na tabela)". Digitar 0 é aceito. Texto livre mantém a regra de hoje (`parseFloat(value) || 0`).
- **Orçamento:** item com procedimento preenchido e sem valor passa a **bloquear** o salvar com mensagem apontando o item, em vez de ser descartado em silêncio (`TabOrcamentos.tsx` `handleSave`). Item totalmente em branco continua sendo ignorado.

### 2. Modelos de anamnese

- **Clínica nova:** `seed_anamnesis_template` cria os 4 modelos — "Anamnese Geral" (como hoje, marcada `is_default = true`), "Anamnese Infantil", "Anamnese Ortodôntica", "Anamnese Cirurgia/Implante" — só se a clínica não tem nenhum modelo (regra atual mantida).
- **Clínicas existentes:** bloco final do SQL insere **só os 3 novos**, cada um apenas se a clínica não tem modelo com o mesmo nome (comparação `lower(btrim(name))`). Não recria a "Anamnese Geral" que a clínica apagou ou renomeou. O importador do Codental não cria modelos de anamnese, então não há risco de quase-duplicatas importadas.
- **Modelo padrão** (chamada do Claude): hoje `modeloPadrao` (`src/lib/ia/anamnese/modelo.ts`) pega o primeiro por nome quando nenhum está marcado, e "Anamnese Cirurgia/Implante" passaria à frente da "Geral". Por isso: nas clínicas existentes sem nenhum `is_default`, marcar a "Anamnese Geral" (se existir) como padrão antes de inserir os novos. Se a clínica não tem "Geral" nem padrão marcado, marcar o modelo mais antigo que ela já tinha, preservando o comportamento atual.

O formato das perguntas é o mesmo (`text` | `yesno` | `options`).

Perguntas propostas (o dono revisa):

- **Infantil:** Nome do responsável; A criança tem algum problema de saúde?; Toma algum medicamento? Qual?; Tem alergia a medicamento ou alimento?; Já foi ao dentista antes? (sim/não); Usa ou usou chupeta ou mamadeira? (opções: Não / Chupeta / Mamadeira / Ambos); Chupa o dedo? (sim/não); Quantas vezes escova os dentes por dia? (opções); Alguém ajuda na escovação? (sim/não); Consome doces com frequência? (sim/não); Range os dentes à noite? (sim/não); Qual o motivo da consulta?
- **Ortodôntica:** Já usou aparelho ortodôntico? (sim/não); Tem dor ou estalo na articulação da mandíbula? (sim/não); Range ou aperta os dentes? (sim/não); Respira pela boca? (sim/não); Ronca? (sim/não); Tem hábito de roer unhas ou morder objetos? (sim/não); Já extraiu algum dente permanente? (sim/não); Toma algum medicamento? Qual?; O que mais incomoda no seu sorriso?
- **Cirurgia/Implante:** Tem pressão alta?; Tem diabetes? Está controlada? (opções: Não / Sim, controlada / Sim, não controlada); Tem problema cardíaco?; Usa anticoagulante (ex.: AAS, varfarina)?; Usa ou já usou bisfosfonato (remédio para osteoporose)?; Tem problema de cicatrização ou sangramento?; Fuma? (opções: Não / Sim / Ex-fumante); Faz radioterapia ou quimioterapia, ou já fez na cabeça/pescoço?; Tem alergia a medicamento, anestésico ou látex?; Está grávida ou amamentando?; Já fez cirurgia odontológica antes? Teve complicação?

### 3. Primeiros passos

Cartão no topo da tela inicial (`/agenda`), visível só para o Dono, enquanto houver item pendente e a clínica não tiver dispensado. Cada item tem link para a tela onde se resolve e se marca sozinho a partir dos dados:

1. Complete os dados da clínica — CNPJ (ou CPF de cobrança) e endereço preenchidos → `/configuracoes/clinica`
2. Defina os valores da sua tabela particular — pelo menos 1 procedimento ativo com valor → `/configuracoes/tabela-particular`
3. Configure seu horário de atendimento — algum profissional com `working_hours` → `/configuracoes/profissionais`
4. Conecte o WhatsApp — `whatsapp_connections.status = 'connected'` → `/configuracoes/mensagens` (ou a tela de conexão existente). A tabela não tem policy para usuários: o cálculo é feito numa RPC SECURITY DEFINER que devolve só os booleanos.
5. Cadastre seu primeiro paciente — existe paciente → `/pacientes`
6. Convide sua equipe (**opcional**) — mais de um usuário na clínica → `/configuracoes/usuarios`

Regras (chamadas do Claude):
- O item opcional aparece, mas **não conta** para concluir: a barra mostra "3 de 5" (só obrigatórios) e um dentista que trabalha sozinho consegue terminar.
- Ao completar os 5 obrigatórios, grava `clinics.onboarding_completed_at` e o cartão **não volta mais**, mesmo que algo deixe de valer depois (WhatsApp desconectado, procedimento desativado).
- "Dispensar" grava `clinics.onboarding_dismissed_at`. As duas colunas são novas e gravadas por RPC SECURITY DEFINER que só aceita o Dono.
- **Clínicas existentes não veem o cartão**: o SQL preenche `onboarding_dismissed_at` em todas as clínicas que já existem. É só para quem se cadastra daqui em diante.
- Itens cujo módulo não está no plano da clínica (ex.: WhatsApp fora do plano) não aparecem e não contam.

### 4. Ajuda

Atualizar o manual (`src/lib/ajuda/manual.ts`): tabela particular e primeiros passos.

## Restrições

- Next.js desta versão difere do conhecido: ler `node_modules/next/dist/docs/` antes de escrever código (AGENTS.md).
- Repositório público: nada de dados de clínica real em código, commits ou docs.
- SQL roda no SQL Editor de cada ambiente **antes** do merge/deploy (homologação, depois produção com autorização), idempotente. Redefinir `criar_clinica_cadastro` a partir da versão mais recente (`2026-12-04-etiquetas-consulta.sql`), mantendo tudo que ela faz.
- Testes de RLS reais (`npm run test:rls`) para a tabela nova e para as seeds; testes unitários para o cálculo dos primeiros passos.
- Usar os tokens de cor do novo layout.

## Fica a critério do builder

- Componente de busca: generalizar o `ProcedimentoPicker` ou criar um irmão para a tabela particular.
- Apagar de vez vs. só desativar procedimento na tela.
- Onde calcular os primeiros passos (uma RPC que devolve os 6 booleanos ou consultas no cliente), desde que respeite a RLS.
- Texto final da lista de procedimentos e das perguntas, dentro do proposto acima, após revisão do dono.
