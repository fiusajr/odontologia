# Bloqueios de agenda: design

Data: 2026-12-07 · Branch: `feat/bloqueios-agenda` (a partir de `origin/develop`)

## Intenção

Uma cliente que veio do Codental usa lá os "compromissos" para tirar a agenda do ar em férias, ausências e eventos. O nosso sistema não tem nada parecido. Hoje o único jeito seria criar uma consulta falsa, que exige paciente e ainda dispararia lembrete de WhatsApp.

A ideia é oferecer o mesmo recurso e ir além do mercado em dois pontos:

1. **Fechar a clínica toda** de uma vez: feriado, recesso, reforma.
2. **Cuidar dos pacientes que já estavam marcados** no período. Nenhum sistema pesquisado faz isso. Ver Codental, [bloquear a agenda](https://intercom.help/codental/pt-BR/articles/8155797-como-bloquear-a-agenda-para-um-compromisso) e [compromisso recorrente](https://intercom.help/codental/pt-BR/articles/8156514-como-criar-um-compromisso-recorrente); Clínica nas Nuvens, [restrições](https://intercom.help/clinicanasnuvens/pt-BR/articles/14221744-como-criar-restricoes).

## Objetivos

- Bloquear um período (vários dias inteiros ou só algumas horas) de um profissional ou de **todos os profissionais**, com um motivo.
- Mostrar o bloqueio na agenda de um jeito que não se confunda com consulta, e permitir editar e excluir.
- Fazer o agente do WhatsApp, o portal do paciente e o retorno por voz pararem de oferecer horários no período.
- Ao bloquear, listar as consultas ativas afetadas e **avisar os pacientes pelo WhatsApp** com o link do portal para remarcar. A consulta continua marcada e ganha o selo "avisado, aguardando remarcação".

## Fora do escopo

- **Repetição.** Folgas fixas (almoço, "não atendo às sextas") continuam no horário de atendimento de cada profissional (`/configuracoes/profissionais`, campo `working_hours`).
- **Importar os compromissos do Codental.**
- **Sincronizar com Google Agenda ou Outlook.**
- **Cancelar consultas automaticamente.**
- **Mudar a taxa de ocupação dos relatórios** por causa dos bloqueios.

## O que não pode acontecer (anti-objetivos)

- Um bloqueio aparecer como consulta em relatório, indicador, financeiro, comissão, histórico do paciente ou lembrete.
- A mensagem ao paciente revelar o motivo da ausência. O motivo é interno.
- Um paciente avisado continuar recebendo o lembrete "confirme sua consulta" de uma data em que o dentista não estará.
- O agente ou o portal conseguirem gravar uma consulta dentro de um bloqueio por uma corrida entre o cálculo dos horários livres e a gravação.

## Abordagens consideradas

- **A) Tabela própria de bloqueios.** Escolhida pelo dono. Não mexe nas cerca de 30 consultas ao banco que leem `appointments`. Entra no carregador de ocupados ([repo.ts](../../../src/lib/agente/agendamento/repo.ts)) e vira evento de fundo no FullCalendar. Custo: a agenda passa a buscar consultas e bloqueios, e a faixa precisa de um clique próprio.
- **B) Consulta especial sem paciente** (o jeito do Codental). Descartada: cada um dos cerca de 30 pontos que leem `appointments` teria de aprender a ignorá-la, com risco de paciente fantasma em relatório ou lembrete. Também obrigaria a tornar `patient_id` opcional.
- **C) Exceções dentro de `working_hours`.** Descartada: não representa "todos os profissionais" e não gera nada clicável na agenda.

## Decisões do dono

- Pacientes afetados: **avisar e ajudar a remarcar** (opção 2). A consulta continua marcada até o paciente remarcar ou a recepção cancelar.
- O mesmo formulário tem a opção **"Todos os profissionais"**.
- Abordagem A.
- Sem portal ligado, o aviso é enviado mesmo assim, pedindo que o paciente responda a mensagem para remarcar.

## Design

### Dados

Nova tabela `agenda_blocks`:

| coluna | tipo | observação |
|---|---|---|
| id | uuid pk | |
| clinic_id | uuid not null → clinics | isolamento por clínica, como nas outras tabelas |
| professional_id | uuid null → professionals (on delete cascade) | **null = todos os profissionais** |
| start_time / end_time | timestamptz not null | `end_time > start_time` |
| all_day | boolean not null default false | só para exibição. Dia inteiro grava de 00:00 do primeiro dia até 00:00 do dia seguinte ao último, no fuso da clínica |
| reason | text not null check in (`ferias`,`ausencia`,`evento`,`outro`) | |
| notes | text null | observação interna |
| created_by | uuid null | usuário |
| created_at | timestamptz default now() | |

Em `appointments`, duas colunas novas: `block_id uuid null → agenda_blocks on delete set null` e `block_notified_at timestamptz null`. São preenchidas quando o paciente é avisado e servem de base para o selo e para suspender o lembrete.

SQL em `supabase/2026-12-07-bloqueios-agenda.sql`, com políticas iguais às de `appointments`. **O SQL roda em cada ambiente antes do deploy do código.**

### Efeito nos canais automáticos

- `createAgendaDeps().carregar` passa a ler também os bloqueios que cruzam a janela. Bloqueio com `professional_id` vira ocupado daquele profissional; bloqueio sem profissional vira ocupado de **cada** profissional. Com isso, `calcularHorarios` não muda, e WhatsApp, portal e voz passam a respeitar os bloqueios.
- As funções do banco que gravam consultas do agente, do portal e do comando de voz (`book_voice_appointment`, em `supabase/2026-12-03-comando-de-voz.sql`), e que hoje disparam `HORARIO_OCUPADO`, passam a considerar também os bloqueios, com o mesmo erro `HORARIO_OCUPADO`. A voz só oferece horários já calculados como livres, então a trava só pega a corrida, como nos outros canais.
- **Corrida com o próprio bloqueio:** salvar um bloqueio não precisa de trava extra. Uma consulta gravada no instante anterior ao bloqueio simplesmente aparece na lista de afetados. As funções de marcação continuam com a trava por profissional que já usam.

### Na agenda

- Novo botão **"Bloquear agenda"** ao lado de "Nova consulta", para quem tem `agenda` com nível `write`.
- Os bloqueios aparecem como eventos de fundo, em faixa listrada e acinzentada (usar os tokens de cor do layout), com o motivo escrito. Na visão com vários profissionais, o rótulo inclui o nome do profissional, ou "Clínica" quando o bloqueio vale para todos.
- Clicar na faixa abre um pequeno popover com motivo, período, observação e os botões **Editar** e **Excluir**.
- **Nova consulta** em cima de um bloqueio: o formulário mostra um aviso ("A Dra. X está bloqueada neste horário: Férias"), mas deixa salvar, para encaixes de urgência.

### Formulário "Bloquear agenda"

```
┌ Bloquear agenda ─────────────────────────────┐
│ Profissional  [Todos os profissionais ▾]     │
│ De [12/01/2027] até [26/01/2027] ☑ dia todo  │
│   (sem "dia todo": horários de início e fim) │
│ Motivo  [Férias ▾]   Obs: ________________   │
│                                              │
│ ⚠ 7 pacientes marcados neste período         │
│   ☑ 13/01 09:00  Maria S.                    │
│   ☑ 13/01 10:30  João P.   (sem WhatsApp)    │
│   Mensagem (editável):                       │
│   "Olá, {paciente}! {profissional} não       │
│    atenderá em {data_consulta}. Escolha um   │
│    novo horário: {portal}"                   │
│                                              │
│      [Cancelar]  [Bloquear e avisar 6]       │
└──────────────────────────────────────────────┘
```

- A lista de afetados é atualizada sempre que profissional, datas ou horas mudam, e mostra as consultas futuras com status ativo (nem `cancelled` nem `no_show`) que se sobrepõem ao período.
- Todos vêm marcados. Quem não pode receber mensagem (sem WhatsApp, recusou mensagens) aparece sem marcação e com o motivo. Para esses, um link `wa.me` ou "ligar" (`waMe` em `src/lib/portal/whatsapp.ts`).
- O texto é um modelo com variáveis, preenchido por paciente com o `renderTemplate`. O link `{portal}` vem de `garantirLinkPortal` e leva à página inicial do portal, onde o cartão da próxima consulta já tem "Remarcar".
- **Clínica sem portal** (desligado em `portal_config` ou fora do plano): o aviso é enviado do mesmo jeito. O modelo padrão troca o link por "Responda esta mensagem para combinarmos um novo horário". Se o agente do WhatsApp estiver ligado, ele remarca; se não, a resposta cai na caixa de mensagens da recepção. O selo e a pausa dos lembretes funcionam igual. *(Decisão do dono.)*
- **Envio:** grava o bloqueio primeiro e depois manda as mensagens uma a uma pelo mesmo caminho do envio manual (`sendManual`/`sendNow`, tipo `manual`, respeitando opt-out, conexão e limite diário). Ao terminar, mostra o resultado: "6 avisados, 1 falhou", com um botão para tentar de novo os que falharam. Só a consulta com envio bem-sucedido recebe `block_id` e `block_notified_at`.
- WhatsApp desconectado: o bloqueio é salvo e a lista fica para "avisar depois". O mesmo envio pode ser refeito pelo popover do bloqueio, em "Avisar pacientes pendentes".

### Consulta afetada

- **Selo** "Avisado: aguardando remarcação" no card e no popover, enquanto `block_notified_at` estiver preenchido e a consulta continuar ativa.
- **Lembretes automáticos** não são enviados para consultas com `block_notified_at` preenchido (filtro em `src/lib/messaging/cycleData.ts`).
- **Remarcação pelo portal:**
  - para consulta com `block_notified_at`, ignora o prazo mínimo `horas_minimas_alterar`, porque o paciente não teve culpa;
  - a janela de dias livres começa no dia seguinte ao fim do bloqueio e vai até `dias_a_frente` dias depois dele, para que a pessoa ache vaga mesmo em férias longas. A mudança vale só para a remarcação de consulta avisada; a marcação normal continua igual;
  - o profissional continua o mesmo, como na remarcação de hoje.

  A remarcação já cria uma consulta nova e substitui a antiga (`replaceId`), então o selo some sozinho.
- A recepção pode cancelar ou remarcar normalmente pela agenda.

### Editar e excluir

- **Editar** período ou profissional recalcula os afetados e oferece avisar só os novos, ou seja, os que ainda não têm `block_notified_at` deste bloqueio.
- **Excluir** pede confirmação. Se houver pacientes avisados, mostra "N pacientes foram avisados desta ausência" com a lista. Não manda mensagem automática.
- **Quando o aviso deixa de valer:** `block_id` **e** `block_notified_at` voltam a null, o selo some e os lembretes voltam, em três casos:
  - o bloqueio é excluído;
  - uma edição deixa a consulta fora do período;
  - a recepção muda o horário da consulta pela agenda.

  Isso fica no banco (gatilho em `appointments` quando mudam `start_time`, `end_time` ou `professional_id`, e limpeza nos fluxos de editar e excluir), para não depender de cada tela.

### Permissões

Criar, editar e excluir exige `agenda` com nível `write`. Ver os bloqueios exige `agenda` com nível `read`. Motivo e observação são visíveis para quem vê a agenda.

## Decisões minhas (o dono pode corrigir)

- Nome da tabela em inglês (`agenda_blocks`), como as demais.
- Motivos fixos: Férias, Ausência, Evento, Outro.
- Mensagem editável no próprio formulário, sem tela nova de configuração.
- Link para a página inicial do portal, sem link direto para uma consulta específica.
- Excluir bloqueio não avisa os pacientes.
- O envio respeita o limite diário. O que passar do limite fica como pendente.
- O aviso é desfeito, e os lembretes voltam, quando o bloqueio sai ou quando a consulta muda de horário ou deixa de estar no período.
- O comando de voz também é travado no banco, por coerência com os outros canais.
- A remarcação de consulta avisada procura vagas depois do fim do bloqueio, sempre com o mesmo profissional.
- Salvar bloqueio não ganha trava própria no banco.

## Para quem for implementar

- Formato exato do popover e das listras, dentro dos tokens do layout.
- Como buscar bloqueios na página da agenda: mesma janela de datas já usada para as consultas.
- Testes: `calcularHorarios` com bloqueio por profissional e com bloqueio de todos; cálculo dos afetados; filtro dos lembretes; prazo ignorado no portal; trava do banco.
- Atualizar a ajuda (`src/content/ajuda/agenda.md`).
