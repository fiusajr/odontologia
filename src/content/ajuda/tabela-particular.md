## Para que serve

A tabela particular é a lista de procedimentos da clínica com o valor cobrado de quem paga sem convênio. Ela alimenta o tratamento e o orçamento: ao escolher um procedimento da lista, o nome e o valor entram sozinhos, sem digitar de novo. Para os convênios, veja [Convênios e tabela](#config-convenios).

## Procedimentos que já vêm cadastrados

Toda clínica nova começa com 47 procedimentos, organizados em 9 categorias: **Clínico geral**, **Dentística**, **Endodontia**, **Periodontia**, **Cirurgia**, **Prótese**, **Implantodontia**, **Ortodontia** e **Odontopediatria**.

Eles vêm **só com o nome, sem valor**. Os preços são da sua clínica: você define cada um. Enquanto o valor não for definido, a lista mostra **valor não definido** ao lado do procedimento.

## Definir ou mudar um valor

1. Em **Configurações**, clique em **Tabela particular**.
2. Procure o procedimento (use **Buscar procedimento** para achar mais rápido). A lista é separada por categoria.
3. Digite o valor no campo do procedimento.
4. Saia do campo ou aperte **Enter**: o valor é salvo na hora.

Se apagar o valor e sair do campo, o procedimento volta a ficar como **valor não definido**. Se digitar algo que não é número, a tela avisa "Valor inválido. Digite só números, por exemplo 150,00 (máximo 99.999.999,99).". Valores com ponto de milhar são aceitos, com ou sem centavos: 1.500,00 e 1.500 valem mil e quinhentos reais.

Para mudar o nome, clique em **Renomear**, escreva o novo nome e clique em **Salvar**.

## Criar um procedimento

1. Clique em **Novo procedimento**.
2. Digite o **nome**, escolha a **categoria** e, se quiser, informe o **valor** (é opcional).
3. Clique em **Criar**.

## Desativar

Se a clínica deixou de fazer um procedimento, clique em **Desativar**. Ele sai da lista e não aparece mais na busca do tratamento e do orçamento, mas nada que já foi feito é alterado. Os desativados ficam guardados na seção **Desativados**, que fica recolhida: abra para ver e use **Reativar** para trazer de volta.

## Usar no tratamento e no orçamento

O campo do procedimento busca na tabela:

- no tratamento, em [Pacientes](#pacientes), aba **Tratamentos**, quando o convênio do paciente é **Particular**;
- no orçamento, em [Orçamentos](#orcamentos), aba **Orçamentos** da ficha, sempre (o orçamento não tem convênio).

Ao escolher um item da lista, o nome e o valor são preenchidos. Você ainda pode digitar um procedimento que não está na tabela, com o valor que quiser.

Se o item escolhido ainda está sem valor na tabela, o campo de valor fica vazio e aparece o aviso **valor não definido na tabela**. Digite o valor para poder salvar. No tratamento, o valor 0 é aceito. No orçamento, o valor precisa ser maior que zero: um item com procedimento e sem valor (ou com 0) impede de salvar, e a mensagem diz qual item está faltando. Itens totalmente em branco são ignorados.

## Quem pode mexer

Quem pode alterar as Configurações. Quem não tem essa permissão vê a tabela, mas não consegue mudar nada. Veja [Usuários e cargos](#usuarios).
