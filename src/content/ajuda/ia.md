## Para que serve

A inteligência artificial já vem incluída no plano da clínica, sem você cadastrar nada. Com ela você dita a evolução e a anamnese em vez de digitar, a IA organiza o texto, o comando de voz **Ok Dental** funciona, e o [agente do WhatsApp](#agente) consegue responder os pacientes.

Quem quiser, pode usar a própria chave da OpenAI no lugar (veja mais abaixo), mas isso é opcional.

## Quanto dá para usar

O plano inclui uma quantidade de uso de IA por mês. Em **Configurações**, na tela **IA incluída no plano**, uma barra mostra quanto já foi usado, por exemplo "42% usada · dá para cerca de 300 evoluções ditadas". O número de evoluções é só uma referência para você ter ideia do que ainda resta.

O que acontece conforme o uso sobe:

- **Aos 80%**: aparece uma faixa de aviso no sistema e o Dono recebe um e-mail.
- **Aos 100%**: gravar por voz e organizar com IA param até o dia 1º do mês seguinte. O Dono recebe outro e-mail. O [agente do WhatsApp](#agente) continua respondendo por mais um tempo.
- **Aos 110%**: o agente também para, e os áudios que os pacientes mandam pelo WhatsApp deixam de ser transcritos. Se um paciente escrever, ele recebe uma única resposta: "Recebemos sua mensagem, em breve alguém da clínica vai te responder." A conversa fica como não lida para a recepção atender. O Dono recebe o terceiro e-mail.

No dia 1º de cada mês o uso volta a zero e tudo volta a funcionar. Se precisar de mais antes disso, use a sua própria chave.

## Usar minha própria chave (opcional)

Com a sua chave, o uso não tem limite do plano. A cobrança é feita pela OpenAI, direto na conta da clínica.

1. Crie uma conta em platform.openai.com, cadastre um cartão e gere uma chave de API.
2. Em **Configurações**, clique em **Inteligência artificial**.
3. Abra o bloco **Usar minha própria chave da OpenAI (opcional)** e cole a chave em **Chave de API**.
4. Em **Modelo para organizar**, deixe **Econômico (padrão)** ou escolha **Mais caprichado** (melhor resultado, custa mais). Essa opção só aparece com a sua chave.
5. Clique em **Salvar**. A tela passa a mostrar "Conectado" com o final da chave.

![Inteligência artificial](/ajuda/img/ia.png)

Com a chave própria, a tela mostra o **Uso do mês** (minutos de áudio, evoluções e anamneses organizadas, respostas do agente e o **Custo estimado**). O valor real é o da fatura da OpenAI. Se a sua chave der problema, o sistema não troca sozinho para a IA do plano: ajuste a chave ou remova.

## Seus dados

A IA é fornecida pela OpenAI, que processa os áudios e textos enviados à IA em nome do Sistema Dental. O sistema não guarda os áudios: eles são transcritos e descartados.

## Dúvidas comuns

**Como trocar a chave?** Na mesma tela, cole a nova chave em **Trocar a chave (opcional)** e salve.

**Como voltar para a IA do plano?** Clique em **Remover** na chave própria. A clínica volta a usar a IA incluída no plano.

**Aparece "A IA não está incluída no seu plano".** O plano atual da clínica não tem IA incluída. Cadastre a sua chave da OpenAI ou fale com o suporte.

**Aparece "A IA incluída no plano acabou este mês".** Ela volta no dia 1º, ou cadastre a sua chave da OpenAI.
