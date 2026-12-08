# Roteiro de homologação: avaliação após a consulta

Para quem vai testar: siga na ordem. Marque cada item. Se algo não bater, pare e anote o que apareceu na tela. Use só dados de teste (pacientes inventados, telefone seu). Nunca use dados reais de clínica.

"Colar no SQL Editor e clicar em Run" quer dizer: no Supabase, abrir SQL Editor > New query, colar o arquivo inteiro e clicar em Run.

> **⚠️ ATENÇÃO: PRIMEIRO O SQL, DEPOIS O DEPLOY. NUNCA AO CONTRÁRIO.**
>
> O arquivo `supabase/2026-12-08-avaliacao.sql` roda na homologação **antes do merge do PR**, e na produção **antes do merge `develop` para `main`**. Ele deve rodar **depois** de `supabase/2026-12-08-portal-ficha.sql`. Ele cria a tabela `appointment_reviews`, aceita o tipo de mensagem `review` e cria o modelo "Avaliação após a consulta" (desligado) em cada clínica. Se o código novo for para o ar antes do SQL: a aba Automáticas não encontra o modelo `review`, o ciclo de mensagens não consegue gravar os pedidos, a tela **Avaliações** dá erro e o link `/a/...` mostra "Este link de avaliação não está mais disponível.". Por isso o SQL antes do deploy é obrigatório. Pode rodar mais de uma vez sem problema.

Regras do recurso (para conferir mais adiante):
- O pedido sai para consultas com status **concluída** dos **3 dias locais anteriores a hoje** (de 3 dias atrás à meia-noite até o início de hoje). Por paciente e por dia vale só a primeira consulta; entre os dias, só o mais recente.
- Um paciente não recebe novo pedido se, nos **últimos 3 meses**, já teve um pedido na fila, enviando ou enviado, ou já respondeu. Pedido cancelado ou com falha não bloqueia.
- A mensagem é agendada para o **início do horário de envio de hoje** (Configurações de mensagens), e o link `/a/<código>` vale **7 dias**.
- Nota de 1 a 3 é "baixa": pede o comentário (até 2000 caracteres), a avaliação vira **Para retornar** na equipe e, no fim, aparece o botão **Se quiser, avalie também no Google**. Nota 4 ou 5 mostra o botão **Avaliar no Google**. Toda nota recebe o convite do Google (quando a clínica colou o link).
- **Para retornar** (filtro e cartão) não depende do mês: são todas as notas de 1 a 3 ainda sem resolução. Os outros cartões e o filtro **Todas** são do mês escolhido.
- A tela da equipe fica em **Relatórios > Avaliações**. Ver exige permissão de **relatórios** (leitura); **Marcar como resolvida** exige **pacientes** (escrita); o atalho **WhatsApp** só aparece com **pacientes** (leitura).

## 0. Antes de começar

- [ ] (Desenvolvedor) Na branch, rodar `npx vitest run`, `npm run test:rls`, `npx next typegen && npx tsc --noEmit`, `npm run build` e `npm run lint`. O lint não pode ter erro novo em relação à `develop`.
- [ ] Clínica de teste com usuário **Dono**, WhatsApp da clínica conectado e **horário de envio** que inclua o momento do teste (Configurações > Configurações de mensagens).
- [ ] Dois pacientes de teste (1 e 2) **com telefone seu** (pode ser o mesmo número) e cada um com uma consulta na agenda de teste, **marcada como concluída**.
- [ ] Um usuário de teste com cargo **sem** permissão de pacientes (mas com relatórios), para a seção I.
- [ ] Celular com navegador.
- [ ] Um link de avaliação do Google qualquer, só para colar (por exemplo `https://g.page/r/teste/review`). Não precisa ser o real.

## A. SQL na homologação

- [ ] Colar `supabase/2026-12-08-avaliacao.sql` no SQL Editor da homologação e clicar em Run. Deve terminar sem erro.
- [ ] Rodar uma **segunda vez**: sem erro e sem duplicar nada.
- [ ] Conferir: `select clinic_id, type, enabled from message_settings where type = 'review';` mostra uma linha por clínica, com `enabled = false`.
- [ ] Só então fazer o merge do PR na `develop` e esperar o deploy.

## B. Ligar o cartão e o link do Google

- [ ] Em **Mensagens** > **Automáticas** aparece o cartão **Avaliação após a consulta** ("No dia seguinte à consulta concluída, pede uma nota de 1 a 5. No máximo uma vez a cada 3 meses por paciente."), desligado.
- [ ] Ligar a chave. O campo **Link de avaliação do Google** aparece vazio, com a dica "No Perfil da Empresa no Google, toque em 'Pedir avaliações' e copie o link." e o aviso "Cole o link do Google para convidar os pacientes a avaliar a clínica."
- [ ] Colar `http://g.page/r/teste/review` (com `http://`, sem o `s`) e clicar em **Salvar**: aparece o erro **Use um link que comece com https://** e nada é gravado.
- [ ] Trocar para `https://g.page/r/teste/review` e salvar: grava sem erro. O aviso "Cole o link..." some. Recarregar a página: o link continua no campo e a chave continua ligada.

## C. Modelo sem {avaliacao}

- [ ] O texto padrão é "Olá, {paciente}! Como foi sua consulta na {clinica}? Sua opinião ajuda muito: {avaliacao}". A **Prévia** mostra um link de exemplo no lugar de {avaliacao}.
- [ ] Apagar o `{avaliacao}` do texto e clicar em **Salvar**: aparece **O modelo precisa ter {avaliacao}.** e nada é gravado.
- [ ] Voltar o `{avaliacao}` e salvar: grava sem erro.

## D. Concluir uma consulta e esperar o ciclo

O pedido só sai no dia seguinte à consulta. Para não esperar um dia, na **homologação** puxar a consulta de teste para ontem.

**Só na homologação. Nunca fazer isto em produção nem com dados reais**: o comando abaixo muda a data de uma consulta de verdade.

1. Na agenda de teste, marcar a consulta do paciente 1 como **concluída** (se já estiver, pular).
2. No SQL Editor, achar o id da consulta (troque o nome e o id da clínica de teste):
   ```sql
   select a.id, a.start_time, a.status, p.name
   from appointments a
   join patients p on p.id = a.patient_id
   where a.clinic_id = '<id da clínica de teste>'
     and p.name ilike '%nome do paciente 1%'
   order by a.start_time desc;
   ```
3. Copiar o `id` da linha com `status = 'completed'` e rodar (move para ontem às 10h, no horário de Brasília, com 1 hora de duração):
   ```sql
   update appointments
   set start_time = ((date_trunc('day', now() at time zone 'America/Sao_Paulo') - interval '1 day' + interval '10 hours') at time zone 'America/Sao_Paulo'),
       end_time   = ((date_trunc('day', now() at time zone 'America/Sao_Paulo') - interval '1 day' + interval '11 hours') at time zone 'America/Sao_Paulo')
   where id = '<id da consulta>';
   ```
4. Repetir os passos 1 a 3 para a consulta do paciente 2.
5. Chamar o ciclo de mensagens à mão (no PowerShell use `curl.exe`). Ele só roda sozinho a cada 5 minutos se o agendador (pg_cron + pg_net, o bloco `cron.schedule` de `supabase/2026-11-02-whatsapp-automatico.sql`) estiver instalado na homologação; confira com `select jobname, schedule from cron.job;`. Sem o agendador, o comando abaixo é o caminho:
   `curl.exe -X POST https://homolog.sistemadental.com.br/api/cron/messages -H "Authorization: Bearer <CRON_SECRET>"`

- [ ] A rotina responde com contagens (sem `erro`). Em **Mensagens** (conversas ou lista de enviadas) o paciente 1 tem uma mensagem de avaliação, e o WhatsApp de teste recebe: "Olá, <nome>! Como foi sua consulta na <clínica>? Sua opinião ajuda muito: <link>/a/<código>".
- [ ] A mensagem sai dentro do horário de envio. Se estiver fora dele, ela fica na fila e sai quando a janela abrir (isso não é falha).
- [ ] Conferir no banco: `select patient_id, appointment_date, expires_at, rating, answered_at from appointment_reviews order by created_at desc;` mostra uma linha por paciente, com `expires_at` 7 dias à frente e `rating` vazio.
- [ ] Rodar a rotina de novo: nenhuma mensagem nova, nenhuma linha duplicada.

## E. Nota baixa (paciente 1)

- [ ] Abrir o link do WhatsApp (de preferência no celular). Aparece o nome da clínica, **Como foi sua consulta?** e cinco estrelas ("Toque numa estrela: 1 é ruim e 5 é ótimo."). A página **não** mostra nome do paciente, dentista nem data.
- [ ] Tocar na **2ª estrela**: aparece "Sentimos muito. Conte o que aconteceu — a clínica vai entrar em contato." e uma caixa de texto com contador `0/2000`.
- [ ] Escrever um comentário de teste e tocar em **Enviar**: aparece **Obrigado! A clínica vai entrar em contato.** e o botão **Se quiser, avalie também no Google**.
- [ ] Tocar no botão do Google: abre o link configurado em outra aba.

## F. Abrir de novo

- [ ] Abrir o mesmo link outra vez (ainda dentro dos 7 dias): aparece o nome da clínica, o título **Obrigado pela sua avaliação!** e o botão **Avaliar no Google**, sem estrelas e sem a caixa de comentário. O título **não** diz "não está mais disponível".
- [ ] Tocar em **Avaliar no Google**: abre o link configurado em outra aba.
- [ ] (Opcional) Sem link do Google no cartão (seção B), o mesmo link mostra só **Obrigado pela sua avaliação!**, sem botão.
- [ ] (Opcional) Link vencido depois de respondido. No SQL Editor (troque o id da clínica de teste):
  ```sql
  update appointment_reviews set expires_at = now() - interval '1 minute'
  where clinic_id = '<id da clínica de teste>' and patient_id = '<id do paciente 1>';
  ```
  Recarregar o link: aparece **Este link de avaliação não está mais disponível** e, embaixo, "Obrigado pela sua avaliação!", sem botão do Google. Voltar o prazo: o mesmo `update` com `expires_at = now() + interval '7 days'`.
- [ ] (Opcional) Abrir um link inventado `.../a/abc`: aparece "Este link de avaliação não está mais disponível"

## G. Nota alta (paciente 2)

- [ ] (Opcional, antes de dar a nota) Abrir o link do paciente 2 e deixar a página com as estrelas aberta. No SQL Editor, vencer o link:
  ```sql
  update appointment_reviews set expires_at = now() - interval '1 minute'
  where clinic_id = '<id da clínica de teste>' and patient_id = '<id do paciente 2>' and rating is null;
  ```
  Tocar numa estrela: aparece **Este link de avaliação não está mais disponível** (e **não** "Obrigado"). Voltar o prazo com o mesmo `update` usando `expires_at = now() + interval '7 days'` e recarregar a página: as estrelas voltam.
- [ ] Abrir o link do paciente 2 (a mensagem chega no mesmo ciclo da seção D). Tocar na **5ª estrela**: aparece "Que bom! Pode contar isso no Google? Leva menos de um minuto." e o botão **Avaliar no Google**. Não pede comentário.
- [ ] Tocar em **Avaliar no Google**: abre o link configurado em outra aba.
- [ ] Conferir: `select rating, answered_at, google_clicked_at from appointment_reviews order by created_at desc;` mostra o paciente 2 com `rating = 5`, e `google_clicked_at` preenchido.
- [ ] Fechar a aba e abrir o mesmo link de novo: aparece **Obrigado pela sua avaliação!** e o botão **Avaliar no Google** continua lá.
- [ ] (Opcional) Com o campo do Google vazio no cartão (seção B), uma nota alta mostra só **Obrigado pela sua avaliação!**, sem botão.

## H. Tela Avaliações (equipe)

- [ ] Em **Relatórios** há o botão **Avaliações**. Abrir. A tela abre no mês atual.
- [ ] Os cartões mostram: **Nota média** (com 2 e 5 respondidas: 3,5), **Respostas** (2), **Taxa de resposta** (100%, se as duas mensagens foram enviadas), **Foram ao Google** (2 se tocou nos dois botões) e **Para retornar** (1).
- [ ] O filtro abre em **Para retornar** e lista só o paciente 1: nome (link para a ficha), 2 estrelas, "Consulta em dd/mm/aaaa" (ontem), selos **Para retornar** e **Foi ao Google**, e o comentário escrito.
- [ ] Trocar para **Todas**: aparecem os dois pacientes. As setas trocam de mês; o mês seguinte ao atual fica desativado.
- [ ] Ir para o mês anterior: **Nota média**, **Respostas**, **Taxa** e **Google** mudam para o mês anterior, mas o cartão **Para retornar** continua em 1 e a tela abre no filtro **Para retornar** com o paciente 1 (a lista não depende do mês). Voltar ao mês atual.
- [ ] Voltar a **Para retornar**. Clicar em **WhatsApp**: abre o WhatsApp com o telefone do paciente 1.
- [ ] Clicar em **Marcar como resolvida**: o paciente 1 sai da lista **Para retornar**, o cartão **Para retornar** vai a 0. Em **Todas**, ele aparece com o selo **Resolvida**.
- [ ] Sem nenhuma avaliação para retornar, a tela abre em **Todas**; no filtro **Para retornar** aparece "Nenhuma avaliação para retornar."

## I. Permissões

- [ ] Entrar com o usuário com relatórios, **sem** permissão de pacientes. Para ver o botão de resolver, deixar uma avaliação baixa sem resolver (repetir a seção D/E com outro paciente, ou limpar a marca: `update appointment_reviews set resolved_at = null, resolved_by = null where rating <= 3 and clinic_id = '<id da clínica de teste>';`).
- [ ] A tela **Avaliações** abre e mostra a lista, mas **não** há o botão **Marcar como resolvida**. Sem leitura de pacientes, também não há o atalho **WhatsApp**.
- [ ] Um usuário sem permissão de relatórios não consegue abrir a tela (a API devolve erro de permissão).

## J. Sem novo pedido no dia seguinte

- [ ] Para o paciente 1 (já respondeu), criar outra consulta concluída e movê-la para ontem (seção D, passos 1 a 3, com o id da nova consulta). Rodar o ciclo (passo 5 da seção D). **Nenhuma** mensagem de avaliação nova é criada para o paciente 1, porque ele já recebeu um pedido nos últimos 3 meses.
- [ ] Conferir: `select count(*) from appointment_reviews where patient_id = '<id do paciente 1>';` continua em 1.

## K. Desligar o cartão

- [ ] Em **Mensagens** > **Automáticas**, desligar o cartão **Avaliação após a consulta**.
- [ ] Com um terceiro paciente (consulta concluída e movida para ontem, seção D), rodar o ciclo: **nenhuma** mensagem de avaliação é criada e `appointment_reviews` não ganha linha nova.
- [ ] Links já enviados continuam funcionando até vencer (7 dias).
- [ ] Religar o cartão ao final, se for continuar testando.

## L. Produção (depois de a homologação passar)

- [ ] Antes do merge `develop` para `main`: colar `supabase/2026-12-08-avaliacao.sql` no SQL Editor do **Supabase de produção** (depois de `2026-12-08-portal-ficha.sql`) e clicar em Run. Rodar uma segunda vez para conferir.
- [ ] Conferir que cada clínica ficou com o modelo `review` **desligado** (consulta da seção A). Nenhuma clínica começa a pedir avaliação sem alguém ligar o cartão.
- [ ] Só então fazer o merge e esperar o deploy.
- [ ] **Não** usar o `update appointments ...` da seção D em produção. Em produção, ligar o cartão numa clínica piloto, colar o link real do Google dela e esperar o primeiro dia seguinte de consultas concluídas.
