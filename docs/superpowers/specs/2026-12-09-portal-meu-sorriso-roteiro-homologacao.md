# Roteiro de homologação: "Meu sorriso" no portal do paciente

Para quem vai testar: siga na ordem. Marque cada item. Se algo não bater, pare e anote o que apareceu na tela. Use só dados de teste (pacientes inventados, telefone seu). Nunca use dados reais de clínica.

> **Nenhum SQL a rodar.** Esta entrega não mexe no banco. Basta o deploy do código. Não há ordem de "SQL antes do deploy" aqui.

Regras do recurso (para conferir mais adiante):
- A aba **Tratamento** do portal passou a se chamar **Meu sorriso**. O atalho do Início também. O endereço `/p/<token>/tratamento` continua o mesmo.
- No topo da aba: primeiro o texto **"N de M procedimentos concluídos"** com uma barra, depois o desenho da boca. M conta os tratamentos do paciente **menos os cancelados**; N conta os concluídos. A barra tem um trecho de concluídos e, logo depois, um de em andamento. Sem nenhum tratamento, não há progresso.
- O desenho tem a arcada de cima (18…11 | 21…28), a de baixo (48…41 | 31…38) e a legenda **Concluído / Em andamento / Previsto**.
- **Uma cor por dente**, sem faces. Tratamentos cancelados são ignorados. Em andamento ganha de tudo (**laranja**); senão, algum planejado (**Previsto**, azul-petróleo); senão, todos concluídos (**Concluído**, verde). Sem tratamento, o dente fica branco e não dá para tocar.
- Tocar num dente colorido mostra, abaixo do desenho, o título (por exemplo "Dente 26 · Primeiro molar de cima, lado esquerdo") e a lista dos tratamentos dele, com o selo **Feito · dd/mm/aaaa**, **Em andamento** ou **Falta**. Valores nunca aparecem.
- **Dentes de leite** (51–55, 61–65, 71–75, 81–85) só aparecem, num bloco **Dentes de leite** embaixo das arcadas, quando há tratamento não cancelado num deles.
- Procedimento **sem dente** entra na contagem e na lista, mas não no desenho. Na lista, item com dente ganha " · dente 26" ou " · dentes 11 e 21".

## 0. Antes de começar

- [ ] (Desenvolvedor) Na branch, rodar `npx vitest run`, `npx next typegen && npx tsc --noEmit`, `npm run build` e `npm run lint`. O lint não pode ter erro novo em relação à `develop`.
- [ ] Clínica de teste com o **portal ligado** (Configurações > Portal do paciente).
- [ ] Cinco pacientes de teste, todos com **data de nascimento** e telefone seu: **A** (sem tratamento), **B** (canal + coroa), **C** (facetas), **D** (limpeza, sem dente) e **E** (criança, dente de leite). O paciente **B** também serve para o teste do cancelado.
- [ ] Celular com navegador (ou o navegador do computador com a janela estreita, 360 px de largura).

## A. Preparar os tratamentos

Na ficha do paciente (**Pacientes > paciente > aba Tratamentos > Novo Tratamento**), em **Dentes e faces**, clicar nos dentes. Valor pode ser qualquer um.

- [ ] **Paciente A:** não criar nenhum tratamento.
- [ ] **Paciente B:** criar **Canal** no dente **26** com status **Concluído**, e **Coroa** no dente **26** com status **Em andamento**. Criar também **Restauração** no dente **36** com status **Planejado**.
- [ ] **Paciente C:** criar **Facetas** num **único** tratamento, com os dentes **11** e **21**, status **Planejado**.
- [ ] **Paciente D:** criar **Limpeza** **sem marcar nenhum dente**, status **Concluído**.
- [ ] **Paciente E:** criar **Restauração** no dente de leite **54** (visão **Decíduos**), status **Em andamento**.
- [ ] **Paciente B (cancelado):** criar **Clareamento** no dente **13** e deixar com status **Cancelado**.

## B. Atalho do Início e aba do rodapé

- [ ] Em **Pacientes > paciente B**, enviar o link do portal (**Enviar link do portal** ou **Copiar link**) e abrir no celular. Digitar a data de nascimento.
- [ ] No **Início**, o atalho se chama **Meu sorriso** (não "Meu tratamento"). Tocar nele abre a aba.
- [ ] No rodapé, a aba se chama **Meu sorriso**, continua com 5 abas, e fica destacada quando estamos nela.
- [ ] O endereço do navegador termina em `/tratamento` (não mudou).

## C. Paciente sem tratamento (A)

- [ ] Abrir o portal do paciente A, aba **Meu sorriso**. A boca aparece **toda branca**, com a frase **"Seu plano de tratamento aparecerá aqui."**.
- [ ] **Não** há texto de progresso nem barra.
- [ ] Tocar nos dentes não abre nada.

## D. Canal concluído + coroa em andamento (B)

- [ ] No topo aparece **"1 de 3 procedimentos concluídos"**: são três tratamentos válidos (canal, coroa e restauração), só o canal está concluído, e o clareamento cancelado **não** conta. A barra tem um trecho verde e, logo depois, um trecho laranja.
- [ ] O dente **26** sai **laranja** (Em andamento), porque tem um tratamento em andamento mesmo com o canal concluído.
- [ ] O dente **36** sai na cor de **Previsto** (azul-petróleo claro).
- [ ] A legenda mostra **Concluído**, **Em andamento** e **Previsto** com as mesmas cores do desenho.
- [ ] Não aparece nenhum valor em reais em lugar nenhum.

## E. Toque no dente e leitura do nome (B)

- [ ] Antes de tocar, aparece a dica **"Toque num dente colorido para ver o que foi feito nele."**.
- [ ] Tocar no **26**: o dente fica realçado e aparece **"Dente 26 · Primeiro molar de cima, lado esquerdo"**, com dois itens: **Canal** com o selo **Feito · dd/mm/aaaa** e **Coroa** com o selo **Em andamento**.
- [ ] Tocar no **36**: **"Dente 36 · Primeiro molar de baixo, lado esquerdo"**, com **Restauração** e o selo **Falta**.
- [ ] Tocar num dente **branco** (por exemplo o 46): nada acontece.
- [ ] O dente **13** (só tinha tratamento **cancelado**) está **branco** e não é tocável.
- [ ] Conferir a leitura dos nomes nos outros pacientes: **11** = "Incisivo central de cima, lado direito"; **21** = "Incisivo central de cima, lado esquerdo".
- [ ] (Opcional, com leitor de tela do celular) Cada dente tocável é lido como, por exemplo, "Dente 26, primeiro molar de cima, lado esquerdo: em andamento".

## F. Lista embaixo do desenho (B)

- [ ] A lista continua com as seções **Falta fazer** e **Já feito**.
- [ ] Os itens com dente trazem o sufixo: **Coroa · dente 26**, **Canal · dente 26**, **Restauração · dente 36**.
- [ ] O **Clareamento cancelado não aparece** na lista, nem no desenho, nem na contagem.

## G. Facetas em dois dentes num só tratamento (C)

- [ ] No portal do paciente C: os dentes **11** e **21** saem os dois na cor **Previsto**.
- [ ] O progresso mostra **"0 de 1 procedimentos concluídos"** (um tratamento só, mesmo com dois dentes) e a barra fica vazia.
- [ ] Na lista, o item aparece como **Facetas · dentes 11 e 21**.
- [ ] Tocar no 11 e no 21: os dois mostram **Facetas** com o selo **Falta**.

## H. Procedimento sem dente (D)

- [ ] No portal do paciente D: aparece **"1 de 1 procedimentos concluídos"** com a barra toda no trecho de concluídos.
- [ ] **Limpeza** aparece na lista (em **Já feito**) **sem** sufixo de dente.
- [ ] A boca fica **toda branca** (nenhum dente colorido) e a dica continua sendo "Toque num dente colorido para ver o que foi feito nele.", não a frase do plano vazio.

## I. Criança com dente de leite (E)

- [ ] No portal do paciente E aparece o bloco **Dentes de leite** embaixo das arcadas permanentes, com a fileira de cima (55…51 | 61…65) e a de baixo (85…81 | 71…75).
- [ ] O dente **54** sai laranja (Em andamento). Tocar nele: **"Dente de leite 54 · Primeiro molar de cima, lado direito"** com **Restauração** e o selo **Em andamento**.
- [ ] Nos pacientes **A**, **B**, **C** e **D**, o bloco **Dentes de leite** **não** aparece.
- [ ] (Opcional) Mudar a restauração do 54 do paciente E para **Cancelado**: o bloco **Dentes de leite** some do portal.

## J. Celular estreito (360 px)

- [ ] No celular (ou janela com 360 px de largura), abrir **Meu sorriso** do paciente B e do paciente E.
- [ ] As duas arcadas cabem na largura, **sem barra de rolagem horizontal**, com os 16 dentes por linha visíveis e inteiros.
- [ ] Dá para tocar nos dentes sem acertar o vizinho sem querer (se estiver apertado demais, anotar).
- [ ] O bloco **Dentes de leite** (paciente E) também cabe na largura.
- [ ] Texto de progresso, legenda e lista continuam legíveis, sem cortar.

## K. Verificações gerais

- [ ] Outras abas do portal (as outras do rodapé) continuam funcionando.
- [ ] Um paciente de **outra clínica** nunca mostra dentes ou tratamentos de pacientes desta.
- [ ] Com o portal da clínica **desligado**, o link mostra que o portal não está disponível, como antes.

## L. Produção (depois de a homologação passar)

- [ ] **Nenhum SQL a rodar**, nem na homologação nem na produção.
- [ ] Fazer o merge `develop` para `main` e esperar o deploy.
- [ ] Em produção, abrir o portal de um paciente da clínica piloto (com autorização) e conferir só o que não altera dados: nome **Meu sorriso** no atalho e na aba, e o desenho coerente com o odontograma da ficha dele.
- [ ] A recepção pode avisar os pacientes de que agora existe o **Meu sorriso** no portal.
