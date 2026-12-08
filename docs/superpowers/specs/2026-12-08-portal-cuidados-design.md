# Portal do paciente, parte 2: cuidados pós-procedimento (design)

**Data:** 2026-12-08
**Ponto de partida:** o design aprovado do portal (`2026-12-04-portal-do-paciente-design.md`), §4 e §7. Este documento detalha a parte 2 e acrescenta os pontos aprovados pelo dono em 2026-12-08.
**Situação da parte 1:** na `develop` desde o PR #54, com o SQL já rodado em homologação e produção; o PR #55, de develop para main, aguarda o merge.

## 1. Intenção

Depois de uma extração, um implante ou um clareamento, o paciente recebe no WhatsApp o link do portal, e no portal encontra os cuidados para depois do procedimento. Hoje esses cuidados viram papel solto ou perguntas por telefone à recepção.

**Por quê (palavras do dono):** é um diferencial para vender, e reduz o trabalho da recepção. Também dá ao paciente mais um motivo para abrir o portal.

## 2. Objetivos, não-objetivos e anti-objetivos

**Objetivos**
- Quando um procedimento que tem guia de cuidados é concluído, o envio acontece com no máximo um clique, sem a recepção redigir nada.
- O paciente vê no portal os cuidados que recebeu, com o texto formatado, os mais recentes primeiro.
- A clínica escreve os próprios textos e escolhe as palavras-chave que ligam cada guia aos procedimentos.

**Não-objetivos (agora)**
- Lembretes de cuidados agendados, como "dia 3: tire os pontos".
- Imagens ou vídeos nos guias.
- O paciente responder ou confirmar a leitura pelo portal; a conversa continua no WhatsApp.
- Biblioteca de guias compartilhada entre clínicas.

**Anti-objetivos (seria fracasso mesmo funcionando)**
- O paciente receber um texto clínico que nenhum dentista revisou. Os modelos iniciais são rascunho até a revisão (§9).
- O paciente receber o mesmo cuidado duas vezes, ou o cuidado errado. Por exemplo, "remoção de implante" não pode virar cuidados de implante.
- Duas janelas abertas ao mesmo tempo no fim da consulta, ou o fluxo de baixa de material atrapalhado.
- Alguém ver os cuidados de outro paciente.

## 3. Restrições

As restrições da parte 1 continuam valendo (§5 do design original):
- Next.js desta versão: ler `node_modules/next/dist/docs/` antes de criar rotas.
- LGPD: páginas do portal com `noindex` e `no-store`, nada do paciente em URL nem em log.
- SQL rodado à mão antes do merge, primeiro na homologação, depois na produção; o SQL novo entra em `tests/integracao/rls/run.mjs`.
- Ações da equipe respeitam módulo e nível (`withClinic`).

## 4. Abordagens

O dono decidiu como o envio funciona em 2026-12-04 e não reabriu esse ponto:

| | Como funciona | Troca |
|---|---|---|
| **A, automático** | concluiu e casou com um guia: envia na hora | zero clique; envia sem ninguém olhar |
| **B, aviso** | pergunta "Enviar cuidados de X para Fulano?" | um clique; o dentista decide |
| C, só manual | só o botão "Enviar cuidados" | ninguém lembra de usar |

**Escolha do dono:** B é o padrão, e a clínica pode ligar A. O botão manual existe nos dois modos.

**Acréscimo aprovado em 2026-12-08:** o desenho original só previa o gatilho na aba Tratamentos. No código, um tratamento vira "Concluído" por três caminhos, e os três precisam do gatilho (§6.4).

## 5. Dados (SQL `supabase/2026-12-08-portal-cuidados.sql`)

**`care_guides`**, o guia de cada clínica:
- colunas: `id`, `clinic_id` (com cascade), `titulo`, `palavras_chave TEXT[]`, `exclusoes TEXT[]`, `corpo TEXT` (markdown simples), `ativo BOOLEAN DEFAULT true`, `created_at` e `updated_at`;
- o `titulo` é único por clínica, sem contar maiúsculas e minúsculas.

**`patient_care_guides`**, o que foi enviado:
- colunas: `id`, `clinic_id`, `patient_id` (com cascade), `guide_id` (com `ON DELETE SET NULL`), `treatment_ids UUID[]`, `titulo` e `corpo` copiados no envio, `sent_at`, `sent_by` (usuário, nulo no automático) e `via` (`'aviso'`, `'automatico'` ou `'manual'`);
- o paciente vê o texto que recebeu, mesmo que a clínica edite o guia depois.

**Regras:**
- RLS ligado e nenhuma política nas duas tabelas: só o service role acessa, como nas tabelas da parte 1.
- `excluir_paciente` não pode deixar de excluir um paciente só por causa de `patient_care_guides`. A tabela entra na lista de exclusões da verificação, como foi feito com as tabelas do portal.
- O CHECK de `message_settings.type` ganha `'care'`, e o de `messages.type` também. O SQL cria a linha `care` nas clínicas que já existem, ligada, com o texto padrão abaixo.
- A função nova `save_evolution_with_actions_v2` (§6.4).
- O texto padrão da mensagem `care` é "Olá, {paciente}! Seguem os cuidados após seu procedimento na {clinica}: {portal}".
- `clinics.portal_config` ganha a chave `cuidados_automatico`, com padrão `false`, normalizada em `src/lib/portal/config.ts`.

**Modelos iniciais:**
- Extração: palavras "extração", "exodontia" e "exo"; sem exclusões.
- Implante: palavra "implante"; exclusões "remoção de implante" e "explante".
- Clareamento: palavra "clareamento".
- O SQL cria os três modelos nas clínicas existentes. A função de cadastro de clínica nova também passa a criá-los, seguindo o mesmo padrão de `seed_message_settings`, que também ganha o texto `care`.
- Os textos vão no SQL como rascunho, escritos pelo construtor (§9).

## 6. Como funciona

### 6.1 Correspondência (função pura)

`acharGuias(procedimentos: string[], guias)` devolve os guias ativos que casam com algum procedimento, cada guia uma única vez, com os tratamentos que casaram com ele. As regras:
- o texto é comparado sem acento e em minúsculas, por palavra inteira, reaproveitando `src/lib/busca/texto.ts`;
- se uma exclusão do guia aparece no texto, o guia não casa, mesmo que a palavra-chave apareça;
- "exo 48" casa com Extração; "Implante 36" casa com Implante; "Remoção de implante" não casa;
- uma palavra-chave pode ter mais de uma palavra, como "dente siso", e casa como expressão inteira.

### 6.2 Servidor: uma rota para os três caminhos

A rota é `POST /api/portal/cuidados/concluidos`, com o corpo `{ treatment_ids: string[] }`. Ela usa `withClinic` com módulo `prontuario` e nível `write`, a mesma permissão de salvar a evolução e de concluir pela aba Tratamentos. Se ela recusar (403) logo depois de um salvamento que deu certo, a tela **não mostra erro**: só não aparece o aviso de cuidados. Escolha minha. O que a rota faz:
1. Carrega os tratamentos da clínica que estão `completed` (descarta ids de outra clínica ou que não estejam concluídos) e o paciente de cada um.
2. Acha os guias que casam e tira os já enviados para aqueles tratamentos: guia e tratamento já presentes em `patient_care_guides.treatment_ids` não repetem.
3. Se o portal está desligado (configuração da clínica ou plano), devolve uma lista vazia e não faz nada.
4. **Modo aviso:** devolve as sugestões `[{ patient_id, paciente_nome, guide_id, titulo, treatment_ids }]` sem enviar nada.
5. **Modo automático:** envia cada sugestão (§6.3) e devolve o resultado (`enviado`, `salvo_sem_whatsapp` ou `sem_acesso`).

A rota de envio é `POST /api/portal/cuidados/enviar`, com o corpo `{ patient_id, guide_id, treatment_ids?, via }`. É ela que o botão do aviso e o botão manual chamam.

### 6.3 Envio (servidor)

1. Gravar a linha em `patient_care_guides` com o título e o corpo copiados.
2. Se o paciente pode acessar o portal (tem data de nascimento e o portal está ligado), garantir o link com `garantirLinkPortal`. Depois, montar o texto com o modelo `care` de `message_settings`, por `renderTemplate` e `buildContext` com `{portal}`, e enviar o texto pronto por `sendManual`.
   - Hoje `sendManual` recebe um `body` pronto e grava `messages.type` como `'manual'` ou `'budget'`. Ele ganha o tipo `'care'`.
   - Valem as regras que `sendManual` já aplica: limite diário e opt-out do paciente. Não há janela de envio: o envio sai na hora da conclusão, a qualquer hora, como as mensagens manuais.
3. Se o WhatsApp não sair, a linha continua gravada, porque o paciente vê os cuidados no portal. Isso vale quando:
   - o paciente não tem telefone;
   - o WhatsApp está desconectado;
   - o limite diário foi atingido;
   - o paciente pediu para não receber mensagens (opt-out);
   - o modelo `care` está desligado em Mensagens → Automáticas. Nesse caso a chave significa "não mandar WhatsApp; só guardar no portal".

   A resposta diz "Cuidados salvos no portal, mas o WhatsApp não foi enviado", e a tela oferece copiar o link.
4. Sem data de nascimento ou com o portal desligado, nada é gravado. A resposta é `sem_acesso`, e a tela oferece **copiar o texto dos cuidados**, para colar no WhatsApp ou imprimir.

Escolhas minhas:
- Gravar antes de enviar, para o portal não perder o que a clínica quis entregar.
- Uma linha salva sem WhatsApp **conta como enviada** para a regra de não repetir. O sistema não tenta de novo sozinho. Para avisar o paciente depois, a recepção usa o botão manual (§6.5) ou "Enviar link do portal".
- Os cuidados não ficam de fora do limite diário, que protege o número da clínica contra bloqueio.

### 6.4 Os três caminhos de conclusão

Os três chamam a mesma rota `concluidos` depois que o tratamento é salvo.

1. **Aba Tratamentos** (`TabTratamentos.tsx`, função `aposSalvar`): o modal e a troca rápida de situação já passam por ela. A ordem é esta:
   - se houver baixa de material, a baixa abre primeiro;
   - quando a baixa fecha, vem o aviso de cuidados;
   - sem baixa, o aviso vem direto.
2. **Evolução no fim da consulta** (`ModalEvolucao.tsx`):
   - Hoje `/api/evolucoes` devolve só `{ id }`. O RPC `save_evolution_with_actions` devolve um UUID, e o modal busca as baixas numa chamada à parte (`/api/tratamentos/material/pendentes`), que traz **todas** as pendências do paciente. Essa lista não serve para os cuidados, porque traria tratamentos antigos.
   - **Escolha minha:** a resposta de `/api/evolucoes` passa a trazer `concluidos`, com os ids dos tratamentos que viraram `completed` **nesta** evolução. Isso inclui os criados já concluídos (`tratamento_novo`), cujo id só existe depois do RPC.
   - Para isso, o SQL desta parte cria uma função **nova**, `save_evolution_with_actions_v2`, que devolve `JSONB { id, concluidos }`. A antiga fica como está: o SQL roda antes do deploy, e o código da parte 1 continua chamando a antiga até o deploy novo. Trocar o tipo de retorno da função antiga quebraria o sistema nesse intervalo.
   - Os avisos de cuidados entram na fila **depois** de todas as baixas, um de cada vez, e só então o modal chama `onSaved`.
3. **Evolução por voz (Ok Dental)**:
   - **no modo aviso**, a sugestão vira uma pendência na faixa do Ok Dental, ao lado da baixa e do retorno. O tipo `PendenciasVoz` ganha `cuidados: { guide_id, titulo, treatment_ids }[]`, e `pendencias.ts` ganha `semCuidado`. Clicar em "Enviar cuidados" na faixa envia; o "x" dispensa;
   - **no modo automático**, envia direto e não cria pendência.

**Agrupamento:** sai uma sugestão por paciente e por guia. Duas extrações concluídas juntas geram um aviso e uma mensagem.

**O aviso (modal pequeno):** "Enviar cuidados de **Extração** para **Maria**?" com os botões [Enviar] e [Agora não]. O texto do guia não aparece, só o título. Escolha minha: o texto pode ser revisto em Configurações.

**No modo automático,** a tela mostra só o aviso rápido "Cuidados de Extração enviados para Maria".

### 6.5 Botão manual

No cartão "Portal do paciente" da ficha (`PortalDoPaciente.tsx`), entra o botão **Enviar cuidados**:
- ele abre uma lista com os guias ativos;
- a pessoa escolhe um e envia com `via='manual'`, sem treatment_ids;
- o reenvio manual é permitido, porque ali é uma decisão explícita.

Escolha minha: o botão fica nesse cartão, junto dos outros botões do portal, e não em cada linha de tratamento.

### 6.6 Configurações → Portal do paciente → Cuidados

Esta seção entra na página que já existe. Ela tem:
- a chave **Enviar cuidados automaticamente ao concluir o procedimento**, desligada por padrão;
- a lista de guias com título, palavras-chave e a situação ativo ou inativo;
- as ações criar, editar e ativar ou desativar.

A edição de cada guia tem:
- o título;
- as palavras-chave e as exclusões, separadas por vírgula;
- o corpo, num textarea com ajuda curta sobre o markdown aceito: `**negrito**`, linhas com `- ` e linha em branco para separar parágrafos;
- uma prévia de como o paciente vê o texto.

Quem pode mexer: a mesma permissão de salvar a configuração do portal.

Na tela de **Mensagens → Automáticas**, o modelo `care` aparece para edição, como os outros.

### 6.7 No portal (aba Docs)

- A aba e o atalho da Início já se chamam **Docs e cuidados** desde a parte 1 (`AbasPortal.tsx`, `AtalhosInicio.tsx`). O nome fica como está.
- A seção **Cuidados** lista título e data do envio, os mais recentes primeiro.
- Tocar num item abre `/p/<token>/cuidados/<id>` com o texto formatado.
- A página confere que o cuidado é do paciente da sessão e devolve 404 se não for.
- O markdown é desenhado por um renderizador próprio e mínimo, que entende só negrito, lista e parágrafo e escapa todo o resto. Não se usa HTML vindo do banco.
- Sem nenhum cuidado recebido, a aba mostra o estado vazio amigável que já existe.
- Na Início, o atalho Documentos mostra "n novos" quando houver cuidados recebidos nos últimos 7 dias. Escolha minha.

## 7. Testes que precisam existir

- **Correspondência:** acentos; "exo 48"; palavra inteira ("exodontia" casa, "exótico" não casa com "exo"); exclusões; guia inativo; um guia para dois tratamentos.
- **Rota `concluidos`:**
  - tratamento de outra clínica é ignorado;
  - tratamento não concluído é ignorado;
  - guia já enviado para o tratamento não repete;
  - portal desligado devolve lista vazia;
  - modo aviso não envia nada;
  - modo automático envia e grava.
- **Envio:**
  - grava antes de enviar;
  - falha do WhatsApp mantém a linha;
  - paciente sem data de nascimento não grava e devolve `sem_acesso`;
  - o texto copiado não muda depois de editar o guia.
- **Isolamento:** com a sessão do paciente A, a página de um cuidado do paciente B (ou de outra clínica) devolve 404.
- **Renderizador:** `<script>` e HTML aparecem como texto, nunca executam.
- **Voz:** `semCuidado`; pendência só com cuidados aparece e some ao resolver.
- **RLS:** as tabelas novas não têm acesso para usuário autenticado comum, conferido em `test:rls`.
- **SQL:** roda duas vezes sem erro, e os modelos não se duplicam.

## 8. Entrega

Uma branch (`feat/portal-cuidados`), um SQL e um PR para a `develop`. Depois vem o roteiro de homologação, como na parte 1:
1. primeiro o SQL;
2. depois o deploy;
3. por fim a produção.

## 9. Textos dos modelos: revisão antes da produção

O construtor escreve os rascunhos de Extração, Implante e Clareamento em linguagem simples, com estes temas:
- sangramento e compressa;
- gelo;
- alimentação;
- higiene;
- remédios só como o dentista receitou;
- sinais para procurar a clínica.

Os rascunhos ficam também num arquivo à parte, `docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md`, para o dentista revisar.

**O SQL de produção só roda depois da revisão.** Nada impede rodar antes na homologação.

## 10. Deixado para o construtor

- Nomes internos, a organização dos arquivos e a forma exata das respostas das rotas.
- Lista final de exclusões dos modelos iniciais.
- Como encadear a fila de avisos no `ModalEvolucao`, desde que respeite §6.4: nunca duas janelas, e o `onSaved` só no fim.
- Visual do aviso e da seção de Configurações, usando os tokens de cor do sistema.
