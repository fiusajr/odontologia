# Avaliação pós-consulta

Data: 2026-12-08. Status: aguardando aprovação do dono. Segunda das entregas novas do portal (depois da ficha de saúde).

## 1. Intenção

No dia seguinte a uma consulta concluída, o paciente recebe pelo WhatsApp um link para dar uma nota de 1 a 5. Quem dá nota baixa conta o que aconteceu, e a clínica recebe isso numa lista para retornar ao paciente. Todos os pacientes são convidados a avaliar a clínica no Google.

Objetivos do dono:
- **Reputação no Google**, que é o que mais traz paciente novo.
- **Recuperar o paciente insatisfeito** antes que ele reclame em público.
- **"Brilho no olhar" numa demonstração:** a nota média sobe e aparece uma lista de "pacientes para retornar".

## 2. Decisões do dono

1. **Convite ao Google para todos (opção A).** Filtrar o convite só para notas altas vai contra as regras do Google, que proíbem pedir avaliação só a quem ficou satisfeito, e pode levar à remoção de avaliações. O fluxo fica assim:
   - **Notas de 1 a 3:** antes aparece "Conte o que aconteceu" e o texto vai para a lista interna. Depois vem "Se quiser, avalie também no Google".
   - **Notas 4 e 5:** "Que bom! Pode contar isso no Google?".
2. **Frequência:** no máximo **uma vez a cada 3 meses** por paciente, e não se pede quando ele já deu nota nesse período.
3. **Quando:** no dia seguinte à consulta concluída, dentro da janela de envio das mensagens da clínica.
4. **Link próprio da avaliação, sem a data de nascimento (opção A de construção).** Cada pedido gera um link único de uma única avaliação, que expira em **7 dias**. A tela mostra só o nome da clínica e "Como foi sua consulta?", sem nenhum dado do paciente. É o mesmo modelo do link de orçamento.
5. **Sem link do Google:** a avaliação funciona normalmente, só não aparece o botão do Google. A configuração avisa: "Cole o link do Google para convidar os pacientes a avaliar a clínica".

## 3. Abordagens consideradas

- **Escolhida — link próprio, sem a data de nascimento:** é a que gera mais respostas e não expõe dado.
- **Pelo portal, com a data de nascimento:** o passo a mais derruba a taxa de resposta.
- **Responder com um número no WhatsApp:** o comentário de quem ficou insatisfeito se mistura com a conversa do atendente de IA, e o convite do Google teria de ir numa segunda mensagem.

## 4. Não objetivos e anti-objetivos

- Não filtrar o convite ao Google pela nota.
- Não buscar as avaliações do Google pela API. O sistema só conta quem **tocou** no botão; não sabe se a pessoa avaliou de fato.
- Não pedir avaliação por consulta cancelada, por falta ou por consulta sem paciente com WhatsApp.
- Não deixar o atalho "Avaliar última consulta" no portal (fica para depois).
- **Anti-objetivo:** um link de avaliação mostrar dados do paciente ou da consulta (nome, dentista, procedimento) a quem o abrir, ou permitir avaliar outra consulta trocando ids.
- **Anti-objetivo:** disparo em massa no primeiro dia (por exemplo, pedir avaliação de consultas antigas quando a clínica liga a opção).

## 5. Como é hoje (o que a entrega toca)

- **Mensagens automáticas:** `message_settings` (por tipo: `enabled`, `template`, `config`), montadas pelo ciclo (`src/lib/messaging/cycle.ts`, `cycleData.ts`, `schedule.ts`) com `dedupe_key`, `scheduled_for` dentro da janela (`windowStartToday`) e `expires_at`. A tela é Mensagens → Automáticas (`TabAutomaticas.tsx`).
  - Os tipos são uma lista fechada em CHECK em `message_settings.type` e `messages.type`.
  - Clínicas novas recebem os modelos por `seed_message_settings`.
- **Consultas:** `appointments.status` `completed` indica consulta concluída. O ciclo hoje só carrega a última concluída por paciente (para o retorno).
- **Link público:** o de orçamento (`budget_links`, `src/lib/orcamentos/links.ts`: token de 43 caracteres `TOKEN_RE`, `linkUrl`, revogação, página `/orcamento/[token]`). O portal usa o mesmo formato de token.
- **Permissões:** módulos em `src/lib/acesso/modulos.ts`.

## 6. Desenho

### 6.1 Banco (SQL novo `supabase/2026-12-xx-avaliacao.sql`, também em `schema.sql`)

- **Tabela `appointment_reviews`:**
  - Colunas: `id`, `clinic_id`, `patient_id`, `appointment_id` (único), `token` (único, 43 caracteres), `created_at`, `expires_at`, `rating SMALLINT NULL CHECK (1..5)`, `comment TEXT NULL (até 2000)`, `answered_at`, `google_clicked_at`, `resolved_at`, `resolved_by`.
  - Uma linha por pedido de avaliação, criada quando a mensagem entra na fila.
  - Acesso: RLS ligada, sem permissão para anon. A leitura e a atualização da equipe passam pelas rotas do servidor (service role).
- **Tipo `review`:** entra nas CHECKs de `message_settings.type` e `messages.type`.
- **Modelo padrão:** `seed_message_settings` ganha o modelo `review`, desligado por padrão, com o texto:
  > "Olá, {paciente}! Como foi sua consulta na {clinica}? Sua opinião ajuda muito: {avaliacao}"
  - As clínicas que já existem recebem o mesmo modelo, também desligado.
- **Link do Google:** fica em `message_settings.config.google_url` do tipo `review`.

### 6.2 Quem recebe o pedido (ciclo de mensagens)

Para cada clínica com o tipo `review` ligado e WhatsApp configurado, valem as regras abaixo.

- **Quais consultas:** com `status = 'completed'` e `start_time` nos últimos 3 dias até o fim de ontem, no fuso da clínica (ver §6.5.2).
- **Quem fica de fora:**
  - pacientes sem telefone de envio ou com opt-out (o mesmo `target` das outras mensagens);
  - quem tem avaliação **respondida** ou **pedida** nos últimos 3 meses. "Pedida" conta mesmo sem resposta, para não insistir.
- **Mais de uma consulta no dia:** o paciente recebe um só pedido, ligado à primeira consulta.
- **Ao entrar na fila:**
  - a linha de `appointment_reviews` é criada, com token e `expires_at = agora + 7 dias`;
  - a variável `{avaliacao}` vira `<origem>/a/<token>`;
  - `dedupe_key = review:<patient_id>:<AAAA-MM-DD>` (ver §6.5.3);
  - a mensagem é agendada para o início da janela de hoje.
- **Primeiro dia ligado:** como só olha no máximo 3 dias para trás, não há disparo em massa.

### 6.3 Página pública `/a/[token]`

- **Sem login e sem `index`** (`robots: noindex`).
- **Token não encontrado ou expirado:** a página mostra "Este link de avaliação não está mais disponível" (e, se já respondido, também "Obrigado pela sua avaliação!").
- **Já respondido e ainda válido:** "Obrigado pela sua avaliação!" e, se a clínica tiver link do Google, o botão "Avaliar no Google" (para quem fechou a página antes de tocar).
- **Passo 1:** nome da clínica, "Como foi sua consulta?" e 5 estrelas grandes.
- **Passo 2, nota de 1 a 3:**
  - "Sentimos muito. Conte o que aconteceu — a clínica vai entrar em contato." O campo de texto é opcional, com até 2000 caracteres, e o botão é "Enviar".
  - Depois: "Obrigado! A clínica vai entrar em contato." e, se houver link do Google, "Se quiser, avalie também no Google" num botão secundário.
- **Passo 2, nota 4 ou 5:**
  - "Que bom! Pode contar isso no Google? Leva menos de um minuto." com o botão principal "Avaliar no Google".
  - Sem link do Google: "Obrigado pela sua avaliação!".
- **Gravação:**
  - A nota é gravada ao tocar na estrela: `rating`, `answered_at`. Uma segunda nota no mesmo link é recusada.
  - O comentário é gravado no "Enviar", só uma vez.
- **Botão do Google:** abre o link do Google numa aba nova e registra `google_clicked_at` por uma rota (`POST`). Uma falha no registro não impede a abertura.
- **Rotas públicas** (`/a/[token]/api/...`):
  - limitadas ao próprio token;
  - não devolvem dados do paciente;
  - erros genéricos;
  - o token com formato inválido é recusado antes de consultar o banco.

### 6.4 Lado da clínica

- **Mensagens → Automáticas:** cartão "Avaliação após a consulta", com a chave liga/desliga, o modelo editável (a variável `{avaliacao}` é obrigatória e o sistema recusa salvar sem ela) e o campo "Link de avaliação do Google". O link precisa começar com `https://` e ter no máximo 500 caracteres.
  - Ajuda curta: "No Perfil da Empresa no Google, toque em 'Pedir avaliações' e copie o link."
  - Sem link: o aviso do §2.5.
- **Tela "Avaliações"** (`/avaliacoes`, no menu dentro de **Relatórios**):
  - **Resumo do mês escolhido:** nota média, número de respostas, taxa de resposta (respondidas ÷ pedidas) e quantos tocaram em "Avaliar no Google". "Para retornar" conta todas as notas de 1 a 3 ainda não resolvidas, de qualquer mês, para que nenhuma reclamação some na virada do mês.
  - **Filtro:** "Para retornar" (notas de 1 a 3 sem `resolved_at`, o padrão quando houver alguma), "Todas" e por período.
  - **Lista:** data da consulta, paciente (o nome leva à ficha), dentista, nota em estrelas, comentário e situação. Notas de 1 a 3 ainda não resolvidas mostram o botão **"Marcar como resolvida"**, que grava `resolved_at` e `resolved_by`, e um atalho para o WhatsApp do paciente (o mesmo `wa.me` usado em outros lugares).
- **Permissões:**
  - ver a tela: `relatorios` com nível `read`;
  - marcar como resolvida: `pacientes` com nível `write`;
  - configurar o cartão: a permissão atual de Mensagens.

### 6.5 Casos de borda (decididos por quem escreveu, não pelo dono)

1. **"Pedida" só conta se a mensagem saiu.**
   - A linha de `appointment_reviews` é criada quando a mensagem entra na fila e guarda a `dedupe_key` da mensagem.
   - O limite de 3 meses e a taxa de resposta só contam pedidos cuja mensagem foi **enviada** (status `sent`), além de todos os já respondidos.
   - Mensagem cancelada, expirada ou com falha não bloqueia o paciente e não entra na conta.
2. **Janela de consultas:**
   - Vale toda consulta `completed` com `start_time` nos **últimos 3 dias** (no fuso da clínica), até o fim de ontem, que ainda não tenha pedido.
   - Isso cobre a consulta concluída tarde no sistema e o ciclo que ficou parado um dia, sem disparo em massa (no máximo 3 dias para trás).
   - A consulta de hoje espera o dia seguinte.
   - Por isso o texto padrão diz "Como foi sua consulta na {clinica}?", sem "ontem".
3. **Uma por paciente por dia de consulta:**
   - Com várias consultas concluídas no mesmo dia local, vale a primeira por `start_time`.
   - A `dedupe_key` é `review:<patient_id>:<AAAA-MM-DD>`, que impede um segundo pedido no mesmo dia, mesmo que o ciclo rode de novo.
   - O limite de 3 meses é por paciente da clínica.
4. **Pré-visualização e envio manual:**
   - Na tela de Mensagens, a pré-visualização mostra um link de exemplo no lugar de `{avaliacao}`.
   - O tipo `review` não aparece no envio manual; só o ciclo cria avaliações.
5. **Consulta apagada:**
   - A avaliação guarda uma cópia da data da consulta e do `professional_id`.
   - `appointment_id` vira `NULL` se a consulta for apagada (`ON DELETE SET NULL`), e a avaliação continua na lista.
   - A unicidade fica pela `dedupe_key` (única por clínica).
6. **Tela:**
   - `/relatorios/avaliacoes`, uma rota dentro de Relatórios, acessada por uma aba ou botão na página de Relatórios, com permissão `relatorios` `read`.
   - Sem `pacientes` `write`, a tela fica só de leitura: o botão "Marcar como resolvida" não aparece.
7. **Tentativas nas rotas públicas:**
   - O token de 43 caracteres aleatórios não é adivinhável; não há limite por IP além disso.
   - Cada link aceita uma única nota e um único comentário.

## 7. Segurança e privacidade

- O token é a única chave; ele vale para uma avaliação, de uma consulta, por 7 dias.
- A página pública e suas rotas não mostram nem devolvem nome, dentista, procedimento ou data.
- Trocar o token ou os ids na requisição nunca alcança outra avaliação.
- O comentário é dado sensível da relação com o paciente: só aparece para a equipe com permissão e nunca vai para log.
- Não há dados do paciente em URL (além do token opaco) nem no console.

## 8. Testes

- **Regras do ciclo:**
  - a véspera é calculada no fuso;
  - só conta `completed`;
  - o limite de 3 meses vale tanto para pedida quanto para respondida;
  - duas consultas no mesmo dia geram um só pedido;
  - opt-out e paciente sem telefone ficam de fora;
  - não há disparo em massa no primeiro dia;
  - o modelo sem `{avaliacao}` é recusado ao salvar.
- **Rotas públicas:**
  - token inválido ou expirado;
  - segunda nota recusada;
  - comentário só com nota de 1 a 3 e só uma vez;
  - clique no Google registrado;
  - nenhuma resposta traz dados do paciente.
- **Banco (`test:rls`):**
  - anon e authenticated não leem `appointment_reviews`;
  - `appointment_id` e `token` são únicos;
  - o SQL é idempotente.
- **Tela Avaliações:** o resumo (média, taxa, para retornar) e a marcação de resolvida com permissão.
- **Roteiro de homologação.**

## 9. Deixado para quem construir

- O layout das telas, seguindo os tokens e o visual do portal e do orçamento público.
- As mensagens de erro exatas das rotas, dentro do tom do sistema.
- A forma de calcular os dias no fuso, reaproveitando `src/lib/messaging/time.ts`.
