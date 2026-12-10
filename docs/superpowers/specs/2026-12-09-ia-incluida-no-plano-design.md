# IA incluída no plano (franquia mensal + chave própria opcional) — design

Data: 2026-12-09 · Branch: `feat/ia-incluida` (worktree `C:\Workspace\odontologia-ia-incluida`)

## Por que

Hoje, para usar qualquer recurso de IA (evolução e anamnese por voz, agente do WhatsApp, transcrição de áudio do WhatsApp, comando de voz "Ok Dental"), a clínica precisa criar conta na OpenAI, cadastrar cartão internacional, comprar créditos em dólar e colar uma chave em Configurações → Inteligência artificial. Para um público leigo, que chega sozinho pelo site e pelo Instagram, isso é uma barreira de entrada: muitos nunca ligam a IA, que é o diferencial do sistema.

Levantamento de mercado (2026-12-09): nenhum concorrente odontológico (Codental, Simples Dental, Dental Office, Clinicorp) pede chave ao cliente; a IA vem no plano ou como adicional. No SaaS em geral o padrão é assinatura + franquia/créditos de IA. O custo real é baixo: uma evolução ditada custa menos de US$ 0,01 (≈ R$ 0,04); uma clínica típica gasta R$ 10–40/mês no modelo Econômico.

## Objetivos

- A IA funciona desde o primeiro dia (inclusive no teste), sem a clínica configurar nada.
- O custo para a plataforma fica limitado por uma franquia mensal em reais, definida por plano no Admin.
- Quem precisar de mais pode cadastrar a própria chave da OpenAI (como hoje), sem teto e sem consumir franquia.

## Não objetivos

- Pacote extra de créditos pago pelo Asaas (decisão do dono: em espera; depende do Asaas na produção).
- Franquia proporcional ao número de dentistas (decisão do dono: fixa por plano).
- Trocar de fornecedor de IA ou mudar modelos/prompts.

## Anti-objetivos (seria fracasso mesmo funcionando)

- Agente do WhatsApp parar de repente no meio do dia sem a clínica saber.
- Custo da plataforma sem teto por erro de contagem ou abuso.
- A clínica ver valores em reais/dólar de "custo de IA" e achar que está sendo cobrada à parte.
- Quebrar as clínicas que já usam chave própria.

## Abordagens consideradas

- **A. Manter só a chave do cliente.** Custo zero e sem risco, mas mantém a barreira; fora do padrão do mercado.
- **B. IA incluída com franquia, só chave da plataforma.** Remove a barreira, mas a clínica grande fica sem saída quando a franquia acaba.
- **C. Híbrido: B como padrão + chave própria opcional.** ← **escolhida pelo dono.** Remove a barreira, custo controlado, e a clínica grande tem saída sem nós construirmos cobrança.
- **D. IA como adicional pago.** Receita extra pequena (custo R$ 10–40) e recria a barreira, agora em preço.

## Decisões do dono

1. Abordagem C.
2. Quando a franquia acaba: aviso aos 80% e aos 100%, depois **bloqueio até o mês seguinte**, sugerindo cadastrar a chave própria. O **agente do WhatsApp** (respostas e transcrição de áudio do WhatsApp) tem **tolerância de ~10%** além da franquia antes de parar.
3. Pacote extra pago: em espera.
4. Franquia **fixa por plano**.

## Desenho

### Fonte da IA de cada clínica

`getAiForClinic` (src/lib/ia/conexao.ts) é o ponto único usado por todas as rotas de IA e pelo agente/webhook. Ele passa a decidir a fonte:

1. Clínica com chave própria cadastrada → usa a chave própria, com o modelo que ela escolheu (Econômico ou Mais caprichado). **Não consome franquia**, sem limite (como hoje).
2. Senão, clínica com franquia disponível → usa a **chave da plataforma** (variável de ambiente no servidor, ex. `OPENAI_API_KEY_PLATAFORMA`), **sempre no modelo Econômico**.
3. Senão → indisponível, com motivo distinguível: `franquia_esgotada` (mensagem: "A IA incluída no plano acabou este mês. Volta no dia 1º, ou cadastre sua chave da OpenAI em Configurações → Inteligência artificial") ou `sem_ia` (plano com franquia 0 e sem chave própria: mantém a mensagem atual de cadastrar a chave).

Sem a variável da chave da plataforma no ambiente, o sistema se comporta como hoje (só chave própria).

### Franquia

- Novo campo no plano: **franquia de IA em reais por mês** (centavos, inteiro ≥ 0, padrão 0). Editável no formulário de planos do Admin, ao lado de preço e dentistas.
- **Clínica sem plano** (ex.: Fundadora/teste): ver "Pontos em aberto".
- Clínica em teste recebe a franquia do plano escolhido.
- Clínica suspensa, cancelada ou somente leitura: sem IA (seguir a regra de situação já existente em `src/lib/plataforma/situacao`).
- Mês = mês civil em America/Sao_Paulo (já é o que `monthStartIso` usa).
- Consumo = soma do custo estimado das linhas de `ai_usage` do mês **feitas com a chave da plataforma**, convertido para reais por uma **cotação fixa** configurável (variável de ambiente, ex. `IA_COTACAO_DOLAR`, padrão a definir pelo dono; atualização manual). Linhas com falha também contam (a OpenAI cobra o áudio mesmo se a organização falhar) — seguir o que `summarizeUsage` já faz.
- `ai_usage` ganha a coluna **fonte** (`propria` | `plataforma`), gravada em `recordUsage`. Linhas antigas = `propria`.
- Verificação antes de cada chamada: usado < franquia (ou < 110% da franquia para `agente` e `transcricao_whatsapp`). Pode passar um pouco do limite por chamadas simultâneas ou pela última chamada — aceitável.
- O cálculo do consumo deve ser feito no banco (soma agregada), não listando todas as linhas do mês a cada chamada.

### Avisos

- Tela Configurações → Inteligência artificial: o quadro "Uso do mês" mostra, para clínica sem chave própria, **"IA incluída no plano: X% usada"** com barra e equivalentes aproximados ("dá para cerca de N evoluções ditadas"). Nunca mostra reais/dólares da franquia para a clínica. Com chave própria, mostra como hoje (custo estimado da conta dela).
- Aos 80%: aviso dentro do app (faixa/banner) para quem tem acesso a Configurações (além do e-mail, abaixo).
- Aos 100%: aviso dentro do app + mensagem clara nos botões de IA (gravar evolução, anamnese, comando) dizendo que acabou e como continuar (chave própria ou esperar o mês virar). O agente do WhatsApp, ao estourar a tolerância, passa a se comportar como hoje sem IA (não responde automaticamente) e o aviso diz isso.

### Chave própria

- A tela de IA deixa de exigir a chave: passa a explicar que a IA já vem incluída e oferece "Usar minha própria chave da OpenAI (opcional)" — sem limite de uso, cobrado pela OpenAI direto na clínica, libera o modelo "Mais caprichado".
- O seletor de modelo só aparece com chave própria.
- Remover a chave volta a clínica para a franquia.
- Clínicas que já têm chave continuam nela.

### Comando de voz

A preferência "comando de voz ligado" hoje fica na mesma linha da chave (`ai_connections.voice_commands`), e ligar exige chave. Precisa passar a funcionar sem chave própria (a preferência não pode depender de existir chave). Ligar exige IA disponível (chave própria ou franquia > 0).

### Admin

- Formulário de plano: campo "Franquia de IA (R$/mês)".
- Ficha da clínica no Admin: consumo de IA do mês na chave da plataforma (R$ e % da franquia), para o dono acompanhar o custo.

### Ajuda

Atualizar `src/content/ajuda/ia.md` (IA incluída, franquia, chave própria opcional) e `src/content/ajuda/agente.md` se citar a chave.

### Avisos por e-mail ao Dono (decisão do dono, após revisão)

- Clínica sem chave própria recebe e-mail no endereço do(s) Dono(s) em três marcos do mês: **80%**, **100%** (IA do consultório parou; agente segue na tolerância) e **110%** (agente do WhatsApp parou). Cada marco é enviado **uma única vez por mês por clínica** (registro do envio no banco).
- O texto diz o que parou, quando volta (dia 1º) e como continuar já (cadastrar a chave própria), com link para Configurações → Inteligência artificial.
- O app hoje não envia e-mail próprio (só o Supabase Auth, via SMTP do Resend). A implementação adiciona envio pela API do Resend com remetente da plataforma; a chave vai em variável de ambiente.
- O disparo acontece na própria chamada de IA que cruza o marco (sem depender de rotina agendada); falha no envio só gera log e tenta de novo na próxima chamada.

### Agente do WhatsApp sem IA (decisão do dono, após revisão)

Quando a IA para por franquia (passou dos 110%), o agente **responde ao paciente uma única vez por conversa**: "Recebemos sua mensagem, em breve alguém da clínica vai te responder." e marca a conversa como não lida para a equipe (como hoje). Não repete a frase a cada mensagem do mesmo paciente no mesmo período. Vale só para o motivo `franquia_esgotada` (o caso "sem chave/sem franquia" continua como hoje).

### Termos e LGPD (decisão do dono, após revisão)

Sem bloqueio de uso: a IA da plataforma liga para todas as clínicas (novas e existentes). Os termos de uso e a política de privacidade são atualizados citando a OpenAI como suboperadora, e o sistema mostra um aviso informativo (uma vez, dispensável) ao Dono explicando que a IA está incluída e é fornecida pela OpenAI, com link para os termos. Confirmar o texto com quem cuida do jurídico.

## Decisões do construtor (chamadas do Claude, a conferir)

- **Plano Fundadora** é um plano comum: as clínicas nele usam a franquia que o dono definir nesse plano no Admin (padrão 0 = sem IA incluída até o dono definir). **Clínica sem plano** (`plan_id` nulo, caso raro): franquia 0.
- **Chave própria com erro** (recusada, sem crédito, cartão vencido): **não** cai para a franquia. A clínica vê a mensagem de chave recusada (como hoje) com a dica de remover a chave para voltar à IA incluída. Assim "tem chave própria" sempre significa "nunca usa a franquia".
- A preferência do comando de voz sai de `ai_connections` (remover a chave apaga a linha) para um lugar que não dependa da chave.
- Em `api/agente/config`, "IA conectada" passa a significar "IA disponível" (chave própria ou franquia).
- Consumo do mês via função SQL de soma, usada pelas rotas e pelo banner.
- Valores provisórios: cotação do dólar padrão (ex. 6,00) e o custo médio usado para "cerca de N evoluções".

## Pendências do dono antes da produção

- Chave da plataforma num projeto próprio da OpenAI, com limite de gasto mensal.
- Chave da API do Resend para o app (remetente do domínio sistemadental.com.br).
- Termo de processamento de dados da OpenAI aceito; termos/política atualizados.
- Franquia de cada plano (inclusive Fundadora) e cotação definidas no Admin/ambiente.
