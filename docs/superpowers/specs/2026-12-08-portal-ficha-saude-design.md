# Portal do paciente — ficha de saúde e cadastro

Data: 2026-12-08. Status: aguardando aprovação do dono. Depende do portal (partes 1 e 2, já em produção).

## 1. Intenção

O paciente preenche a ficha de saúde (anamnese) e confere os próprios dados no celular, antes da consulta, pelo portal. Com isso:

- a recepção para de entregar prancheta e de digitar cadastro;
- o dentista já entra na consulta sabendo de alergias, remédios e gravidez;
- o portal ganha uma função que chama atenção numa demonstração para um dono de clínica (objetivo do dono: "brilho no olhar" + menos trabalho da recepção).

Substitui a antiga "parte 3 — documentos", que o dono cancelou: documento sem assinatura no portal não vale como original e pode ser usado de forma indevida. O portal fica só com os cuidados, e a aba "Docs e cuidados" volta a se chamar **"Cuidados"**.

Esta é a primeira de três entregas novas do portal (depois vêm a avaliação pós-consulta e o "Meu sorriso"). Cada uma tem seu próprio design.

## 2. Decisões do dono

1. **Quando pedir (opção B):** paciente sem ficha recebe a ficha completa. Paciente cuja ficha mais recente tem **mais de 6 meses** faz a revisão: vê as respostas anteriores e confirma "Nada mudou" ou corrige. Além disso, a recepção tem o botão **"Enviar ficha de saúde"** na ficha do paciente para casos avulsos.
2. **Ficha entra direto**, sem aprovação da recepção: vira uma anamnese nova, marcada "Preenchida pelo paciente em dd/mm". A anterior fica guardada. Respostas que pedem atenção aparecem destacadas para o dentista.
3. **Cadastro entra direto, só nos campos de baixo risco:**
   - o paciente pode mudar: telefone, e-mail, endereço, convênio, número da carteirinha e validade;
   - só a clínica muda: nome, CPF, data de nascimento (é a senha do portal), WhatsApp (para onde vão link e cobranças). No portal esses aparecem só para leitura, com "Para mudar, fale com a clínica".
4. **Caminho do paciente:** cartão no Início "Atualize sua ficha de saúde — leva uns 2 minutos [Começar]" → passo 1/2 "Seus dados" → passo 2/2 "Sua saúde" → "Obrigado! A clínica já recebeu."
5. **Link na confirmação:** quando a ficha está faltando ou vencida, o sistema acrescenta sozinho ao fim da mensagem automática de confirmação a linha "Antes da consulta, atualize sua ficha de saúde: <link>". A clínica não edita o modelo. Quem está em dia não recebe a linha.

## 3. Abordagens consideradas

- **Escolhida:** páginas novas dentro do portal (mesma entrada por data de nascimento, mesmo cookie, mesmo isolamento); ficha gravada em `anamneses` com marca de origem; "Nada mudou" grava uma anamnese nova com as mesmas respostas e a marca "confirmada sem mudanças"; linha da ficha anexada pelo código na confirmação.
- **Variável nova `{ficha}` no modelo da mensagem:** descartada; cada clínica teria de editar o texto e a maioria nunca faria.
- **"Nada mudou" como só uma data na ficha antiga:** descartada; perde quem confirmou e quando, e mistura o registro clínico antigo com o novo.
- **Página da ficha fora do portal, com link próprio:** descartada; duplicaria a entrada e a proteção que o portal já tem.

## 4. Não objetivos e anti-objetivos

- Não mostrar documentos clínicos no portal (decisão do dono).
- Não deixar o paciente mudar nome, CPF, data de nascimento ou WhatsApp.
- Não exigir aprovação da recepção para a ficha ou o cadastro.
- Não criar editor novo de modelo de anamnese: usa o que já existe em Configurações → Anamnese.
- Não mandar mensagem nova só para pedir a ficha (nada de disparo em massa); o pedido vai junto da confirmação, no cartão do Início ou pelo botão manual.
- **Anti-objetivo:** o paciente A ver ou alterar a ficha ou o cadastro do paciente B ou de outra clínica, inclusive trocando ids na requisição. Também: a ficha do paciente apagar ou sobrescrever uma anamnese que a clínica registrou.

## 5. Como é hoje (o que a entrega toca)

- `anamnesis_templates (clinic_id, name, questions JSONB, is_default)`; perguntas `{ id, text, type: text|yesno|options, options? }`. Toda clínica tem o modelo "Anamnese Geral" (11 perguntas). Respostas `yesno` são gravadas como "Sim"/"Não"; `options`, como o texto da opção.
- `anamneses (clinic_id, patient_id, template_id, answers JSONB {id_pergunta: resposta}, notes, ai_used, created_at)`, com RLS por prontuário. A aba Anamneses (`TabAnamneses.tsx`) lista as fichas com o modelo e preenche fichas novas (com IA por voz).
- `patients`: `phone, email, address JSONB {street, number, complement, neighborhood, city, state, zip}, insurance_plan_id, insurance_card (≤30), insurance_card_valid_until`.
- Portal: rotas `/p/[token]/...`, sessão por cookie assinado (`abrirSessao`), `somenteLeitura` quando a clínica está bloqueada, rotas de ação em `/p/[token]/api/...` com `publicJson`, deps em `src/lib/portal/repo.ts`, tudo pelo service role.
- Mensagens: o ciclo (`cycle.ts` + `schedule.ts`) monta a confirmação de consultas `scheduled` dentro de `offset_hours`. `carregarLinksPortal` só busca links quando algum modelo ativo usa `{portal}`.
- Botões do portal na ficha do paciente: `PortalDoPaciente.tsx` + `acaoPortalPaciente` (enviar/copiar/novo/destravar) e o texto `TEXTO_LINK_PORTAL`.

## 6. Desenho

### 6.1 Banco (SQL novo, `supabase/2026-12-xx-portal-ficha.sql`, também em `schema.sql`)

- `anamneses` ganha:
  - `source TEXT NOT NULL DEFAULT 'clinica' CHECK (source IN ('clinica','paciente'))`;
  - `unchanged_from UUID REFERENCES anamneses(id) ON DELETE SET NULL`: preenchido quando o paciente confirmou "Nada mudou" (aponta a ficha que ele revisou).
- Nenhuma tabela nova. A gravação pelo portal é feita pelo servidor (service role); a política de RLS existente da equipe continua igual.
- `portal_config` ganha a chave `ficha_saude` (boolean, padrão **true**): liga o cartão, a linha na confirmação e as páginas. Desligada, nada disso aparece; o botão manual também é recusado com mensagem clara.

### 6.2 Quando a ficha é pedida (regra única, `src/lib/portal/ficha/regra.ts`)

`situacaoFicha(ultima: { created_at } | null, agora): 'nova' | 'revisar' | 'em_dia'`:
- sem anamnese nenhuma (de qualquer origem) → `nova`;
- anamnese mais recente com `created_at` há mais de 6 meses (somando meses no fuso da clínica) → `revisar`;
- senão → `em_dia`.

A mesma regra decide o cartão do Início, a linha na confirmação e o que a página mostra. A ficha mais recente considera qualquer origem (uma ficha registrada pela clínica há 2 meses deixa o paciente em dia).

### 6.3 Modelo usado

O modelo padrão da clínica (`is_default`); sem padrão, o mais antigo (`created_at`). Na revisão, usa o modelo da ficha mais recente se ele ainda existir; senão, o padrão. Clínica sem nenhum modelo: a ficha não é pedida (cartão e linha não aparecem; página e envio ficam indisponíveis, como com a opção desligada; toda clínica já nasce com o modelo "Anamnese Geral", então é caso raro).

### 6.4 Páginas do portal

- `/p/[token]/ficha`: passo 1 "Seus dados" (formulário) → passo 2 "Sua saúde" → tela de obrigado com botão "Voltar ao início". Um único envio no fim grava cadastro e ficha juntos (sem meio-termo salvo).
  - **Seus dados:** campos editáveis preenchidos com o que está no cadastro; abaixo, nome, CPF (mascarado `***.***.***-12`), data de nascimento e WhatsApp só para leitura, com "Para mudar, fale com a clínica". Convênio é uma lista com os convênios da clínica + "Particular" (sem convênio). Carteirinha e validade só aparecem com convênio escolhido.
  - **Sua saúde, nova:** perguntas do modelo, em branco, no mesmo tipo de controle da aba Anamneses (Sim/Não, opções, texto).
  - **Sua saúde, revisão:** perguntas com as respostas anteriores já marcadas e, no topo, o botão **"Nada mudou"**, que envia tudo como está. Se o paciente mexer em qualquer resposta, o envio grava uma ficha normal (sem `unchanged_from`). Perguntas novas do modelo aparecem em branco.
  - Nenhuma pergunta é obrigatória (o dentista completa na consulta). Texto até 1000 caracteres por resposta.
- **Início:** cartão "Atualize sua ficha de saúde — Leva uns 2 minutos [Começar]" quando a situação é `nova` ou `revisar`, acima dos atalhos. Some depois do envio.
- **Aba "Docs e cuidados" → "Cuidados"** (rótulo da aba, título da página e texto vazio: "Aqui vão aparecer os cuidados após os seus procedimentos.").
- Clínica bloqueada (`somenteLeitura`): cartão some e o envio é recusado (como na agenda).

### 6.5 Rota de envio

`POST /p/[token]/api/ficha`, com a sessão do cookie (mesmo padrão de `rotasAgenda`):
- corpo: `{ dados: {phone, email, address, insurance_plan_id, insurance_card, insurance_card_valid_until}, ficha: { template_id, answers, nada_mudou: boolean, revisada_id? } }`;
- valida tudo no servidor: o modelo é da clínica da sessão; `revisada_id` é uma anamnese do paciente da sessão; ids de pergunta existem no modelo; respostas `yesno`/`options` estão entre as opções; convênio é da clínica; tamanhos (telefone com máscara existente, e-mail válido, CEP 8 dígitos, carteirinha ≤30, data válida);
- `nada_mudou: true` só é aceito se as respostas forem iguais às da `revisada_id`; grava com `unchanged_from = revisada_id`;
- grava numa função SQL (`portal_salvar_ficha`, service role) para cadastro + anamnese saírem juntos ou nenhum;
- a anamnese entra com `source = 'paciente'`, `ai_used = false`, `notes = null`;
- registra em `portal_events` o evento `ficha_enviada` (sem conteúdo da ficha);
- nunca loga respostas ou dados do paciente.

### 6.6 Linha na confirmação

No ciclo de mensagens, só para o tipo `confirmation`, quando o portal está ligado, no plano, `ficha_saude` ligada e a situação do paciente é `nova` ou `revisar`: acrescenta ao fim do texto `\n\nAntes da consulta, atualize sua ficha de saúde: <link do portal>/ficha`. Para isso o ciclo passa a buscar os links do portal também quando o modelo de confirmação não usa `{portal}`, e busca a data da última anamnese dos pacientes das consultas próximas (uma consulta por lote, como os links). Falha nessa busca nunca derruba o ciclo: só tira a linha.

### 6.7 Na ficha do paciente (equipe)

- **Aba Anamneses:** fichas com `source = 'paciente'` mostram o selo "Preenchida pelo paciente em dd/mm/aaaa"; com `unchanged_from`, "Confirmada pelo paciente sem mudanças em dd/mm/aaaa". Respostas **"Sim"** em perguntas Sim/Não aparecem destacadas (cor de alerta já usada no sistema), em qualquer ficha.
- **Botão "Enviar ficha de saúde"** no cartão do portal (`PortalDoPaciente.tsx`), ação nova `ficha` em `acaoPortalPaciente`: exige data de nascimento e portal ligado (mesmas mensagens do "enviar"), garante o link e manda pelo WhatsApp: "Olá, {paciente}! Antes da sua próxima consulta na {clinica}, preencha sua ficha de saúde: {portal}/ficha". Envia mesmo com a ficha em dia (a recepção decidiu). Permissão: a mesma do botão "Enviar link".
- **Configurações → Portal do paciente:** opção "Pedir ficha de saúde aos pacientes" (ligada por padrão), com a explicação "Pede a ficha a quem não tem ou tem ficha com mais de 6 meses, no Início do portal e na mensagem de confirmação."

### 6.8 Casos de borda (decisões tomadas por quem escreveu, não pelo dono)

1. **Respostas anteriores × modelo atual.** Na revisão, as respostas anteriores são levadas só para perguntas que ainda existem no modelo e cujo valor ainda é válido (Sim/Não ou opção existente; texto sempre vale). Perguntas apagadas e opções removidas somem; perguntas novas aparecem em branco. "Nada mudou" fica sempre disponível e grava exatamente esse conjunto levado. "Igual" compara depois de normalizar: resposta vazia = pergunta ausente; texto sem espaços nas pontas.
2. **Observações da clínica no "Nada mudou".** A cópia leva as `notes` da ficha revisada (a ficha é a mesma; o dentista não perde as observações). Uma ficha alterada pelo paciente sai com `notes = null`; a ficha anterior, com as observações, continua na lista logo abaixo. `ai_used` é sempre `false` na ficha do paciente.
3. **Link na confirmação sem link criado.** O ciclo já cria o link que falta (`garantirLinkPortal`, limite por ciclo); a linha vale para os mesmos pacientes. Paciente sem data de nascimento não tem link e não recebe a linha.
4. **Momento da checagem.** A linha é decidida quando a mensagem entra na fila (o texto é montado nessa hora). Se o paciente preencher a ficha entre a fila e o envio, a linha ainda vai; aceitável. Por isso `/ficha` com a ficha em dia mostra "Sua ficha de saúde está em dia" e o botão "Atualizar mesmo assim" (abre o caminho de revisão). Com `ficha_saude` desligada ou clínica bloqueada, `/ficha` mostra "A ficha de saúde não está disponível agora" e "Voltar ao início".
5. **Seis meses.** Fuso da sessão do portal (`sessao.clinica.timezone`) e, no ciclo, o fuso das mensagens. Exatamente 6 meses ainda é `em_dia`; a partir do dia seguinte, `revisar`.
6. **Toque duplo.** O botão fica desabilitado durante o envio. No servidor, se a ficha mais recente do paciente for `source = 'paciente'`, criada há menos de 2 minutos e com as mesmas respostas, a rota responde ok sem gravar outra.
7. **Cadastro é "substituir" nos campos da lista.** O formulário vem preenchido; o que o paciente enviar substitui os campos editáveis, inclusive apagar e-mail, telefone, endereço ou carteirinha. "Particular" grava `insurance_plan_id = NULL` e limpa carteirinha e validade.
8. **Destaque.** Toda resposta "Sim" em pergunta Sim/Não fica destacada (o modelo padrão é escrito para que "Sim" seja o caso de atenção). Sem lista de perguntas especiais.

## 7. Segurança

- Toda leitura e gravação passa pela sessão do portal (`patientId` e `clinicId` da sessão, nunca do corpo).
- Isolamento testado: com sessão do paciente A, mandar `revisada_id` de B, `template_id` de outra clínica ou `insurance_plan_id` de outra clínica → 422 sem gravar nada.
- O cadastro aceita só os campos da lista do §2.3; campos extras no corpo são ignorados.
- Sem dados do paciente em URL ou no console.

## 8. Testes

- Regra `situacaoFicha` (sem ficha, 5 meses, 6 meses e 1 dia, virada de mês, fuso).
- Validação do corpo (cada campo, opções inválidas, `nada_mudou` com respostas diferentes, campos proibidos ignorados).
- Rota: sessão ausente 401, clínica bloqueada 403, `ficha_saude` desligada 403, isolamento (§7).
- Função SQL no `test:rls` (PGlite): grava os dois ou nenhum; não aceita anamnese de outro paciente.
- Ciclo: linha só na confirmação, só para `nova`/`revisar`, sem `{portal}` no modelo, falha da busca não derruba o ciclo.
- Roteiro de homologação com os caminhos do paciente novo, da revisão, do "Nada mudou" e do botão manual.

## 9. Deixado para quem construir

- Layout exato das telas do portal, seguindo os componentes e tokens do portal (petróleo/gengiva).
- Máscaras e componentes de telefone/CEP: reaproveitar `src/lib/mascaras.ts`.
- Nome do arquivo SQL e ordem das tarefas.
- Texto exato do selo e do destaque, dentro do tom do sistema.
