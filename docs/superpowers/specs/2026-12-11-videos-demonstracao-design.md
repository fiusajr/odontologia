# Vídeos de demonstração do Dental — design

Data: 2026-12-11 · Branch: `feat/videos-demonstracao`

## 1. Intenção

O dono quer vídeos curtos do sistema sendo usado no navegador, um por funcionalidade, para duas coisas:

1. **Vender**: mostrar a dentistas numa conversa e publicar no Instagram/redes. O objetivo de cada vídeo é
   o dentista **pedir uma demonstração**. Por isso a ênfase é nos **diferenciais** frente aos concorrentes.
2. **Ensinar**: servir também como um "manual de uso em vídeo" para quem já é cliente.

Um exemplo descartável ("Orçamento aprovado pelo celular") foi gravado e aprovado pelo dono em 2026-12-11:
voz, legendas e visual "ok"; ele pediu música de fundo e escolheu a trilha acústica leve (Wholesome).
O exemplo está em `scratchpad/video/gravar.mjs` da sessão e serve de referência do motor (seção 6).

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Duas séries, geradas pelo mesmo motor, a partir de roteiros em código dentro do repositório.
- Um comando refaz todos os vídeos (ou um só) com os dados da Clínica Demonstração, sempre iguais.
- Cada vídeo sai em duas versões: **deitado 1920×1080** (apresentação) e **em pé 1080×1920** (Reels/Stories).
- Texto na tela + voz gerada por IA em todos os vídeos + música de fundo.

**Não-objetivos**
- Publicar nas redes, legendar posts, criar página de "agende sua demonstração" (canais ainda não definidos).
- Embutir os vídeos na página /ajuda (fica para depois; ver 9).
- Mudar qualquer tela do sistema para "ficar bonito no vídeo".

**Anti-objetivos (seria fracasso mesmo funcionando)**
- Mostrar dado de paciente real. Só a Clínica Demonstração do `npm run demo`, no banco de homologação.
- Prometer o que o sistema não faz. Fala e legenda descrevem só o comportamento real. Onde houver
  encenação, o vídeo diz isso (aviso "cena demonstrativa").
- Depender de trabalho manual de edição para refazer um vídeo.
- Usar música ou marca de terceiros sem licença. Nada de logotipo ou visual do WhatsApp oficial.

## 3. Restrições

- **Nunca trocar de branch na pasta principal** `c:\Workspace\odontologia`. O trabalho acontece no worktree
  `c:\Workspace\odontologia-videos`.
- Gravar contra **servidor de produção local** (`next build` + `next start`), não `npm run dev`: em 2026-12-10
  o Turbopack em dev travou compilando e deixou 1.166 processos postcss órfãos (6,6 GB), derrubando a máquina.
- Banco: o `.env.local` aponta para a **homologação** (só dados fictícios). Os roteiros mexem somente na clínica
  demo; vídeos que alteram dados (ex.: assinar orçamento) exigem `npm run demo` antes. O runner cuida disso.
- Sem gastar OpenAI nem depender de WhatsApp conectado (abordagem A, seção 4).
- Windows (Git Bash/PowerShell). Vitest roda de `C:/` maiúsculo.
- Licença da música: Kevin MacLeod / incompetech.com, **CC BY 4.0**, exige crédito → linha pequena no cartão final:
  "Música: Wholesome — Kevin MacLeod (incompetech.com), CC BY 4.0".

## 4. Abordagens consideradas

| | Como | Troca |
|---|---|---|
| **A — Roteiros automáticos no repo, recursos de voz/IA/WhatsApp simulados** (**escolhida**) | Playwright grava cada roteiro; o reconhecimento de voz, a transcrição e a conversa do WhatsApp recebem respostas roteirizadas | Refaz sozinho, sem custo, sempre igual; essas cenas são encenação, com aviso |
| B — Mesma automação com serviços reais | OpenAI, Evolution e áudio de verdade | Autêntico, mas instável, com custo, e o Ok Dental nem funciona em navegador automático |
| C — Gravação manual + CapCut | OBS + edição | Liberdade total, mas cada atualização é retrabalho e o visual não fica uniforme |

O dono escolheu **A**, com aviso de **"cena demonstrativa"** nos vídeos que simulam voz, IA ou WhatsApp.

## 5. Conteúdo

### Série A — Diferenciais (30–50 s cada, fecha com "Peça uma demonstração")

| # | Vídeo | Mostra | Simulado? |
|---|---|---|---|
| A1 | Ok Dental | dentista "de luvas" abre o paciente e dita a evolução por voz; a evolução é salva | sim (reconhecimento de voz) |
| A2 | IA no prontuário | botão Gravar → anamnese/evolução escrita com termos de odontologia | sim (transcrição e estruturação) |
| A3 | Agente do WhatsApp | paciente marca consulta conversando; a consulta aparece na agenda | sim (conversa) |
| A4 | Portal do paciente | no celular: cuidados pós-consulta, ficha de saúde, avaliação, meu sorriso | não |
| A5 | Orçamento aprovado pelo celular | o exemplo já aprovado | não |
| A6 | Fluxo de atendimento | Chegou → Iniciar → Finalizar → Saída com pagamento e retorno | não |
| A7 | Cobrança automática + Receita Saúde/Carnê-Leão | cobrança Asaas, lembrete, livro-caixa | não |
| A8 | Indicadores | faltas, ticket médio, aprovação de orçamentos | não |

Ordem de produção: A5 (já existe, vira o primeiro roteiro real do motor) → A1 → A2 → A3 → A4 → A6 → A7 → A8.

**Escopo desta etapa (decisão do builder-check, chamada nossa):** o motor + os 8 vídeos da Série A. Cada vídeo
é um ponto de parada: o dono assiste e aprova antes do roteiro seguinte (como no exemplo). A Série B é a
próxima etapa, com plano próprio, reaproveitando o motor.

**A7 sem envio externo (chamada nossa):** Asaas, webhook e WhatsApp não funcionam no ambiente de gravação.
O preparo do vídeo (`scripts/videos/preparar.mjs`, depois do `npm run demo`) deixa prontos uma cobrança em aberto com lembrete enviado e um pagamento recebido
(com recibo Receita Saúde / livro-caixa); o vídeo mostra essas telas reais, sem criar cobrança ao vivo e sem
selo de cena demonstrativa. A mesma regra vale para qualquer ação de A6/A8 que dispararia envio externo:
mostrar o resultado já preparado, nunca disparar.

### Série B — Como usar (1–3 min cada, só deitado; versão em pé apenas para vídeos escolhidos como "dica")

Um vídeo por tarefa, seguindo os capítulos do manual (`src/content/ajuda/indice.ts`). Primeira leva, a
mais usada no dia a dia: primeiros passos/checklist, dados da clínica e profissionais, agenda (marcar,
remarcar, situação, bloqueios), cadastro de paciente, prontuário (anamnese, odontograma, tratamentos,
evoluções), orçamento (criar e enviar), mensagens automáticas, financeiro (receber, despesas, fluxo de caixa),
convênios (guias e lotes). Os demais capítulos depois, na mesma ordem do índice.

Série B fecha com um cartão mais neutro ("Dúvidas? Fale com o suporte" + contato), não com "Peça uma demonstração".

## 6. Como funciona (decidido)

Base: o motor do exemplo aprovado (palco HTML + iframes + CDP screencast + ffmpeg).

- **Palco**: página HTML servida pelo próprio Playwright (`page.route` em `localhost:3000/__palco`, mesma
  origem do app, para os iframes herdarem o login). Fundo petróleo (`#173B47`→`#0F2C36`), logo dente rosa,
  fontes Bricolage Grotesque (títulos) e Instrument Sans (texto). Dois "aparelhos": computador (iframe
  1280×720 com moldura) e celular (iframe 390×844 com moldura arredondada). O aparelho ativo fica aceso,
  o outro esmaecido. Cursor de seta no computador; toque rosa no celular; onda ao clicar.
- **Legenda**: caixa grande (44 px deitado, 52 px em pé), uma frase curta por cena, entra com animação.
- **Abertura**: cartão com título em duas linhas (segunda em rosa) + subtítulo.
- **Fechamento**: logo, "Dental", slogan, botão "Peça uma demonstração", **contato configurável**
  (hoje "[ contato a definir ]"), linha de crédito da música.
- **Aviso "cena demonstrativa"**: selo discreto fixo no canto durante as cenas simuladas de A1–A3.
- **Gravação**: CDP `Page.startScreencast` (JPEG q92) com o carimbo de tempo de cada quadro; montagem com
  ffmpeg (concat com durações → 30 fps, H.264 CRF 18, AAC 192k, `+faststart`). Não usar o `recordVideo`
  do Playwright (qualidade baixa).
- **Voz**: Microsoft Edge TTS (acesso **não oficial**, gratuito), voz **pt-BR-FranciscaNeural**, velocidade +5%.
  O dono foi informado de que esse acesso é licenciado para uso pessoal e **aceitou o risco** em 2026-12-11
  (alternativas recusadas: Azure Speech oficial com a mesma voz; voz da OpenAI). Deixar o gerador de voz
  isolado num módulo, para trocar por Azure sem mexer nos roteiros se um dia for preciso. Cada cena tem uma fala; a cena
  dura no mínimo a fala + 0,5 s. Áudios guardados em cache por texto (só regera o que mudou).
- **Música**: Wholesome (Kevin MacLeod), entra em 1,5 s, sai em 3 s; abaixa sozinha sob a voz
  (sidechaincompress threshold 0.02, ratio 6, attack 80, release 700) e fica ~12 dB abaixo da fala
  (volume 0,50 para esta trilha). Limitador no fim.
- **Versão em pé**: mesmo roteiro, outro layout (legenda em cima, computador em cima menor, celular embaixo).
  Gravada numa passada separada.
- **Simulações (abordagem A)**:
  - *Ok Dental*: `addInitScript` troca `window.SpeechRecognition`/`webkitSpeechRecognition` por uma classe
    falsa que entrega as frases do roteiro no tempo da cena (o app usa `getSpeechRecognition(window)`).
    Ativar o Ok Dental na clínica demo e no "computador" (localStorage) antes de gravar.
  - *IA*: Chromium com `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream` (microfone falso);
    `page.route` responde `/api/ia/transcrever` e as rotas de estruturação (`/api/ia/evolucao`,
    `/api/ia/anamnese`, `/api/ia/comando` se usada) com textos roteirizados, no mesmo formato da resposta real.
  - *WhatsApp*: a conversa é desenhada no celular do palco (bolhas genéricas, sem marca do WhatsApp), com as
    mensagens do roteiro; a consulta resultante é criada no banco da clínica demo com `source = 'whatsapp'`
    (como o agente faz) e a agenda do computador recarrega mostrando-a.
- **Organização no repo**: `scripts/videos/` (motor, palco, montagem, áudio) + `scripts/videos/roteiros/<id>.mjs`
  (um por vídeo: título, legendas, falas, passos, se altera dados). Comando `npm run videos [id...]`.
  Saída em `videos/` na raiz (no `.gitignore`): `videos/<id>-deitado.mp4`, `videos/<id>-em-pe.mp4`.
- **Configuração** em um arquivo só (`scripts/videos/config.mjs`): contato do cartão final, voz, trilha,
  volume da trilha, slogan.

## 7. Cálculos e testes

Partes puras do motor ganham testes Vitest: montagem da lista de quadros (durações, último quadro),
atraso das falas (nunca negativo — bug real do exemplo), filtro ffmpeg gerado, cache de áudio por texto.
A gravação em si é validada assistindo; o runner extrai quadros-chave para conferência rápida.

## 8. Fica a critério de quem implementar

- Texto exato de falas e legendas de cada vídeo (seguir o tom do exemplo: frase curta, benefício antes do recurso).
- Pacote Node para o Edge TTS (evitar Python) e `ffmpeg-static` como dependência de desenvolvimento.
- Como baixar e guardar a trilha (cache fora do git na primeira execução).
- Dados extras no `npm run demo` que um roteiro precise (ex.: paciente com portal ativo, cobrança em aberto).
- Zoom/enquadramento por cena na versão em pé, quando a tela do computador ficar pequena demais.

## 9. Pendências do dono

- Canal de contato do cartão final (hoje placeholder configurável).
- Nome e slogan definitivos ("Dental" / "Gestão odontológica com inteligência" é proposta).
- Onde hospedar a Série B para clientes (YouTube não listado, /ajuda, outro) — decidir depois.
