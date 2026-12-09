# Roteiro de homologação: IA incluída no plano

Para quem vai testar: siga na ordem. Marque cada item. Se algo não bater, pare e anote o que apareceu na tela. Use só dados de teste (clínicas e pacientes inventados). Nunca use dados reais de clínica.

"Colar no SQL Editor e clicar em Run" quer dizer: no Supabase, abrir SQL Editor > New query, colar o arquivo inteiro e clicar em Run.

> **ATENÇÃO: PRIMEIRO O SQL, DEPOIS O DEPLOY. NUNCA AO CONTRÁRIO.**
>
> O arquivo `supabase/2026-12-09-ia-incluida.sql` roda na homologação **antes do merge do PR**, e na produção **antes do merge `develop` para `main`**, e só com **autorização do dono**. Pode rodar mais de uma vez sem problema. Se o código novo for para o ar antes do SQL, o consumo de IA não é registrado e as telas de IA dão erro.

O que a funcionalidade faz (para conferir mais adiante):
- Cada plano tem a **Franquia de IA (R$/mês)**. Zero quer dizer sem IA incluída. A clínica só vê porcentagem, nunca o valor em reais.
- Sem chave própria, a clínica usa a chave da plataforma (modelo econômico). Com chave própria, nada consome a franquia, e se a chave falhar não cai para a franquia.
- Marcos de 80%, 100% e 110%. Uso de consultório (ditado, evolução, anamnese, Ok Dental) para em 100%. O agente do WhatsApp e a transcrição de áudio do WhatsApp param em 110%.
- O mês é o mês civil em horário de São Paulo; o uso zera no dia 1º.

## A. Preparar

- [ ] Colar `supabase/2026-12-09-ia-incluida.sql` no SQL Editor da homologação e clicar em Run. Deve terminar sem erro. Rodar uma segunda vez: sem erro.
- [ ] Na OpenAI, criar um **projeto** só para a plataforma e uma **chave** de API dentro dele. Definir um **limite de gasto** mensal no projeto (proteção contra surpresa na fatura).
- [ ] No Resend, criar uma **chave de API** (e ter o domínio de envio verificado).
- [ ] No Coolify (aplicação de homologação), criar as variáveis de ambiente:
  - `OPENAI_API_KEY_PLATAFORMA`: a chave da OpenAI do passo anterior.
  - `IA_COTACAO_DOLAR`: cotação usada na conta, com ponto (ex.: `6`). Se não definir, vale 6.
  - `RESEND_API_KEY`: a chave do Resend.
  - `EMAIL_REMETENTE`: ex.: `Sistema Dental <avisos@sistemadental.com.br>` (é o padrão se não definir).
  - Chaves que contêm o caractere `$` devem ser marcadas como **Is Literal** no Coolify.
- [ ] Reimplantar (redeploy) a homologação para as variáveis valerem.
- [ ] No **Admin**, em **Planos**, preencher o campo **Franquia de IA (R$/mês)** de cada plano, inclusive o plano **Fundadora**. Para o teste, deixar um plano com valor normal (ex.: 20) e outro com 0.
- [ ] Ter à mão: uma clínica de teste **sem chave própria** num plano com franquia, com usuário Dono (com e-mail que você consiga ler); um WhatsApp de teste conectado e o agente ligado; uma segunda clínica num plano com franquia 0.
- [ ] Só então fazer o merge do PR na `develop` e esperar o deploy.

## B. Conferir

### B1. Uso normal

- [ ] Na clínica de teste, abrir **Configurações > Inteligência artificial**: o título é **IA incluída no plano** e há uma barra de uso com texto parecido com "X% usada · dá para cerca de N evoluções ditadas". Em nenhum lugar aparece valor em R$ ou US$.
- [ ] O bloco **Usar minha própria chave da OpenAI (opcional)** aparece recolhido. O seletor **Mais caprichado** não aparece.
- [ ] Em um paciente de teste, ditar uma evolução (**Gravar**) e usar **Organizar com IA**. Funciona sem cadastrar chave.
- [ ] Voltar à tela de IA e recarregar: a barra subiu.
- [ ] Usar o **Ok Dental** (comando de voz) na clínica sem chave: funciona.

### B2. Marcos de 80%, 100% e 110%

Para forçar os marcos sem gastar muito: no Admin, baixar a **Franquia de IA (R$/mês)** do plano da clínica de teste para um valor pequeno (ex.: 0,30) e usar a IA até passar de cada marco. Volte a franquia ao valor original depois.

- [ ] Ao passar de 80%: aparece a **faixa de aviso** no sistema e o Dono recebe o e-mail de 80%.
- [ ] Ao passar de 100%: gravar por voz e **Organizar com IA** param com a mensagem "A IA incluída no plano acabou este mês. Ela volta no dia 1º, ou cadastre sua chave da OpenAI em Configurações → Inteligência artificial." O Dono recebe o e-mail de 100%.
- [ ] Com 100% usado, mandar uma mensagem de WhatsApp de teste para a clínica: o **agente ainda responde**.
- [ ] Continuar usando o agente até passar de 110%: o agente para de responder com IA, o paciente recebe uma única vez "Recebemos sua mensagem, em breve alguém da clínica vai te responder.", e a conversa fica **não lida** na Central de Mensagens. Mandar outra mensagem: não chega uma segunda resposta automática. O Dono recebe o e-mail de 110%.
- [ ] Cada e-mail chegou **uma vez só** (não repete a cada uso).
- [ ] Na clínica com franquia **0**: a IA não funciona e a mensagem é "A IA não está incluída no seu plano. Cadastre sua chave da OpenAI em Configurações → Inteligência artificial."

### B3. Chave própria

- [ ] Na clínica de teste, abrir o bloco **Usar minha própria chave da OpenAI (opcional)**, colar uma chave válida e salvar. A tela mostra "Conectado", a barra de franquia some e o seletor **Mais caprichado** aparece.
- [ ] Com a chave própria, ditar e organizar uma evolução (mesmo com a franquia já estourada): funciona e a franquia do Admin (item B5) **não sobe**.
- [ ] (Opcional) Cadastrar uma chave inválida: a IA dá erro e **não** usa a franquia no lugar.
- [ ] Clicar em **Remover**: a clínica volta para a **IA incluída no plano**, com a barra de volta e **Mais caprichado** escondido.

### B4. Permissões

- [ ] Como Recepcionista, a tela de IA não permite cadastrar nem remover chave (mesma regra de antes).

### B5. Ficha do Admin

- [ ] No Admin, abrir a ficha da clínica de teste: aparece **IA do mês: R$ X de R$ Y (Z%)** com os valores coerentes com o uso feito.
- [ ] Na clínica com franquia 0 aparece sem IA incluída (ou 0%), sem erro.

### B6. Virada do mês (opcional)

- [ ] Se possível, conferir no banco que o uso do mês seguinte começa zerado (o mês é a chave `YYYY-MM` em horário de São Paulo). Não é preciso esperar o dia 1º de verdade.

## C. Produção (só com autorização do dono, depois de a homologação passar)

- [ ] Pedir a **autorização do dono** antes de qualquer passo em produção.
- [ ] Criar a chave da OpenAI de produção com **limite de gasto**, e a chave do Resend de produção.
- [ ] Criar no Coolify de produção as quatro variáveis (`OPENAI_API_KEY_PLATAFORMA`, `IA_COTACAO_DOLAR`, `RESEND_API_KEY`, `EMAIL_REMETENTE`), com **Is Literal** nas que tiverem `$`.
- [ ] Antes do merge `develop` para `main`: colar `supabase/2026-12-09-ia-incluida.sql` no SQL Editor do **Supabase de produção** e clicar em Run. Rodar uma segunda vez para conferir.
- [ ] Definir a **Franquia de IA (R$/mês)** de cada plano no Admin de produção, inclusive **Fundadora**. Plano sem franquia deixa as clínicas sem IA incluída.
- [ ] Só então fazer o merge e esperar o deploy.
- [ ] Depois do deploy, abrir **Inteligência artificial** numa clínica real (com o dono) e confirmar que a barra de uso carrega sem erro. Não ditar nem alterar dados da clínica nesse teste.
- [ ] Avisar os clientes (se o dono quiser) de que a IA agora vem incluída e que quem já tem chave própria continua usando a dela.
