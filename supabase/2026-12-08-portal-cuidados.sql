-- ============================================================
-- PORTAL DO PACIENTE: CUIDADOS PÓS-PROCEDIMENTO
-- Acrescenta: as tabelas care_guides (guias de cuidados da clínica) e patient_care_guides
-- (cuidados enviados a cada paciente, com cópia do texto), o tipo de mensagem 'care'
-- (message_settings e messages), a função seed_care_guides (modelos iniciais de Extração,
-- Implante e Clareamento), uma nova versão de seed_message_settings (modelo 'care' e os
-- guias na clínica nova), uma nova versão de excluir_paciente (cuidados enviados não
-- impedem a exclusão) e a função save_evolution_with_actions_v2 (devolve também os
-- tratamentos concluídos); save_evolution_with_actions passa a chamar a v2.
-- Nas clínicas que já existem: cria o modelo 'care' (ligado) e os três guias.
-- Tudo é acessado só pelo servidor (service role).
-- Rode depois de supabase/2026-12-07-bloqueios-agenda.sql.
-- Idempotente: pode rodar mais de uma vez.
-- Rode primeiro na homologação e depois na produção, antes do deploy.
-- ATENÇÃO: os textos dos guias são RASCUNHO. Na produção, só rode depois de um dentista
-- revisar docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- ── Guias de cuidados (um por procedimento, por clínica) ────
-- O título é único por clínica, sem contar maiúsculas e minúsculas. Tudo é acessado só
-- pelo servidor (service role): RLS ligada sem policies e sem permissão para anon/authenticated.

CREATE TABLE IF NOT EXISTS care_guides (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id      UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  titulo         TEXT NOT NULL,
  palavras_chave TEXT[] NOT NULL DEFAULT '{}',
  exclusoes      TEXT[] NOT NULL DEFAULT '{}',
  corpo          TEXT NOT NULL,
  ativo          BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS care_guides_titulo_uidx ON care_guides (clinic_id, lower(titulo));

ALTER TABLE care_guides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE care_guides FROM PUBLIC, anon, authenticated;

-- ── Cuidados enviados ao paciente ───────────────────────────
-- Título e corpo copiados no envio: o paciente vê o texto que recebeu, mesmo que a clínica
-- edite o guia depois. sent_by nulo = envio automático.

CREATE TABLE IF NOT EXISTS patient_care_guides (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id    UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  guide_id      UUID REFERENCES care_guides(id) ON DELETE SET NULL,
  treatment_ids UUID[] NOT NULL DEFAULT '{}',
  titulo        TEXT NOT NULL,
  corpo         TEXT NOT NULL,
  via           TEXT NOT NULL CHECK (via IN ('aviso','automatico','manual')),
  sent_by       UUID,
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS patient_care_guides_paciente_idx ON patient_care_guides (clinic_id, patient_id, sent_at DESC);

ALTER TABLE patient_care_guides ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE patient_care_guides FROM PUBLIC, anon, authenticated;

-- ── Modelos iniciais de cuidados (Extração, Implante e Clareamento) ──
-- Textos iguais aos de docs/superpowers/specs/2026-12-08-cuidados-textos-rascunho.md.
-- Não sobrescreve um guia que a clínica já tenha com o mesmo título.

CREATE OR REPLACE FUNCTION public.seed_care_guides(p_clinic UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  INSERT INTO care_guides (clinic_id, titulo, palavras_chave, exclusoes, corpo) VALUES
  (p_clinic, 'Extração', ARRAY['extração','exodontia','exo']::TEXT[], ARRAY[]::TEXT[], $txt$**Sangramento**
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

**Procure a clínica** se tiver sangramento que não para, febre, inchaço que aumenta depois de 3 dias ou dor forte.$txt$),
  (p_clinic, 'Implante', ARRAY['implante']::TEXT[], ARRAY['remoção de implante','explante']::TEXT[], $txt$**Sangramento**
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

**Procure a clínica** se tiver sangramento que não para, febre, inchaço que aumenta depois de 3 dias ou dor forte.$txt$),
  (p_clinic, 'Clareamento', ARRAY['clareamento']::TEXT[], ARRAY[]::TEXT[], $txt$**Sensibilidade**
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

**Procure a clínica** se tiver dor forte, sensibilidade que não melhora ou gengiva machucada, inchada ou sangrando.$txt$)
  ON CONFLICT DO NOTHING;
END;
$fn$;

REVOKE ALL ON FUNCTION public.seed_care_guides(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_care_guides(UUID) TO service_role;

-- ── Mensagem 'care' (cuidados com o link do portal) ─────────

ALTER TABLE message_settings DROP CONSTRAINT IF EXISTS message_settings_type_check;
ALTER TABLE message_settings ADD CONSTRAINT message_settings_type_check CHECK (type IN ('confirmation','reminder','recall','birthday','charge','payment_due','budget','budget_reminder','care'));
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_type_check;
ALTER TABLE messages ADD CONSTRAINT messages_type_check CHECK (type IN ('confirmation','reminder','recall','birthday','charge','payment_due','budget','budget_reminder','manual','auto_reply','incoming','agent','human','care'));

-- ── Modelos padrão: 'care' e os guias de cuidados (clínica nova) ──

CREATE OR REPLACE FUNCTION public.seed_message_settings(p_clinic UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  INSERT INTO message_settings (clinic_id, type, enabled, template, config) VALUES
  (p_clinic, 'confirmation', FALSE, 'Olá, {paciente}! Sua consulta na {clinica} está marcada para {data} às {hora} com {profissional}.

Responda *1* para confirmar ou *2* para desmarcar.

Veja, confirme ou remarque: {portal}', '{"offset_hours":24}'),
  (p_clinic, 'reminder', FALSE, 'Olá, {paciente}! Lembrete: sua consulta na {clinica} é hoje às {hora}. Até logo!

Veja, confirme ou remarque: {portal}', '{"offset_hours":2}'),
  (p_clinic, 'recall', FALSE, 'Olá, {paciente}! Já faz um tempo desde sua última visita à {clinica}. Que tal agendar sua revisão? É só responder esta mensagem.', '{"offset_months":6}'),
  (p_clinic, 'birthday', FALSE, 'Feliz aniversário, {paciente}! 🎉 A equipe da {clinica} deseja um dia muito especial para você.', '{}'),
  (p_clinic, 'charge', FALSE, 'Olá, {paciente}. Identificamos um pagamento de {valor} com vencimento em {vencimento} ainda em aberto na {clinica}. Se já pagou, desconsidere esta mensagem.

{link}', '{"offset_days":[1,7]}'),
  (p_clinic, 'payment_due', FALSE, 'Olá, {paciente}! Sua parcela de {valor} na {clinica} vence em {vencimento}. Pague por aqui: {link}', '{"offset_days":[3]}'),
  (p_clinic, 'budget', TRUE, 'Olá, {paciente}! Segue seu orçamento da {clinica}, no valor de {valor}. Para ver os detalhes e aprovar: {link}', '{}'),
  (p_clinic, 'budget_reminder', TRUE, 'Olá, {paciente}! Seu orçamento na {clinica} ainda está disponível até {vencimento}. Para ver e aprovar: {link}', '{"offset_days":[3,7]}'),
  (p_clinic, 'care', TRUE, 'Olá, {paciente}! Seguem os cuidados após seu procedimento na {clinica}: {portal}', '{}')
  ON CONFLICT (clinic_id, type) DO NOTHING;
  PERFORM public.seed_care_guides(p_clinic);
END;
$fn$;

-- Só o servidor/trigger chama; usuários logados não.
REVOKE ALL ON FUNCTION public.seed_message_settings(UUID) FROM PUBLIC, anon, authenticated;

-- Clínicas que já existem: modelo 'care' ligado e os três guias iniciais.
INSERT INTO message_settings (clinic_id, type, enabled, template, config)
SELECT id, 'care', true, 'Olá, {paciente}! Seguem os cuidados após seu procedimento na {clinica}: {portal}', '{}'
FROM clinics
ON CONFLICT (clinic_id, type) DO NOTHING;

-- Semeia só as clínicas que já existem, uma vez. Migrações futuras NÃO devem chamar
-- seed_care_guides para clínicas existentes: isso recriaria, ativo, o modelo que a clínica
-- renomeou ou desativou e renomeou (o ON CONFLICT só olha o título). Clínicas novas recebem
-- os guias pelo seed_message_settings.
DO $do$
BEGIN
  PERFORM public.seed_care_guides(id) FROM clinics;
END;
$do$;

-- ── Excluir paciente: cuidados enviados não são histórico ───
-- Mesma função de supabase/2026-12-04-portal-paciente.sql, com patient_care_guides fora da
-- checagem de "outros registros" (cai em cascata com o paciente).

CREATE OR REPLACE FUNCTION public.excluir_paciente(p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_clinic  UUID;
  v_nivel   TEXT;
  v_fk      RECORD;
  v_existe  BOOLEAN;
  v_tabelas TEXT[] := ARRAY[]::TEXT[];
BEGIN
  SELECT clinic_id INTO v_clinic FROM patients
   WHERE id = p_id AND clinic_id IN (SELECT public.user_clinic_ids())
   FOR UPDATE;
  IF v_clinic IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'nao_encontrado');
  END IF;
  -- Com cargos, só quem escreve em Pacientes. Sem cargos (produção antes dessa etapa),
  -- basta ser da clínica. Chamada dinâmica para a função existir nos dois bancos.
  IF to_regprocedure('public.nivel_efetivo(uuid,text)') IS NOT NULL THEN
    EXECUTE 'SELECT public.nivel_efetivo($1, $2)' INTO v_nivel USING v_clinic, 'pacientes';
    IF v_nivel IS DISTINCT FROM 'write' THEN
      RETURN jsonb_build_object('ok', false, 'motivo', 'sem_permissao');
    END IF;
  END IF;

  FOR v_fk IN
    SELECT n.nspname AS esquema, t.relname AS tabela, a.attname AS coluna
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
     WHERE c.contype = 'f' AND c.confrelid = 'public.patients'::regclass
       AND cardinality(c.conkey) = 1
       -- Link, eventos e cuidados enviados pelo portal não são histórico clínico: caem em
       -- cascata com o paciente (senão "Copiar link" num cadastro duplicado impediria excluí-lo).
       AND NOT (n.nspname = 'public' AND t.relname IN ('patient_portal_links', 'portal_events', 'patient_care_guides'))
     ORDER BY t.relname, a.attname
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM %I.%I WHERE %I = $1)', v_fk.esquema, v_fk.tabela, v_fk.coluna)
      INTO v_existe USING p_id;
    IF v_existe AND NOT (v_fk.tabela::TEXT = ANY (v_tabelas)) THEN
      v_tabelas := v_tabelas || v_fk.tabela::TEXT;
    END IF;
  END LOOP;
  -- Importação (Codental): import_links aponta para o paciente sem FK; apagar quebraria a reimportação.
  IF to_regclass('public.import_links') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM import_links WHERE clinic_id = v_clinic AND entity = 'paciente' AND target_id = p_id) THEN
      v_tabelas := v_tabelas || 'import_links'::TEXT;
    END IF;
  END IF;

  IF cardinality(v_tabelas) > 0 THEN
    SELECT array_agg(t ORDER BY t) INTO v_tabelas FROM unnest(v_tabelas) AS t;
    RETURN jsonb_build_object('ok', false, 'motivo', 'tem_historico', 'tabelas', to_jsonb(v_tabelas));
  END IF;
  DELETE FROM patients WHERE id = p_id;
  RETURN jsonb_build_object('ok', true);
END;
$fn$;
REVOKE ALL ON FUNCTION public.excluir_paciente(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.excluir_paciente(uuid) TO authenticated;

-- ── Salvar evolução e saber o que foi concluído (service role) ──
-- Mesmo corpo de save_evolution_with_actions, mas devolve
--   { "id": <evolução>, "concluidos": [<tratamentos que viraram completed nesta chamada>] }
-- (ação 'tratamento' com novo_status completed e 'tratamento_novo' criado já concluído).

CREATE OR REPLACE FUNCTION public.save_evolution_with_actions_v2(
  p_clinic_id UUID, p_patient_id UUID, p_appointment_id UUID, p_professional_id UUID,
  p_date DATE, p_description TEXT, p_images TEXT[], p_ai_used BOOLEAN, p_actions JSONB
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_action     JSONB;
  v_tipo       TEXT;
  v_new_status TEXT;
  v_cur_status TEXT;
  v_procedure  TEXT;
  v_budget     UUID;
  v_treatment  UUID;
  v_tooth      INTEGER;
  v_faces      TEXT[];
  v_evolution  UUID;
  v_concluidos UUID[] := ARRAY[]::UUID[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM patients WHERE id = p_patient_id AND clinic_id = p_clinic_id)
     OR (p_appointment_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM appointments
          WHERE id = p_appointment_id AND clinic_id = p_clinic_id AND patient_id = p_patient_id))
     OR (p_professional_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM professionals WHERE id = p_professional_id AND clinic_id = p_clinic_id))
  THEN
    RAISE EXCEPTION 'Paciente ou consulta inválidos';
  END IF;

  PERFORM set_config('app.budget_system', 'on', true);

  FOR v_action IN SELECT * FROM jsonb_array_elements(COALESCE(p_actions, '[]'::jsonb))
  LOOP
    v_tipo := v_action->>'tipo';

    IF v_tipo = 'item_orcamento' THEN
      v_new_status := v_action->>'novo_status';
      IF v_new_status IS NULL OR v_new_status NOT IN ('in_progress','completed') THEN
        RAISE EXCEPTION 'Ação inválida. Organize de novo.';
      END IF;

      SELECT bi.status, bi.procedure, bi.budget_id INTO v_cur_status, v_procedure, v_budget
      FROM budget_items bi
      JOIN budgets b ON b.id = bi.budget_id
      WHERE bi.id = (v_action->>'id')::uuid
        AND b.clinic_id = p_clinic_id
        AND b.patient_id = p_patient_id
        AND b.status = 'approved'
        AND bi.approved = TRUE
      FOR UPDATE OF bi, b;

      IF NOT FOUND OR NOT (
        (v_cur_status = 'pending' AND v_new_status IN ('in_progress','completed'))
        OR (v_cur_status = 'in_progress' AND v_new_status = 'completed')
      ) THEN
        RAISE EXCEPTION 'O item% já foi concluído ou mudou. Organize de novo.', COALESCE(' ' || v_procedure, '');
      END IF;

      UPDATE budget_items SET status = v_new_status WHERE id = (v_action->>'id')::uuid;

      IF NOT EXISTS (
        SELECT 1 FROM budget_items
        WHERE budget_id = v_budget AND approved = TRUE AND status <> 'completed'
      ) THEN
        UPDATE budgets SET status = 'completed', updated_at = NOW() WHERE id = v_budget;
      END IF;

    ELSIF v_tipo = 'tratamento' THEN
      v_new_status := v_action->>'novo_status';
      IF v_new_status IS NULL OR v_new_status NOT IN ('in_progress','completed') THEN
        RAISE EXCEPTION 'Ação inválida. Organize de novo.';
      END IF;

      SELECT status, procedure INTO v_cur_status, v_procedure
      FROM treatments
      WHERE id = (v_action->>'id')::uuid
        AND clinic_id = p_clinic_id
        AND patient_id = p_patient_id
      FOR UPDATE;

      IF NOT FOUND OR NOT (
        (v_cur_status = 'planned' AND v_new_status IN ('in_progress','completed'))
        OR (v_cur_status = 'in_progress' AND v_new_status = 'completed')
      ) THEN
        RAISE EXCEPTION 'O tratamento% já foi concluído ou mudou. Organize de novo.', COALESCE(' ' || v_procedure, '');
      END IF;

      UPDATE treatments SET status = v_new_status WHERE id = (v_action->>'id')::uuid;
      IF v_new_status = 'completed' THEN
        v_concluidos := v_concluidos || (v_action->>'id')::uuid;
      END IF;

    ELSIF v_tipo = 'tratamento_novo' THEN
      v_new_status := v_action->>'status';
      v_procedure  := NULLIF(btrim(COALESCE(v_action->>'procedimento', '')), '');
      IF v_new_status IS NULL OR v_new_status NOT IN ('completed','planned') OR v_procedure IS NULL THEN
        RAISE EXCEPTION 'Ação inválida. Organize de novo.';
      END IF;

      INSERT INTO treatments (clinic_id, patient_id, professional_id, procedure, value, date, status)
      VALUES (p_clinic_id, p_patient_id, p_professional_id, v_procedure, 0, p_date, v_new_status)
      RETURNING id INTO v_treatment;
      IF v_new_status = 'completed' THEN
        v_concluidos := v_concluidos || v_treatment;
      END IF;

      SELECT COALESCE(array_agg(f), '{}') INTO v_faces
      FROM jsonb_array_elements_text(COALESCE(v_action->'faces', '[]'::jsonb)) AS f;

      FOR v_tooth IN
        SELECT t::integer FROM jsonb_array_elements_text(COALESCE(v_action->'dentes', '[]'::jsonb)) AS t
      LOOP
        INSERT INTO treatment_teeth (treatment_id, tooth_number, faces)
        VALUES (v_treatment, v_tooth, v_faces);
      END LOOP;

    ELSE
      RAISE EXCEPTION 'Ação inválida. Organize de novo.';
    END IF;
  END LOOP;

  INSERT INTO evolutions (clinic_id, patient_id, appointment_id, professional_id, date, description, images, ai_used)
  VALUES (p_clinic_id, p_patient_id, p_appointment_id, p_professional_id, p_date, p_description,
          COALESCE(p_images, '{}'), COALESCE(p_ai_used, FALSE))
  RETURNING id INTO v_evolution;

  RETURN jsonb_build_object('id', v_evolution, 'concluidos', to_jsonb(v_concluidos));
END;
$fn$;

REVOKE ALL ON FUNCTION public.save_evolution_with_actions_v2(UUID, UUID, UUID, UUID, DATE, TEXT, TEXT[], BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_evolution_with_actions_v2(UUID, UUID, UUID, UUID, DATE, TEXT, TEXT[], BOOLEAN, JSONB) TO service_role;

-- A antiga vira capa da v2 (mesma assinatura e retorno UUID): o código de antes do deploy
-- continua funcionando depois que este SQL roda.

CREATE OR REPLACE FUNCTION public.save_evolution_with_actions(
  p_clinic_id UUID, p_patient_id UUID, p_appointment_id UUID, p_professional_id UUID,
  p_date DATE, p_description TEXT, p_images TEXT[], p_ai_used BOOLEAN, p_actions JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  RETURN (public.save_evolution_with_actions_v2(
    p_clinic_id, p_patient_id, p_appointment_id, p_professional_id,
    p_date, p_description, p_images, p_ai_used, p_actions
  )->>'id')::uuid;
END;
$fn$;

REVOKE ALL ON FUNCTION public.save_evolution_with_actions(UUID, UUID, UUID, UUID, DATE, TEXT, TEXT[], BOOLEAN, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_evolution_with_actions(UUID, UUID, UUID, UUID, DATE, TEXT, TEXT[], BOOLEAN, JSONB) TO service_role;

COMMIT;
