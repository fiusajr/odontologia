# Roteiro de homologação: dados iniciais da clínica

Para quem vai testar: siga na ordem. Marque cada item. Se algo não bater, pare e anote o que apareceu na tela. Use só dados de teste (clínicas e pacientes inventados). Nunca use dados reais de clínica.

"Colar no SQL Editor e clicar em Run" quer dizer: no Supabase, abrir SQL Editor > New query, colar o arquivo inteiro e clicar em Run.

> **⚠️ ATENÇÃO: PRIMEIRO O SQL, DEPOIS O DEPLOY. NUNCA AO CONTRÁRIO.**
>
> O arquivo `supabase/2026-12-08-dados-iniciais.sql` roda na homologação **antes do merge do PR**, e na produção **antes do merge `develop` para `main`**, e só com **autorização do dono**. Ele deve rodar **depois** de `supabase/2026-12-08-avaliacao.sql`. Ele cria a tabela `private_procedures` (tabela particular, 47 nomes sem valor), os modelos de anamnese novos e as colunas/funções do cartão "Primeiros passos". Se o código novo for para o ar antes do SQL: a tela **Tabela particular** e o seletor em tratamentos e orçamentos dão erro, e o cartão da agenda não carrega. Pode rodar mais de uma vez sem problema.

O que o SQL faz (para conferir mais adiante):
- **Tabela particular:** clínica sem nenhum procedimento ganha os 47 nomes (valor em branco). Clínica nova ganha ao ser criada. Rodar de novo não traz de volta o que a clínica apagou nem reativa o que desativou.
- **Anamneses:** clínica nova ganha 4 modelos (Geral como padrão, Infantil, Ortodôntica, Cirurgia/Implante). Clínica que já existe e tem algum modelo ganha só os 3 novos (sem recriar um de mesmo nome) e continua com um modelo padrão; clínica sem nenhum modelo continua sem modelos.
- **Primeiros passos:** clínicas que já existem nascem com o cartão **dispensado**, só na primeira execução. Só clínica criada depois vê o cartão.

## 0. Antes de começar

- [ ] (Desenvolvedor) Na branch, rodar `npm test`, `npm run test:rls`, `npx tsc --noEmit`, `npm run build` e `npx eslint` nos arquivos alterados pela branch. O `tsc` tem erros antigos só sobre PageProps/LayoutProps/RouteContext (tipos gerados do Next), aceitáveis. O lint foi conferido nos arquivos alterados pela branch (0 erro); os 12 erros que existem no projeto estão fora deles.
- [ ] Uma clínica de teste **antiga** (criada antes do SQL) com usuário Dono.
- [ ] Um usuário de teste com cargo **Recepcionista** na clínica antiga.
- [ ] Um e-mail de teste para criar uma clínica **nova** depois do SQL (seção B).
- [ ] Celular ou navegador, para olhar a agenda.

## A. SQL na homologação

- [ ] Colar `supabase/2026-12-08-dados-iniciais.sql` no SQL Editor da homologação e clicar em Run. Deve terminar sem erro.
- [ ] Rodar uma **segunda vez**: sem erro e sem duplicar nada.
- [ ] Conferir os procedimentos por clínica (cada clínica deve ter 47, ou menos só se alguém já tinha mexido na lista):
  ```sql
  select c.id, count(p.id) as procedimentos
  from clinics c left join private_procedures p on p.clinic_id = c.id
  group by c.id order by c.created_at;
  ```
- [ ] Conferir os modelos de anamnese por clínica (clínica antiga: os 3 novos mais o que já tinha; clínica nova: 4):
  ```sql
  select c.id, t.name, t.is_default
  from clinics c join anamnesis_templates t on t.clinic_id = c.id
  order by c.created_at, t.created_at;
  ```
  Para achar clínicas sem modelo padrão (inclui clínicas sem nenhum modelo):
  ```sql
  select c.id, count(t.id) as modelos, count(*) filter (where t.is_default) as padroes
  from clinics c left join anamnesis_templates t on t.clinic_id = c.id
  group by c.id having count(*) filter (where t.is_default) <> 1;
  ```
  O esperado é **nenhuma linha**. Única exceção aceita: clínica antiga que não tinha nenhum modelo, que continua sem modelos (`modelos = 0`, `padroes = 0`).
- [ ] Conferir o cartão das clínicas que já existiam:
  ```sql
  select id, onboarding_dismissed_at, onboarding_completed_at from clinics order by created_at;
  ```
  Todas as clínicas anteriores ao SQL têm `onboarding_dismissed_at` preenchido.
- [ ] Só então fazer o merge do PR na `develop` e esperar o deploy.

## B. Clínica nova: cartão, tabela e anamneses

- [ ] Criar uma clínica nova pelo cadastro com o e-mail de teste.
- [ ] Na **Agenda** aparece o cartão **Primeiros passos** (visível só para o Dono) com a barra de progresso "1 de N" (o passo **Complete os dados da clínica** já nasce feito, pois documento e endereço são obrigatórios no cadastro) e a lista de passos. Cada passo pendente é um link; os feitos aparecem riscados.
- [ ] Banco: `select count(*) from private_procedures where clinic_id = '<id da clínica nova>';` devolve **47**, e `select count(*) from private_procedures where clinic_id = '<id da clínica nova>' and value is not null;` devolve **0**.
- [ ] Banco: `select name, is_default from anamnesis_templates where clinic_id = '<id da clínica nova>';` devolve **4** linhas (Anamnese Geral com `is_default = true`, Infantil, Ortodôntica e Cirurgia/Implante).
- [ ] Em **Configurações > Tabela particular** aparecem os 47 nomes, agrupados por categoria, com o valor em branco.
- [ ] Preencher o valor de um item e salvar: o valor fica ao recarregar a página. Os passos do cartão que dependem disso (ex.: tabela preenchida) passam a aparecer como feitos, ao recarregar a agenda.

## C. Tabela particular nos tratamentos e orçamentos

- [ ] Em um paciente de teste, criar um **tratamento particular** escolhendo o procedimento **da tabela** (o seletor é de digitar para buscar: digite parte do nome, até 20 resultados). Se o item tem valor, o valor vem preenchido.
- [ ] Repetir escolhendo um item **sem valor**: aparece a dica "valor não definido na tabela" e o salvamento é **bloqueado** (esperado). No tratamento: "Informe o valor (o procedimento não tem valor na tabela)." Digitar um valor e salvar: grava.
- [ ] Criar um **orçamento particular** pelo mesmo caminho: escolher da tabela, com um item com valor e um sem valor. O item sem valor mostra a dica "valor não definido na tabela" e bloqueia o salvamento com "Informe o valor do procedimento N." (N é o número do item). Digitar o valor e salvar: o orçamento grava e mostra os totais corretos.
- [ ] Um item **desativado** na tabela (seção D) não aparece mais no seletor; tratamentos e orçamentos antigos que o usavam continuam abrindo.
- [ ] (Opcional) Convênio: o seletor de convênio continua como antes, sem mudança.

## D. Edição da tabela e permissões

- [ ] Como Dono, em **Tabela particular**: adicionar um procedimento novo, renomear outro, desativar um terceiro. As três ações gravam e persistem ao recarregar. Não há botão de apagar.
- [ ] Tentar adicionar um nome que já existe (mesmo trocando maiúsculas/minúsculas ou espaços): aparece erro de nome repetido e nada é gravado.
- [ ] Entrar como **Recepcionista**: o card **Tabela particular** em Configurações não permite editar (sem acesso, ou só leitura). Se abrir a tela, não há botões de adicionar, renomear ou desativar, e uma tentativa de alterar direto pela API não muda nada (o banco ignora, sem erro).
- [ ] Como Recepcionista, o seletor de procedimentos em tratamento/orçamento **continua listando** os nomes (leitura liberada para prontuário e orçamentos).

## E. Dispensar o cartão

- [ ] Na clínica nova, no cartão **Primeiros passos**, clicar em **Dispensar**: aparece "Esconder os primeiros passos? Eles não voltam." com **Esconder** e **Cancelar**. **Cancelar** volta ao cartão.
- [ ] Clicar em **Esconder**: o cartão some. Recarregar a agenda: continua escondido.
- [ ] Banco: `onboarding_dismissed_at` da clínica nova está preenchido.
- [ ] Como usuário que **não** é Dono da clínica nova (ex.: Recepcionista), o cartão nunca aparece.
- [ ] (Opcional) Em outra clínica nova, concluir os passos obrigatórios (dados da clínica, tabela com valor, um paciente e, se o plano tem mensagens, WhatsApp conectado): o cartão some sozinho e `onboarding_completed_at` fica preenchido. **Configure os horários de marcação online** e **Convide sua equipe** são opcionais e não influenciam a conclusão (rodar antes `supabase/2026-12-09-primeiros-passos-horario-opcional.sql`).

## F. Clínicas antigas sem cartão

- [ ] Entrar na clínica **antiga** como Dono: a **Agenda** **não** mostra o cartão Primeiros passos.
- [ ] A clínica antiga tem a tabela particular com os 47 nomes (se ainda não tinha nenhum procedimento) e os 3 modelos de anamnese novos, sem duplicar os que já tinha. O modelo padrão dela não mudou, se já havia um.
- [ ] A clínica criada na seção B (se não dispensada nem concluída) **continua mostrando o cartão** depois de rodar o SQL de novo.
- [ ] Rodar o SQL uma terceira vez e conferir que a clínica antiga **continua sem cartão** (a dispensa só vale na primeira execução, mas não reabre) e que nada foi duplicado nas três consultas da seção A.

## G. Produção (só com autorização do dono, depois de a homologação passar)

- [ ] Pedir a **autorização do dono** antes de qualquer passo em produção.
- [ ] Antes do merge `develop` para `main`: colar `supabase/2026-12-08-dados-iniciais.sql` no SQL Editor do **Supabase de produção** (depois de `2026-12-08-avaliacao.sql`) e clicar em Run. Rodar uma segunda vez para conferir.
- [ ] Rodar as três consultas da seção A em produção: cada clínica com a tabela particular, exatamente um modelo padrão, e todas as clínicas existentes com `onboarding_dismissed_at` preenchido (nenhuma clínica atual passa a ver o cartão).
- [ ] Só então fazer o merge e esperar o deploy.
- [ ] Depois do deploy, abrir **Tabela particular** numa clínica real (com o dono) e confirmar que carrega sem erro. Não alterar dados da clínica nesse teste.
