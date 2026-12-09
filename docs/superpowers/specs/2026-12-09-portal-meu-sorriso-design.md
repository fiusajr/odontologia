# Portal do paciente — "Meu sorriso"

Data: 2026-12-09. Situação: aprovado pelo dono (conversa e prévia em HTML).

## Por que

Esta é a terceira entrega nova do portal: depois da ficha de saúde e da avaliação pós-consulta. O dono quer duas coisas:

- causar impacto ("brilho no olhar") na demonstração para a clínica;
- reduzir as ligações do paciente para a recepção perguntando o que ainda falta no tratamento.

O paciente passa a ver a própria boca desenhada, com cada dente pintado conforme o tratamento.

## O que muda

- A aba **Tratamento** do portal (`/p/<token>/tratamento`) passa a se chamar **Meu sorriso**.
  - O atalho do Início também troca de "Meu tratamento" para "Meu sorriso".
  - O endereço `/tratamento` continua o mesmo.
- O topo da aba ganha dois elementos, nesta ordem:
  1. **Progresso:** o texto "N de M procedimentos concluídos" e uma barra.
     - M conta os tratamentos do paciente, menos os cancelados. N conta os concluídos.
     - A barra tem um trecho de concluídos e, logo depois, um trecho de em andamento.
     - O progresso só aparece quando M > 0.
  2. **Odontograma**, com:
     - a arcada de cima: 18…11 | 21…28;
     - a arcada de baixo: 48…41 | 31…38;
     - uma legenda: Concluído / Em andamento / Previsto.
- A lista atual ("Falta fazer" / "Já feito") continua embaixo. Cada item com dente ganha " · dente 26" ou " · dentes 11 e 21".

## Regras do desenho

- **O desenho do dente** reutiliza a geometria do odontograma da clínica (`src/components/paciente/odontogramaFormas.ts`: `coroa`, `raizes`, `GENGIVA`, `LINHA_GENGIVA`, `tipoDoDente`, `ehSuperior`). O dente de baixo é espelhado, igual ao da clínica.
- **Uma cor por dente, sem faces.** As faces gravadas em `treatment_teeth.faces` são ignoradas no portal. Para escolher a cor, desconsidere os tratamentos cancelados do dente e use esta ordem:
  - algum tratamento em andamento → **Em andamento**;
  - senão, algum planejado → **Previsto**;
  - senão, todos concluídos → **Concluído**;
  - sem tratamento (ou só cancelados) → dente branco, sem cor.
- **Cores (tokens):**
  - Concluído: `success` (contorno) com fundo claro do mesmo tom.
  - Em andamento: `warning` com fundo claro.
  - Previsto: `petroleo-medio` com fundo `petroleo-100`.
  - Raiz, gengiva e contornos neutros: tokens `porcelana`, `linha-forte` e `gengiva`.
  - Nunca hex nem a paleta padrão do Tailwind.
- **Tocar num dente colorido** abre, abaixo do desenho:
  - o título "Dente 26 · Primeiro molar de cima, lado esquerdo";
  - a lista dos tratamentos daquele dente (sem cancelados), com o selo de situação: "Feito · dd/mm/aaaa", "Em andamento" ou "Falta".
  - Dente sem cor não é tocável.
  - Antes do primeiro toque aparece a dica "Toque num dente colorido para ver o que foi feito nele."
- **Nome do dente em português:**
  - **Tipo, pelo último dígito:**
    - 1 incisivo central;
    - 2 incisivo lateral;
    - 3 canino;
    - 4 primeiro pré-molar;
    - 5 segundo pré-molar;
    - 6 primeiro molar;
    - 7 segundo molar;
    - 8 dente do siso.
  - **"de cima"** nos quadrantes 1, 2, 5 e 6; **"de baixo"** nos quadrantes 3, 4, 7 e 8.
  - **"lado direito"** nos quadrantes 1, 4, 5 e 8; **"lado esquerdo"** nos quadrantes 2, 3, 6 e 7.
  - **Dente de leite:** "Dente de leite 54 · Primeiro molar de cima, lado direito". Na numeração de leite, 4 é o primeiro molar e 5 o segundo molar.
- **Dentes de leite** (51–55, 61–65, 71–75, 81–85) só aparecem quando há algum tratamento não cancelado num deles. Nesse caso, entra embaixo das arcadas permanentes um bloco "Dentes de leite" com:
  - em cima: 55…51 | 61…65;
  - embaixo: 85…81 | 71…75.
- **Números de dente fora da numeração FDI** (por exemplo 19 ou 99) são ignorados no desenho. Continuam na lista.
- **Procedimentos sem dente** (limpeza, clareamento) entram na contagem e na lista, mas não no desenho.
- **Paciente sem nenhum tratamento válido:** a boca aparece toda branca, com a frase "Seu plano de tratamento aparecerá aqui." no lugar da dica. Não há barra de progresso.
- **Acessibilidade:**
  - Cada dente tocável é um botão com `aria-label` no formato "Dente 26, primeiro molar de cima, lado esquerdo: em andamento".
  - O dente selecionado fica realçado.

## Dados

- **Nenhuma mudança no banco.** Não há SQL.
- `PortalDeps.tratamentos()` passa a trazer os dentes de cada tratamento (`treatment_teeth.tooth_number`), ainda filtrando por clínica e paciente com o service role.
  - `TratamentoPortal` ganha `dentes: number[]`, ordenados e sem repetição.
  - Valores e faces nunca saem do servidor para o portal.
- A tela continua sendo renderizada no servidor. Só o seletor de dente é um componente de cliente, e ele recebe os dados já prontos.

## Fora do escopo

- Faces, cárie, dente ausente e implante: o sistema não registra nada disso.
- Fotos e radiografias.
- Mudanças no odontograma da clínica.
- Novas configurações: o "Meu sorriso" vale para todas as clínicas que usam o portal.

## Ajuda e homologação

- **Ajuda:** em `src/content/ajuda/pacientes.md`, na parte do odontograma, entra uma frase dizendo que o paciente vê esse desenho no portal, na aba "Meu sorriso", sem valores.
- **Roteiro de homologação:** `docs/superpowers/specs/2026-12-09-portal-meu-sorriso-roteiro-homologacao.md`. Ele deve cobrir:
  - paciente sem tratamento;
  - dente com canal concluído mais coroa em andamento (sai laranja);
  - facetas em dois dentes num só tratamento;
  - procedimento sem dente;
  - criança com dente de leite;
  - tratamento cancelado (não aparece);
  - toque no dente e leitura do nome;
  - celular estreito (360 px).

## Abordagens consideradas

- **Escolhida:** um componente novo no portal que reaproveita a geometria do dente da clínica. O desenho fica igual ao que o dentista mostra na cadeira, e os dados vêm pelo service role, como o resto do portal.
- **Usar o `Odontograma.tsx` da clínica como está:** não dá, porque ele busca os dados com o login da equipe (cliente Supabase com RLS), e o paciente não tem esse login.
- **Ilustração nova da boca:** daria mais trabalho e ficaria diferente da ficha da clínica.
- **Aba separada "Meu sorriso":** descartada pelo dono. O tratamento ficaria em dois lugares e o rodapé passaria a ter 6 abas.

## Fica a cargo de quem implementar

- Nome e divisão dos componentes.
- Tamanho exato do dente. Precisa caber em 16 dentes por linha numa tela de 360 px; na prévia, cada dente tem cerca de 21 px.
- Texto exato do selo e da dica, desde que siga o que está acima.
