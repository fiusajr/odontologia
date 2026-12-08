# Cuidados pós-procedimento: textos dos modelos iniciais

**RASCUNHO, precisa de revisão de um dentista antes de rodar o SQL na produção.**

Estes são os textos que `supabase/2026-12-08-portal-cuidados.sql` grava como corpo dos três
modelos iniciais (`seed_care_guides`). O texto entre as linhas `---` de cada modelo é copiado
igual no SQL: se o dentista mudar algo aqui, mude também lá (e no `schema.sql`).
Formato aceito: parágrafos, linhas começando com `- ` e `**negrito**`.

## Extração

Palavras-chave: extração, exodontia, exo. Sem exclusões.

---
**Sangramento**
- Morda a gaze por 30 minutos. Se ainda sangrar, troque por uma gaze limpa e morda por mais 30 minutos.
- Hoje, não cuspa, não faça bochecho e não use canudo, para não soltar o coágulo.

**Gelo**
- Nas primeiras 24 horas, ponha gelo enrolado num pano por fora do rosto, 15 minutos sim e 15 minutos não.

**Alimentação**
- Nos dois primeiros dias, coma alimentos frios ou mornos e pastosos. Evite comida quente, dura ou crocante e mastigue do outro lado.
- Não fume e não tome bebida alcoólica.

**Higiene**
- Escove os dentes normalmente, com cuidado perto do local da extração.

**Remédios**
- Tome só os remédios que o dentista receitou, do jeito que ele explicou.

**Procure a clínica** se tiver sangramento que não para, febre, inchaço que aumenta depois de 3 dias ou dor forte.
---

## Implante

Palavra-chave: implante. Exclusões: remoção de implante, explante.

---
**Sangramento**
- Um pouco de sangue na saliva é normal no primeiro dia. Se sangrar mais, morda uma gaze limpa por 30 minutos.
- Nas primeiras 24 horas, não cuspa e não faça bochecho com força.

**Gelo**
- Nas primeiras 48 horas, ponha gelo enrolado num pano por fora do rosto, 15 minutos sim e 15 minutos não. Um pouco de inchaço é normal.

**Alimentação**
- Na primeira semana, prefira alimentos frios ou mornos e macios, e não mastigue do lado do implante.
- Não fume e não tome bebida alcoólica: isso atrapalha a cicatrização.

**Higiene**
- Escove os dentes normalmente, com escova macia e bem devagar perto do implante.

**Remédios**
- Tome só os remédios que o dentista receitou, do jeito que ele explicou.

**Procure a clínica** se tiver sangramento que não para, febre, inchaço que aumenta depois de 3 dias ou dor forte.
---

## Clareamento

Palavra-chave: clareamento. Sem exclusões.

---
**Sensibilidade**
- É comum os dentes ficarem sensíveis ao frio e ao calor por alguns dias. Isso costuma passar sozinho.
- Use creme dental para dentes sensíveis, se o dentista indicou.

**Alimentação**
- Durante o clareamento e até 48 horas depois de cada sessão, evite o que mancha: café, chá preto, refrigerante de cola, vinho, açaí, beterraba, molho de tomate e shoyu.
- Se os dentes estiverem sensíveis, evite bebidas muito geladas ou muito quentes.
- Não fume: o cigarro mancha os dentes.

**Higiene**
- Escove os dentes depois das refeições e use fio dental todos os dias.
- Se usar moldeira em casa, use o gel só na quantidade e pelo tempo que o dentista explicou, e lave a moldeira depois.

**Remédios**
- Tome só os remédios que o dentista receitou, do jeito que ele explicou.

**Procure a clínica** se tiver dor forte, sensibilidade que não melhora ou gengiva machucada, inchada ou sangrando.
---
