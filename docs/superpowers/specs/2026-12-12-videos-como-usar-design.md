# Vídeos "Como usar" (Série B) — design

Data: 2026-12-12 · Branch: `feat/videos-como-usar` · Continua `2026-12-11-videos-demonstracao-design.md`
(Série A), cujas restrições, voz, música e visual valem aqui, salvo o que este documento muda.

## 1. Intenção

Quem já é cliente aprende a usar o sistema vendo, sem depender de alguém explicar. O vídeo fica onde a
pessoa já procura resposta: o capítulo correspondente da Ajuda (`/ajuda`). O link também serve para o dono
mandar a um cliente pelo WhatsApp.

Quem assiste: dono da clínica (configuração), recepção (agenda, pacientes, cobrança) e dentistas
(prontuário). Muitos nunca usaram um sistema assim.

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- 14 vídeos, um por tarefa, de 1 a 3 minutos, só deitados (1920×1080).
- Vídeos hospedados no YouTube como **não listados** e exibidos no capítulo certo da Ajuda.
- Vídeo e texto do capítulo ensinam o mesmo caminho, com os mesmos nomes de botões e campos.

**Não-objetivos**
- Versão em pé, vídeos dos demais capítulos, página própria de vídeos, legendas em arquivo (SRT).
- Publicação automática no YouTube: o dono envia os arquivos na conta dele.
- Mudar telas do sistema por causa do vídeo.

**Anti-objetivos**
- Vídeo de vendas: aqui não se elogia o recurso, se mostra o passo.
- Vídeo que anda mais rápido do que a pessoa consegue acompanhar.
- Enviar algo de verdade (WhatsApp, Asaas, e-mail) ou mostrar dado de paciente real.
- Aparecer na Ajuda um vídeo quebrado, vazio ou "em breve".

## 3. Abordagens de exibição

| | Como | Troca |
|---|---|---|
| **1 — Ajuda + YouTube não listado** (**escolhida pelo dono em 2026-12-12**) | O capítulo mostra o vídeo do YouTube | Não pesa na VPS e gera link para enviar; depende de uma conta no YouTube |
| 2 — Só YouTube | O dono manda o link | Nada muda no sistema, mas o cliente não acha sozinho |
| 3 — Ajuda + arquivo no servidor | mp4 servido pela VPS | Sem YouTube, mas cerca de 200 MB (estimativa) e mais tráfego |

## 4. Conteúdo

| # | Vídeo | Capítulo (`slug`) | O que ensina |
|---|---|---|---|
| B1 | Primeiros passos | `checklist` | a ordem de implantação e o cartão "Primeiros passos" |
| B2 | Dados da clínica e profissionais | `clinica` | preencher os dados da clínica; cadastrar um dentista |
| B3 | Marcar uma consulta | `agenda` | clicar no horário, escolher paciente, profissional e duração, salvar |
| B4 | Confirmar, remarcar e mudar a situação | `agenda` | detalhes da consulta, Confirmar, Editar, selo da situação, desmarcar x excluir |
| B5 | Bloquear férias e feriados | `agenda` | Bloquear agenda, a faixa listrada, quem já tinha consulta |
| B6 | Cadastrar um paciente | `pacientes` | cadastro e onde completar os dados |
| B7 | Anamnese | `pacientes` | preencher a ficha de saúde na ficha do paciente |
| B8 | Odontograma e tratamentos | `pacientes` | lançar um tratamento no dente e acompanhar |
| B9 | Evoluções | `pacientes` | registrar o que foi feito |
| B10 | Criar e enviar um orçamento | `orcamentos` | criar, enviar, ver no funil |
| B11 | Mensagens automáticas | `config-mensagens` | conexão (explicada), horário de envio, ligar uma mensagem |
| B12 | Receber pagamentos | `financeiro` | lançar e receber, lista A receber |
| B13 | Despesas e fluxo de caixa | `financeiro` | lançar e pagar uma despesa, ler o fluxo |
| B14 | Guias e lotes de convênio | `convenios` | criar a guia, registrar a resposta, montar o lote |

Cada roteiro parte do capítulo do manual. Se a tela real divergir do texto, vale a tela: o roteiro segue a
tela e o capítulo é corrigido na mesma entrega.

**Sem envio externo:**
- B5 para na lista de pacientes com consulta no período; não envia aviso.
- B10 mostra o ponto de envio sem disparar mensagem.
- B11 mostra a tela de conexão e explica em voz e legenda a leitura do QR Code, sem conectar.

Os roteiros não usam IA nem voz simulada, então não levam o selo "Cena demonstrativa". O B9 ensina a
evolução digitada; a gravação por IA é só citada.

**Ordem de produção:** B3 primeiro, como modelo. Depois por bloco: B4–B5, B6–B9, B10–B11, B12–B14, B1–B2.
B1 e B2 ficam por último porque precisam de uma clínica com cara de nova (ver seção 5).

**Aprovação:** o dono aprova o B3 antes dos demais. Depois, aprova um bloco de cada vez.

## 5. Como é cada vídeo

- **Abertura curta** (cerca de 3 s): "Como marcar" / "uma consulta", com o nome do capítulo como subtítulo.
- **Uma ação por cena.** A narração diz o que fazer, depois a tela mostra. Pausa de cerca de 1 s no resultado.
- **Legenda = instrução**, com os nomes exatos da tela: "Clique em Nova consulta".
- **Caminho no alto da tela**, ao lado da marca: "Agenda › Nova consulta". Muda quando a tela muda.
- **Destaque:** contorno rosa no botão ou campo, antes do clique.
- **Zoom** nos formulários, para os campos ficarem legíveis num notebook.
- **Digitação visível**, letra por letra, nos campos que o vídeo ensina.
- **Espera de servidor** cortada com `semEspera`, como na Série A.
- **Música:** a mesma, mais baixa que na Série A.
- **Fechamento:** "Dúvidas?" / "Consulte a Ajuda, no menu do sistema", com o crédito da música. Sem botão
  "Peça uma demonstração". Se `contatoSuporte` estiver preenchido na configuração, ele aparece; vazio, a
  linha some. Assim a Série B não espera o dono definir o contato.
- **Dados:** Clínica Demonstração, com `npm run demo` antes de todo roteiro que altera dados. Para B1 e B2, o
  preparo deixa a clínica demo com o cartão "Primeiros passos" visível; o `npm run demo` seguinte restaura.
  Se o cartão não puder ser mostrado sem mexer fora da clínica demo, B1 mostra só o capítulo e as telas.

## 6. Motor (`scripts/videos/`)

- O roteiro ganha `serie: 'A' | 'B'` (padrão A) e `modos` (padrão os dois; Série B só `deitado`).
- `npm run videos` continua gravando tudo; `npm run videos -- --serie=B` grava só uma série. Pedir um modo que
  o roteiro não tem dá erro claro, não um resultado vazio.
- A série define fechamento e volume da música; os vídeos da Série A continuam iguais.
- Novos recursos de cena: caminho no alto, destaque de elemento e digitação visível.
- Saída: `videos/b3-marcar-consulta-deitado.mp4` e assim por diante.
- O comando também gera `videos/publicar-b.md`, com título e descrição de cada vídeo da Série B para copiar no
  YouTube. A descrição inclui o crédito da música (CC BY 4.0).

## 7. Ajuda (`/ajuda`)

- **Cadastro dos vídeos** em `src/content/ajuda/videos.ts`: `{ id, capitulo, titulo, duracao, youtubeId }`.
  Entra na lista só o vídeo já publicado; capítulo sem vídeo fica como hoje.
- **Onde aparece:** no alto do capítulo, logo abaixo do título, na ordem da lista.

```
14. Agenda
┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐
│          ▶           │ │          ▶           │ │          ▶           │
│ Marcar uma consulta  │ │ Confirmar, remarcar… │ │ Bloquear férias…     │
│ 1:40                 │ │ 2:05                 │ │ 1:50                 │
└──────────────────────┘ └──────────────────────┘ └──────────────────────┘
Para que serve
...
```

- **Ao clicar**, o vídeo abre ali mesmo, na largura do texto, e começa a tocar; dá para fechar e voltar aos
  cartões. Os cartões usam as cores do sistema, sem imagem do YouTube.
- **Nada do YouTube é carregado antes do clique** (página rápida e sem rastreio de quem só lê). O player usa
  `youtube-nocookie.com`.
- Abaixo do player, o link "Abrir no YouTube", para redes que bloqueiam o player e para compartilhar.
- **PDF do manual:** os cartões não saem na impressão.
- Celular: um cartão por linha. Teclado e leitor de tela: cartão é botão com o título do vídeo.

## 8. Publicação

1. Gravo o bloco e o dono aprova.
2. O dono envia ao YouTube como **não listado**, copiando título e descrição de `publicar-b.md`.
3. O dono passa os links; eles entram em `videos.ts`.
4. PR para a `develop`; merge e deploy com o dono. Sem SQL e sem variável nova.

O componente da Ajuda pode ir antes dos vídeos: com a lista vazia, nada muda na tela.

O YouTube não troca o arquivo de um vídeo publicado. Se uma tela mudar, é um vídeo novo, com link novo em
`videos.ts`.

## 9. Testes

- **Puras, Vitest:** séries e modos no plano de execução; fechamento e caminho no palco (com textos
  escapados); volume por série; texto de `publicar-b.md`.
- **Ajuda:** todo `capitulo` de `videos.ts` existe no índice; `youtubeId` tem formato válido e não se repete;
  capítulo sem vídeo não mostra nada; o iframe só existe depois do clique.
- **Vídeos:** conferência dos quadros por mim e aprovação do dono. Um vídeo da Série A é regravado para
  confirmar que nada mudou nele.

## 10. A critério de quem implementar

Texto das falas, enquadramento e zoom por cena, volume exato da música da Série B, dados extras no preparo e
aparência fina dos cartões, dentro dos tokens de cor do sistema.

## 11. Pendências do dono (não travam a gravação)

- Conta ou canal do YouTube onde os vídeos serão enviados.
- Contato de suporte, se quiser que apareça no fechamento.

Riscos já aceitos na Série A: a voz usa um acesso não oficial. Vídeo não listado pode ser visto por qualquer
pessoa com o link; por isso, só dados da Clínica Demonstração.
