# Roteiro de homologação: portal do paciente (parte 2, cuidados pós-procedimento)

Para quem vai testar: siga na ordem. Marque cada item. Se algo não bater, pare e anote o que apareceu na tela. Use só dados de teste (pacientes inventados, telefone seu). Nunca use dados reais de clínica.

"Colar no SQL Editor e clicar em Run" quer dizer: no Supabase, abrir SQL Editor > New query, colar o arquivo inteiro e clicar em Run.

> **⚠️ ATENÇÃO: PRIMEIRO O SQL, DEPOIS O DEPLOY. NUNCA AO CONTRÁRIO.**
>
> O arquivo `supabase/2026-12-08-portal-cuidados.sql` roda na homologação **antes do merge do PR**, e na produção **antes do merge `develop` para `main`**. Se o código novo for para o ar antes do SQL:
> - **todo salvamento de evolução falha** (a rota `/api/evolucoes` passa a chamar `save_evolution_with_actions_v2`, que só existe depois do SQL): a equipe não consegue fechar nenhuma consulta;
> - **a página Início do portal mostra erro** para o paciente (ela lê `patient_care_guides`, que só existe depois do SQL).
>
> O SQL deve rodar **depois** de `supabase/2026-12-07-bloqueios-agenda.sql`. Pode rodar mais de uma vez sem problema, e não atrapalha o código antigo que está no ar (pode rodar com folga antes do merge).
>
> **Produção: o SQL só roda depois que um dentista revisar os textos** de `docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md` (os mesmos textos entram no SQL como guias iniciais). Na homologação pode rodar antes da revisão.

O que o SQL faz, em palavras simples:
- cria as tabelas `care_guides` (guias de cada clínica) e `patient_care_guides` (o que cada paciente recebeu, com cópia do título e do texto), sem acesso para usuário comum;
- cria os 3 guias iniciais (Extração, Implante, Clareamento) em cada clínica existente, e a função de clínica nova passa a criá-los também;
- cria o modelo de mensagem `care` (ligado) em cada clínica existente;
- cria a função `save_evolution_with_actions_v2`, que devolve também os tratamentos concluídos na evolução. A função antiga continua existindo;
- troca a função de excluir paciente: os cuidados enviados não impedem a exclusão.

Regras do recurso (para conferir mais adiante):
- **Modo aviso é o padrão.** Depois de concluir um procedimento que casa com um guia, aparece "Enviar cuidados de ... para ...?" com **Enviar** e **Agora não**. O aviso vem sempre **depois** da baixa de material, nunca junto.
- **Modo automático** (opcional, desligado por padrão): envia sozinho e só mostra um aviso rápido no canto.
- O mesmo guia **não se repete** para o mesmo tratamento. O botão manual da ficha pode reenviar.
- O paciente vê o texto que recebeu, mesmo que a clínica edite o guia depois.
- Só quem tem permissão de escrita no prontuário vê o aviso. Os outros não veem nada e nenhum erro aparece.

## 0. Antes de começar

- [ ] (Desenvolvedor) Na branch, rodar `npx vitest run`, `npm run test:rls`, `npx next typegen && npx tsc --noEmit`, `npm run build` e `npm run lint`. Os números desta entrega estão em `.superpowers/sdd/2026-12-08-portal-cuidados/task-7-report.md`. O lint não pode ter erro novo em relação à `develop`.
- [ ] Ter na homologação uma clínica de teste com: usuário **Dono**, um **Dentista** com agenda, e o portal já ligado (parte 1 pronta, com `PORTAL_SECRET`).
- [ ] Ter um paciente de teste com **telefone seu** (para receber o WhatsApp) e **data de nascimento preenchida**, e um segundo paciente de teste **sem data de nascimento**.
- [ ] WhatsApp da clínica de teste conectado.
- [ ] Ter um celular com navegador (de preferência um iPhone e um Android).
- [ ] Ter, para pelo menos um material de estoque, a baixa de material configurada no procedimento "Exo 48" (para testar a ordem baixa, depois aviso).
- [ ] Para a seção D: a **IA conectada** na clínica de teste (o botão "Organizar com IA" só aparece com a IA conectada) e, para o paciente de teste 1, os tratamentos **Exo 48**, **Exo 38** e **Implante 36** já cadastrados na aba Tratamentos como **planejado ou em andamento** (a IA só sugere "Concluir tratamento ..." para tratamento que ainda não está concluído).

## A. SQL na homologação

- [ ] Colar `supabase/2026-12-08-portal-cuidados.sql` no SQL Editor da homologação e clicar em Run. Deve terminar sem erro.
- [ ] **Nunca** rodar de novo `supabase/2026-12-04-portal-paciente.sql` depois deste arquivo: ele sobrescreve `seed_message_settings` e `excluir_paciente` e desfaz as mudanças dos cuidados.
- [ ] Rodar o mesmo arquivo uma **segunda vez**: deve terminar sem erro e **sem duplicar** nada.
- [ ] Conferir que os **3 guias** existem: em **Configurações > Portal do paciente > Cuidados após o procedimento** aparecem Extração, Implante e Clareamento, todos ativos (ou, no SQL Editor: `select titulo, ativo from care_guides where clinic_id = '<id da clínica de teste>'` devolve 3 linhas, e depois da segunda execução continua 3).
- [ ] Conferir que o modelo **`care`** existe: em **Mensagens > Automáticas** aparece "Cuidados após o procedimento", ligado, com o texto `Olá, {paciente}! Seguem os cuidados após seu procedimento na {clinica}: {portal}`.
- [ ] Só então fazer o merge do PR na `develop` e esperar o deploy (código antes do SQL derruba o salvamento de evolução e a Início do portal; ver o aviso no topo).

## B. Configurações: guias

Em **Configurações > Portal do paciente**, seção **Cuidados após o procedimento**, como Dono.

- [ ] A seção mostra o botão de ligar **Enviar cuidados automaticamente ao concluir o procedimento**, **desligado**. Deixar desligado por enquanto.
- [ ] A lista mostra os 3 guias com título e palavras-chave. Guia desativado ganha a marca **Inativo**.
- [ ] **Editar** o guia Extração: o formulário abre com título, palavras-chave, exclusões e texto, e uma **prévia** de como o paciente vê. Mudar uma frase do texto (ex.: acrescentar no fim "TESTE 1") e conferir que a prévia muda na hora. Salvar. A lista volta e o texto fica salvo (reabrir para conferir).
- [ ] No texto, testar a formatação: `**negrito**` aparece em negrito na prévia, linhas com `- ` viram lista, linha em branco separa parágrafos. Colar `<script>alert(1)</script>` e `[clique](javascript:alert(1))`: na prévia aparecem como **texto puro**, nada executa.
- [ ] **Novo guia**: título "Curativo de teste", palavra-chave `curativo`, texto curto. Salvar: aparece na lista, ativo.
- [ ] Tentar criar outro guia com o mesmo título (mudando só maiúsculas, "CURATIVO DE TESTE"): recusa com mensagem clara.
- [ ] **Desativar** o guia "Curativo de teste": ganha **Inativo** e o botão vira **Ativar**. Ativar de novo: volta ao normal. (Não existe botão de excluir, é assim mesmo.)
- [ ] Desativar o guia, deixar assim e seguir: ele não deve ser sugerido na seção C. Depois reativar.
- [ ] Como usuário **sem permissão** em Configurações (ex.: recepção sem esse módulo): a seção não deixa editar (ou nem aparece), sem erro.

## C. Aba Tratamentos

Use o paciente de teste 1 (com data de nascimento e telefone seu). Dentro do prontuário, aba **Tratamentos**.

- [ ] Cadastrar um tratamento chamado **Exo 48** com situação diferente de Concluído e, se necessário, com material para a baixa.
- [ ] Marcar o tratamento como **Concluído** (pelo modal ou pela troca rápida de situação).
- [ ] **A baixa de material abre primeiro.** Enquanto ela está aberta, **não** há aviso de cuidados por cima (nunca duas janelas).
- [ ] Fechar a baixa (confirmar ou dispensar): **só então** aparece o aviso **"Enviar cuidados de Extração para <primeiro nome>?"**, com os botões **Enviar** e **Agora não**. O texto do guia não aparece, só o título.
- [ ] Clicar em **Enviar**: a mensagem **chega no WhatsApp** do celular com o link do portal `/p/...`.
- [ ] Repetir sem baixa de material (um tratamento "Exo 38" sem material): o aviso aparece **direto**, sem baixa antes.
- [ ] Voltar o "Exo 48" para **Em andamento** e **concluir de novo**: o aviso **não repete** (nem a baixa duplica a pergunta; só aparece a baixa, se for o caso). Nenhuma mensagem nova no WhatsApp.
- [ ] Concluir um tratamento chamado **Remoção de implante 36**: **não** aparece aviso de Implante (a exclusão vale). Concluir um chamado **Implante 36**: aparece o aviso de **Implante**.
- [ ] Concluir um tratamento sem nenhum guia (ex.: "Limpeza"): nenhum aviso, nenhum erro.
- [ ] Clicar em **Agora não** num aviso: fecha sem enviar e sem mensagem no WhatsApp; nada de erro.

## D. Evolução

Use o paciente de teste 1. Na evolução, o tratamento só é concluído por **sugestões da IA**: salvar a evolução com o botão "Salvar" simples **não conclui nada** e, por isso, **não gera aviso de cuidados**.

- [ ] Abrir a **evolução** de uma consulta do paciente. No campo de texto, descrever, por exemplo: "Realizada exodontia dos dentes 48 e 38 e instalação do implante 36." Clicar em **Organizar com IA**. Aparece a caixa **"Sugestões da IA"** com itens como "Concluir tratamento Exo 48", "Concluir tratamento Exo 38" e "Concluir tratamento Implante 36" (a redação exata muda). **Marcar** as caixas dessas três sugestões.
- [ ] O botão passa a dizer **"Salvar e aplicar 3 sugestões"**. Clicar. A baixa de material abre primeiro (uma de cada vez, se houver mais de uma). Nenhum aviso de cuidados aparece enquanto a baixa está aberta.
- [ ] Depois das baixas aparecem **dois avisos, um de cada vez** (nunca os dois juntos): **Extração** (uma só pergunta para as duas extrações) e **Implante**. Não aparecem três.
- [ ] Enviar os dois: **duas mensagens** chegam no WhatsApp (uma por guia). A evolução fecha e a agenda atualiza só depois do último aviso.
- [ ] Repetir com uma sugestão **"Lançar tratamento: ... (concluído)"** (tratamento novo, já concluído dentro da própria evolução, por exemplo "Exo 18"): também gera o aviso.
- [ ] Confirmar o contrário: numa evolução salva só com **"Salvar"** (sem sugestões marcadas), nenhum aviso de cuidados aparece.
- [ ] Se não houver nenhuma baixa de material, os avisos aparecem logo depois de salvar. Se o aviso demorar, ele espera **no máximo 2,5 segundos** depois da última baixa; se chegar depois disso, é descartado (nesse caso, usar o botão manual da seção H).
- [ ] **Ok Dental (voz).** Ligar o Ok Dental, e ditar uma evolução que gere a sugestão de concluir uma extração (a voz usa a mesma organização por IA; aplicar as sugestões marcadas). Na faixa de pendências aparece **"cuidados (n)"** e o botão **Enviar cuidados**. Clicar: envia, a pendência some e a mensagem chega no WhatsApp.
- [ ] Repetir a voz e clicar no **"x"** da faixa: dispensa sem enviar. Atenção: o "x" **limpa todas as pendências daquele paciente** (baixa de material e retorno também, não só os cuidados).
- [ ] Quando só sobra a pendência de cuidados, a faixa continua aparecendo até resolver (e some depois).
- [ ] Usuário **sem permissão de escrita no prontuário** (ex.: perfil só de leitura): conclui o que for permitido (ou nem consegue concluir), **nenhum aviso aparece e nenhum erro** aparece.

## E. Modo automático ligado

- [ ] Em **Configurações > Portal do paciente**, ligar **Enviar cuidados automaticamente ao concluir o procedimento** e clicar em **Salvar** do portal (aparece "Salvo"). Recarregar: continua ligado.
- [ ] Na aba Tratamentos, concluir um novo "Exo 18": **nenhuma pergunta** é feita. Aparece no canto o aviso **"Cuidados de Extração enviados para <primeiro nome>."** (some em uns 5 segundos) e a mensagem chega no WhatsApp. Se houver baixa de material aberta, o aviso do canto **espera a baixa fechar** para aparecer.
- [ ] Repetir na evolução (Organizar com IA, marcar as sugestões de duas extrações e um implante e "Salvar e aplicar"; aqui o aviso do canto pode aparecer imediatamente, mesmo com baixa aberta): **duas mensagens**, dois avisos de canto (um por guia), nenhuma pergunta.
- [ ] Ok Dental em modo automático: ditar a conclusão de uma extração: envia direto, mostra o aviso do canto e **não cria pendência** na faixa.
- [ ] Concluir de novo o mesmo tratamento: não repete mensagem nem aviso.
- [ ] **Desligar** o modo automático e salvar: volta a perguntar (seção C).

## F. Casos sem WhatsApp

Em cada caso, concluir um tratamento que case com um guia (modo aviso) e clicar em **Enviar**.

- [ ] **WhatsApp desconectado** (desconectar na clínica de teste): aparece **"Cuidados salvos no portal, mas o WhatsApp não foi enviado."** e o botão **Copiar link**. Colar o link e conferir que é `/p/...` sem nome nem telefone. No portal (seção G) o cuidado aparece. Reconectar o WhatsApp.
- [ ] **Paciente sem data de nascimento** (paciente de teste 2): o aviso/ficha mostra **"Paciente sem acesso ao portal."** e o botão **Copiar texto dos cuidados**. Colar o texto: é o título e o corpo do guia, completos. **Nada** é gravado para esse paciente (ele não tem cuidados no portal).
- [ ] **Modelo `care` desligado**: em **Mensagens > Automáticas**, desligar "Cuidados após o procedimento" e salvar. Concluir um tratamento e enviar: aparece **"Cuidados salvos no portal, mas o WhatsApp não foi enviado."** (nenhuma mensagem no WhatsApp) e, no portal do paciente, o cuidado aparece. Ligar o modelo de novo.
- [ ] **Portal desligado** em Configurações: concluir um tratamento que case: **nenhum aviso** (o recurso fica quieto). Na ficha, o cartão **Portal do paciente** **não aparece** (e, com ele, o botão Enviar cuidados). Ligar o portal de novo.
- [ ] **Paciente sem telefone**: o cuidado é salvo no portal e a tela mostra "Cuidados salvos no portal…" com **Copiar link**.

## G. No celular: o caminho do paciente

Use o paciente de teste 1 e o link do portal que chegou no WhatsApp.

- [ ] Abrir o link, entrar com a data de nascimento. Em **Docs e cuidados** aparece a seção **Cuidados após o procedimento**, com **título e data** de cada envio, **mais recente primeiro**.
- [ ] Na **Início**, o atalho de **Docs e cuidados** mostra **"<n> novo(s)"** (cuidados enviados nos últimos 7 dias). Conferir com 1 e com mais de 1.
- [ ] Tocar num cuidado: abre `/p/<token>/cuidados/<id>` com o título, **"Recebido em dd/MM/yyyy"**, o texto **formatado** (negrito em negrito, listas como lista, parágrafos separados) e o botão **Voltar**, que volta para a lista.
- [ ] Layout em 375 px: sem rolagem horizontal, texto não cortado, botão Voltar fácil de tocar.
- [ ] **Texto recebido não muda:** em **Configurações**, editar o guia Extração (mudar uma frase e salvar). Voltar ao portal e abrir o cuidado antigo: o texto é o **mesmo de quando foi enviado**, sem a mudança. Enviar o guia de novo (seção H): o cuidado novo traz o texto atualizado.
- [ ] Texto de teste com `<script>` / `[link](javascript:...)` colocado num guia e enviado: no portal aparece como texto puro, nada executa.
- [ ] Mexer na URL: trocar o id do cuidado por um inventado, ou por um de **outro paciente** (gerar o link do paciente 2 e tentar o id do cuidado do paciente 1 na sessão do 2): resposta **404**, nada do outro paciente aparece.
- [ ] Sem nenhum cuidado recebido (paciente 2): a aba mostra o estado vazio amigável e a Início não mostra "novo".

## H. Botão manual na ficha

No prontuário do paciente 1, cartão **Portal do paciente**.

- [ ] Aparece o botão **Enviar cuidados** junto dos outros botões do portal.
- [ ] Clicar: abre, ali mesmo, a lista dos guias **ativos** (guia inativo não aparece).
- [ ] Clicar no título do guia ("Extração"): o envio é **imediato**, num clique só, sem confirmação. Resultado: **"Cuidados enviados."** e a mensagem chega no WhatsApp. O reenvio manual do mesmo guia é permitido (gera outro cuidado no portal).
- [ ] Com o WhatsApp desconectado: **"Cuidados salvos no portal…"** com **Copiar link**.
- [ ] No paciente 2 (sem data de nascimento): **"Paciente sem acesso ao portal."** com **Copiar texto dos cuidados**.
- [ ] Com o portal desligado na clínica: o cartão **Portal do paciente** **não aparece** na ficha (então não há botão Enviar cuidados).
- [ ] Modo automático com paciente **sem acesso ao portal** (sem data de nascimento): aparece o aviso "<nome> não tem acesso ao portal; cuidados não enviados." e nada é gravado.
- [ ] Botão funciona também com o modo automático ligado (o manual existe nos dois modos).

## I. Produção (depois de a homologação passar)

O fluxo do projeto é: branch da tarefa, PR para a `develop`, e `develop` para `main`. Quem faz os merges é o dono. O SQL precisa estar pronto **antes** de cada merge.

- [ ] **Revisão dos textos.** Entregar `docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md` a um **dentista** e esperar a revisão dos três textos (Extração, Implante, Clareamento). Se algo mudar, ajustar o arquivo e os textos no SQL (`supabase/2026-12-08-portal-cuidados.sql` e a definição correspondente em `supabase/schema.sql`) **antes** de rodar na produção. Sem a revisão, **não rodar o SQL de produção**: o paciente receberia um texto clínico que ninguém revisou.
- [ ] Antes do merge `develop` para `main`: colar `supabase/2026-12-08-portal-cuidados.sql` no SQL Editor do **Supabase de produção** e clicar em Run (depois de `2026-12-07-bloqueios-agenda.sql`, que já está lá). Deve terminar sem erro.
- [ ] Rodar uma segunda vez para conferir que não dá erro e não duplica os guias.
- [ ] Conferir em produção que o SQL **já rodou**: existem `care_guides`, `patient_care_guides` e o modelo `care`. Só então fazer o merge `develop` para `main` e esperar o deploy. Código no ar sem o SQL derruba o salvamento de evolução e a Início do portal de **todas** as clínicas.
- [ ] Na clínica real, o envio fica no **modo aviso** (padrão). O modo automático só é ligado se o dono decidir, em **Configurações > Portal do paciente**.
- [ ] Teste final na produção com um paciente de teste (telefone seu): concluir um tratamento de teste, enviar os cuidados, abrir no celular e ver em **Docs e cuidados**. Depois apagar ou desativar o paciente de teste.
