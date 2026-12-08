# Roteiro de homologação: portal do paciente (ficha de saúde e cadastro)

Para quem vai testar: siga na ordem. Marque cada item. Se algo não bater, pare e anote o que apareceu na tela. Use só dados de teste (pacientes inventados, telefone seu). Nunca use dados reais de clínica.

"Colar no SQL Editor e clicar em Run" quer dizer: no Supabase, abrir SQL Editor > New query, colar o arquivo inteiro e clicar em Run.

> **⚠️ ATENÇÃO: PRIMEIRO O SQL, DEPOIS O DEPLOY. NUNCA AO CONTRÁRIO.**
>
> O arquivo `supabase/2026-12-08-portal-ficha.sql` roda na homologação **antes do merge do PR**, e na produção **antes do merge `develop` para `main`**. Ele deve rodar **depois** de `supabase/2026-12-08-portal-cuidados.sql`. Se o código novo for para o ar antes do SQL: o envio da ficha falha para **todos** os pacientes ("Erro interno. Tente novamente."), enquanto a linha da ficha **já sai** na mensagem de confirmação; o cartão do Início some e a página `/ficha` mostra "A ficha de saúde não está disponível agora" (a leitura da última ficha usa as colunas novas). Por isso o SQL antes do deploy é obrigatório. Pode rodar mais de uma vez sem problema.

Regras do recurso (para conferir mais adiante):
- O cartão **Atualize sua ficha de saúde** aparece no Início do portal para o paciente **sem ficha** ou com a **última ficha com mais de 6 meses**. Exatamente 6 meses ainda conta como em dia.
- A ficha é gravada como uma anamnese normal, com selo de origem: **Preenchida pelo paciente em dd/mm/aaaa** ou **Confirmada pelo paciente sem mudanças em dd/mm/aaaa**.
- Nenhuma pergunta é obrigatória. Respostas de texto têm no máximo 1000 caracteres.
- A opção **Pedir ficha de saúde aos pacientes** (Configurações > Portal do paciente) liga e desliga tudo.

## 0. Antes de começar

- [ ] (Desenvolvedor) Na branch, rodar `npx vitest run`, `npm run test:rls`, `npx next typegen && npx tsc --noEmit`, `npm run build` e `npm run lint`. O lint não pode ter erro novo em relação à `develop`.
- [ ] Clínica de teste com usuário **Dono**, portal ligado, pelo menos um modelo de anamnese, e a **confirmação automática** ligada em **Mensagens > Automáticas**.
- [ ] Paciente de teste 1 **sem ficha**, com **telefone seu** e **data de nascimento preenchida**.
- [ ] Paciente de teste 2 com uma ficha (anamnese) já preenchida na equipe.
- [ ] WhatsApp da clínica de teste conectado. Celular com navegador.

## A. SQL na homologação

- [ ] Colar `supabase/2026-12-08-portal-ficha.sql` no SQL Editor da homologação e clicar em Run. Deve terminar sem erro.
- [ ] Rodar uma **segunda vez**: sem erro e sem duplicar nada.
- [ ] Só então fazer o merge do PR na `develop` e esperar o deploy.

## B. Paciente sem ficha

Use o paciente 1. Abrir o link do portal e entrar com a data de nascimento.

- [ ] No **Início** aparece o cartão **Atualize sua ficha de saúde**, "Leva uns 2 minutos", botão **Começar**.
- [ ] Tocar em **Começar**. Passo **Seus dados**: telefone, e-mail, endereço e convênio vêm preenchidos com o que a clínica tem. Avançar.
- [ ] Passo **Sua saúde**: responder algumas perguntas (marcar pelo menos um **Sim**) e deixar outras em branco (nenhuma é obrigatória). Tocar em **Enviar**. Tocar duas vezes rápido: só uma ficha deve ser criada.
- [ ] Aparece **Obrigado! A clínica já recebeu.** e o botão **Voltar ao início**. No Início o cartão sumiu.
- [ ] Na equipe: ficha do paciente 1, aba **Anamneses**: há uma ficha nova com o selo **Preenchida pelo paciente em dd/mm/aaaa**, e as respostas **Sim** aparecem destacadas.
- [ ] Abrir o link da ficha de novo: aparece **Sua ficha de saúde está em dia** e o botão **Atualizar mesmo assim**.

## C. Ficha de 7 meses: "Nada mudou"

**Só na homologação. Nunca fazer isto em produção nem com dados reais**: o comando abaixo muda a data de uma ficha de verdade.

Use o paciente 2. Para envelhecer a ficha dele:

1. No SQL Editor, achar o id da anamnese mais recente (troque o nome e o id da clínica de teste):
   ```sql
   select a.id, a.created_at, p.name
   from anamneses a
   join patients p on p.id = a.patient_id
   where p.clinic_id = '<id da clínica de teste>'
     and p.name ilike '%nome do paciente 2%'
   order by a.created_at desc;
   ```
2. Copiar o `id` da primeira linha (a mais recente) e rodar:
   ```sql
   update anamneses set created_at = now() - interval '7 months' where id = '<id>';
   ```

- [ ] Entrar no portal do paciente 2: o cartão **Atualize sua ficha de saúde** aparece.
- [ ] Começar, avançar o passo **Seus dados** e, no passo **Sua saúde**, ver as respostas anteriores. Anotar se a ficha antiga tinha observações. Tocar em **Nada mudou**.
- [ ] Na equipe, aba **Anamneses**: nova ficha com o selo **Confirmada pelo paciente sem mudanças em dd/mm/aaaa**, com as **mesmas respostas e observações** da ficha antiga.
- [ ] Conferir o limite: com a ficha em exatamente 6 meses (`interval '6 months'`) o portal ainda diz que está em dia; com 6 meses e 1 dia, pede revisão.

## D. Revisão com resposta alterada

- [ ] Envelhecer de novo a ficha mais recente do paciente 2 (seção C). No portal, no passo **Sua saúde**, mudar uma resposta (ex.: Não para Sim) e tocar em **Enviar** (em vez de Nada mudou).
- [ ] Na equipe: a nova ficha tem o selo **Preenchida pelo paciente em dd/mm/aaaa** (não "Confirmada"), com a resposta alterada.
- [ ] Envelhecer de novo a ficha mais recente. No passo **Sua saúde**, **não** mexer em nada e tocar em **Enviar**: na equipe, a nova ficha tem o selo **Confirmada pelo paciente sem mudanças em dd/mm/aaaa**, com as observações da anterior (igual a tocar em **Nada mudou**).

## E. Atualização do cadastro

- [ ] No passo **Seus dados** do paciente 1, mudar telefone, e-mail e endereço e enviar. Na ficha do paciente (equipe), os dados aparecem atualizados.
- [ ] Telefone com poucos dígitos, e-mail sem `@` ou CEP incompleto: ao tocar em **Continuar**, o passo **Seus dados** não avança e mostra a mensagem embaixo de cada campo errado (ex.: "Telefone inválido. Use DDD + número.", "E-mail inválido.", "CEP deve ter 8 números."). Corrigir ou apagar o campo faz a mensagem sumir e o passo avança.
- [ ] Cadastro antigo: na equipe, gravar no paciente 1 o telefone `11 3333-4444 ramal 2`. No portal, o telefone aparece como foi gravado e o **Continuar** aponta "Telefone inválido. Use DDD + número." até o paciente corrigir. Com o telefone `5511988887777` (como o agente grava), o portal mostra `(11) 98888-7777` e o envio grava `11988887777`.
- [ ] Escolher um convênio, preencher carteirinha e validade, enviar: gravou. Depois escolher **Particular** (mesmo com a carteirinha preenchida) e enviar: na equipe, convênio, carteirinha e validade ficam **vazios**.

## F. Campos protegidos

- [ ] No passo **Seus dados**, nome, CPF, data de nascimento e WhatsApp aparecem **sem edição**, com "Para mudar, fale com a clínica".
- [ ] (Desenvolvedor) Enviar à rota do portal um corpo com `name`, `cpf` ou `birth_date`: o valor **não** muda no cadastro.

## G. Linha na confirmação automática

Pré-requisitos: a confirmação automática ligada em **Mensagens**, a consulta dentro da **janela de envio** do modelo, e o paciente com **data de nascimento** (sem ela não há portal, e portanto não há linha).

- [ ] Paciente com ficha pendente (sem ficha ou com mais de 6 meses) e consulta na janela: a mensagem de confirmação chega com a linha extra **"Antes da consulta, atualize sua ficha de saúde: .../ficha"**. O link abre a ficha direto.
- [ ] Paciente com ficha em dia: a confirmação chega **sem** essa linha.
- [ ] Se o modelo de confirmação não tiver `{portal}`, o paciente com ficha pendente recebe a linha mesmo assim.

## H. Botão "Enviar ficha de saúde"

- [ ] Pré-requisitos do botão: o portal ligado na clínica e o paciente com data de nascimento. Sem data de nascimento, o botão fica desativado (passar o mouse mostra a dica). Sem o portal ligado, a linha de botões nem aparece.
- [ ] Na ficha do paciente 1, na linha de botões do portal (Enviar link do portal, **Enviar ficha de saúde**, Copiar link...), clicar em **Enviar ficha de saúde**. Aparece "Ficha de saúde enviada pelo WhatsApp." e chega no WhatsApp: "Olá, <nome>! Antes da sua próxima consulta na <clínica>, preencha sua ficha de saúde: <link>/ficha", e o link abre a ficha.
- [ ] Com a opção **Pedir ficha de saúde aos pacientes** desligada, clicar no botão mostra "Ligue a ficha de saúde em Configurações → Portal do paciente.".
- [ ] Com o WhatsApp desconectado ou paciente sem telefone, a tela mostra a mensagem de erro do envio (não há botão de copiar nesse caso). Alternativa manual: clicar em **Copiar link** e colar o link no WhatsApp, acrescentando `/ficha` no fim.

## I. Desligar a opção

- [ ] Em **Configurações > Portal do paciente**, desligar **Pedir ficha de saúde aos pacientes** ("Pede a ficha a quem não tem ou tem ficha com mais de 6 meses, no Início do portal e na mensagem de confirmação.") e salvar.
- [ ] No portal, o cartão some do Início. Abrir o link `/ficha` direto: aparece **A ficha de saúde não está disponível agora** e o botão **Voltar ao início**.
- [ ] A nova confirmação automática **não** traz a linha da ficha.
- [ ] Religar a opção ao final.

## J. Clínica bloqueada

- [ ] Bloquear a clínica de teste (como já feito nos testes do portal) **antes** de abrir o portal. O cartão **Atualize sua ficha de saúde** não aparece no Início, e o link `/ficha` mostra "A ficha de saúde não está disponível agora" com o botão **Voltar ao início** (sem formulário). Nenhuma anamnese é gravada.
- [ ] (Opcional) Com a clínica desbloqueada, abrir o formulário da ficha e preencher; bloquear a clínica; tocar em **Enviar**. Aparece em vermelho "A clínica está com o sistema bloqueado. Fale com a clínica." e nenhuma anamnese é gravada.
- [ ] Desbloquear a clínica ao final.

## K. Aba "Cuidados"

- [ ] No portal, a aba antes chamada de "Docs e cuidados" agora se chama **Cuidados**.
- [ ] Sem nenhum cuidado recebido, aparece: "Aqui vão aparecer os cuidados após os seus procedimentos."
- [ ] Com cuidados recebidos, a lista e a abertura de cada um continuam funcionando como antes.

## L. Produção (depois de a homologação passar)

- [ ] Antes do merge `develop` para `main`: colar `supabase/2026-12-08-portal-ficha.sql` no SQL Editor do **Supabase de produção** (depois de `2026-12-08-portal-cuidados.sql`) e clicar em Run. Rodar uma segunda vez para conferir.
- [ ] Só então fazer o merge e esperar o deploy.
- [ ] **Não** usar o `update anamneses ...` da seção C em produção.
