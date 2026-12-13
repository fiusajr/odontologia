## Para que serve

Conecta o WhatsApp da clínica ao sistema e liga as mensagens automáticas: confirmação e lembrete de consulta, retorno, aniversário, cobrança e orçamento. As conversas com os pacientes ficam em [Mensagens](#mensagens).

## Conectar o WhatsApp

Use o celular da clínica, com o WhatsApp que os pacientes já conhecem.

1. Em **Configurações**, clique em **Configurações de mensagens**.
2. Clique em **Conectar WhatsApp**. Aparece um QR Code.
3. No celular, abra o WhatsApp, vá em **Aparelhos conectados** → **Conectar um aparelho** e aponte a câmera para o QR Code.
4. Quando a conexão terminar, a tela mostra o WhatsApp como conectado.

Se o WhatsApp cair, aparece uma faixa vermelha "WhatsApp desconectado" no rodapé de todas as telas, com o link **Reconectar**. O **X** da faixa esconde o aviso até você fechar a aba do sistema no navegador.

![Configurações de mensagens](/ajuda/img/config-mensagens-conexao.png)

## Horário e limite de envio

Na mesma tela:

- **Horário de envio**: **Início** e **Fim** do período em que as mensagens automáticas podem sair (ex.: 08:00 às 20:00);
- **Limite diário**: máximo de mensagens enviadas por dia, de 1 a 1000.

Clique em **Salvar configurações**.

## Ligar as mensagens automáticas

1. No menu, clique em **Mensagens** e abra a aba **Automáticas**.
2. Cada cartão é um tipo de mensagem. Ligue a chave dos que a clínica quer usar:
   - **Confirmação de consulta**: pede ao paciente que confirme ou desmarque;
   - **Lembrete de consulta**: avisa pouco antes, só para consultas confirmadas;
   - **Retorno semestral**: lembra o paciente de voltar meses depois da última consulta;
   - **Aniversariantes**: felicitação no dia do aniversário;
   - **Inadimplentes** e **Lembrete de vencimento**: cobranças em atraso e a vencer;
   - **Lembrete de orçamento**: avisa que o orçamento ainda está disponível. **Envio de orçamento** não tem chave: é só o texto da mensagem que sai quando a clínica clica em **Enviar**;
   - **Cuidados após o procedimento**: mensagem com o link do portal quando a clínica envia os cuidados.
3. Ajuste quando a mensagem sai (ex.: **Horas antes**, **Dias antes do vencimento**) e o **Texto da mensagem**. Palavras entre chaves, como {paciente} e {hora}, são trocadas pelos dados de cada paciente; a **Prévia** mostra como fica.
4. Clique em **Salvar**. A chave liga e desliga na hora; o botão grava as mudanças no texto e nas horas.

![Mensagens automáticas](/ajuda/img/config-mensagens-automaticas.png)

## Avaliação após a consulta

Pede ao paciente uma nota de 1 a 5 depois da consulta. Toda nota, alta ou baixa, recebe o convite para avaliar a clínica no Google. Notas baixas também viram um aviso para a equipe entrar em contato.

1. Em **Mensagens**, aba **Automáticas**, ligue o cartão **Avaliação após a consulta**. Ele vem desligado.
2. Em **Link de avaliação do Google**, cole o link da clínica. No Perfil da Empresa no Google, toque em "Pedir avaliações" e copie o link. Ele precisa começar com https://. Sem o link, o paciente ainda dá a nota, mas não é convidado a ir ao Google.
3. Mantenha **{avaliacao}** no texto da mensagem. É onde entra o link pessoal da avaliação. Sem ele, o sistema não deixa salvar.
4. Clique em **Salvar**.

Como funciona:

- No dia seguinte a uma consulta concluída, o paciente recebe a mensagem no primeiro horário do **Horário de envio**. Só recebem pacientes com WhatsApp cadastrado.
- Cada paciente é convidado no máximo uma vez a cada 3 meses. Se ele já respondeu, ou já recebeu o pedido há menos de 3 meses, não recebe outro.
- O link vale por 7 dias. Cada link serve para uma única avaliação, e o paciente não precisa de senha.
- Todo paciente que responde é convidado a avaliar no Google, qualquer que seja a nota. Quem dá nota 4 ou 5 vê o botão **Avaliar no Google** logo depois da nota. Quem dá nota de 1 a 3 pode escrever o que aconteceu (a clínica vê o comentário) e depois vê o botão **Se quiser, avalie também no Google**.
- Enquanto o link vale, quem abre o link de novo depois de responder vê **Obrigado pela sua avaliação!** e o botão **Avaliar no Google**.

Para ver as respostas, abra **Relatórios** e clique em **Avaliações**:

- No alto, a **Nota média**, as **Respostas**, a **Taxa de resposta** e quantos **Foram ao Google** no mês, e quantas estão **Para retornar** (de qualquer mês). Use as setas para trocar o mês.
- O filtro **Para retornar** mostra todas as notas de 1 a 3 que ainda ninguém tratou, de qualquer mês, para nenhuma queixa ficar esquecida na virada do mês. **Todas** mostra tudo o que foi respondido no mês escolhido.
- Em cada avaliação para retornar, o botão **WhatsApp** abre a conversa com o paciente. Depois do contato, clique em **Marcar como resolvida**.
- Quem não pode ver Relatórios não vê a tela. Quem não pode editar pacientes vê as avaliações, mas não o botão **Marcar como resolvida**, e quem não pode ver pacientes não vê o botão **WhatsApp**.

## Dúvidas comuns

**O paciente respondeu "1" e a consulta não confirmou.** A confirmação só funciona com o WhatsApp conectado. Quando o paciente responde, a agenda mostra o ícone "Confirmada pelo WhatsApp" (veja [Agenda](#agenda)).

**O paciente não recebeu o pedido de avaliação.** Confira se o cartão está ligado, se o texto tem {avaliacao}, se o WhatsApp está conectado e se o paciente tem telefone. O pedido sai só no dia seguinte à consulta concluída (a consulta precisa estar como concluída na agenda) e no máximo uma vez a cada 3 meses por paciente.
