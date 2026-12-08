-- ============================================================
-- PORTAL DO PACIENTE: FICHA DE SAÚDE
-- Acrescenta: anamneses.source ('clinica' ou 'paciente') e anamneses.unchanged_from,
-- o evento 'ficha_enviada' em portal_events e a função portal_salvar_ficha, que atualiza
-- o cadastro (telefone, e-mail, endereço e convênio) e grava a anamnese do paciente numa
-- transação só. Anamneses que já existem ficam com source = 'clinica'.
-- A função é acessada só pelo servidor (service role).
-- Rode depois de supabase/2026-12-08-portal-cuidados.sql.
-- Idempotente: pode rodar mais de uma vez.
-- Rode primeiro na homologação e depois na produção, antes do deploy.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- ── Origem da anamnese ──────────────────────────────────────
-- 'clinica' = preenchida pela clínica (as que já existem); 'paciente' = enviada pelo portal.
-- unchanged_from = anamnese anterior que o paciente confirmou sem mudanças.

ALTER TABLE anamneses ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'clinica';
ALTER TABLE anamneses DROP CONSTRAINT IF EXISTS anamneses_source_check;
ALTER TABLE anamneses ADD CONSTRAINT anamneses_source_check CHECK (source IN ('clinica','paciente'));
ALTER TABLE anamneses ADD COLUMN IF NOT EXISTS unchanged_from UUID REFERENCES anamneses(id) ON DELETE SET NULL;
-- Garante a coluna ai_used (vem de supabase/2026-11-06-evolucao-por-voz.sql).
ALTER TABLE anamneses ADD COLUMN IF NOT EXISTS ai_used BOOLEAN NOT NULL DEFAULT FALSE;

-- ── Evento do portal: ficha enviada ─────────────────────────
ALTER TABLE portal_events DROP CONSTRAINT IF EXISTS portal_events_kind_check;
ALTER TABLE portal_events ADD CONSTRAINT portal_events_kind_check
  CHECK (kind IN ('acesso_ok','acesso_erro','travado','confirmou','remarcou','desmarcou','marcou','abriu_pagamento','ficha_enviada'));

-- ── Gravação atômica da ficha do paciente ───────────────────
-- Atualiza o cadastro (só telefone, e-mail, endereço e convênio) e grava a anamnese numa
-- transação só. Chamada pelo servidor (service role) com os dados já validados.
-- Qualquer conferência que falhe lança 'ficha_invalida'. Toque duplo: se a anamnese mais
-- recente do paciente é do portal, tem menos de 2 minutos e é igual, devolve o id dela.

CREATE OR REPLACE FUNCTION public.portal_salvar_ficha(
  p_clinic UUID, p_patient UUID, p_dados JSONB, p_template UUID,
  p_answers JSONB, p_notes TEXT, p_unchanged_from UUID
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_plano   UUID := NULLIF(p_dados->>'insurance_plan_id', '')::uuid;
  v_ultima  anamneses%ROWTYPE;
  v_id      UUID;
BEGIN
  IF p_clinic IS NULL OR p_patient IS NULL OR p_template IS NULL OR p_dados IS NULL THEN
    RAISE EXCEPTION 'ficha_invalida';
  END IF;

  -- Trava o paciente: dois envios ao mesmo tempo esperam um pelo outro.
  PERFORM 1 FROM patients WHERE id = p_patient AND clinic_id = p_clinic FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ficha_invalida'; END IF;

  IF NOT EXISTS (SELECT 1 FROM anamnesis_templates WHERE id = p_template AND clinic_id = p_clinic) THEN
    RAISE EXCEPTION 'ficha_invalida';
  END IF;
  IF v_plano IS NOT NULL AND NOT EXISTS (SELECT 1 FROM insurance_plans WHERE id = v_plano AND clinic_id = p_clinic) THEN
    RAISE EXCEPTION 'ficha_invalida';
  END IF;
  IF p_unchanged_from IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM anamneses WHERE id = p_unchanged_from AND clinic_id = p_clinic AND patient_id = p_patient
  ) THEN
    RAISE EXCEPTION 'ficha_invalida';
  END IF;

  UPDATE patients SET
    phone                      = NULLIF(p_dados->>'phone', ''),
    email                      = NULLIF(p_dados->>'email', ''),
    address                    = CASE WHEN jsonb_typeof(p_dados->'address') = 'object' THEN p_dados->'address' ELSE NULL END,
    insurance_plan_id          = v_plano,
    insurance_card             = NULLIF(p_dados->>'insurance_card', ''),
    insurance_card_valid_until = NULLIF(p_dados->>'insurance_card_valid_until', '')::date
  WHERE id = p_patient AND clinic_id = p_clinic;

  SELECT * INTO v_ultima FROM anamneses
   WHERE patient_id = p_patient AND clinic_id = p_clinic
   ORDER BY created_at DESC, id DESC LIMIT 1;
  IF FOUND AND v_ultima.source = 'paciente'
     AND v_ultima.created_at > now() - interval '2 minutes'
     AND v_ultima.template_id IS NOT DISTINCT FROM p_template
     AND v_ultima.answers = p_answers THEN
    RETURN v_ultima.id;
  END IF;

  INSERT INTO anamneses (clinic_id, patient_id, template_id, answers, notes, source, ai_used, unchanged_from)
  VALUES (p_clinic, p_patient, p_template, COALESCE(p_answers, '{}'::jsonb), p_notes, 'paciente', FALSE, p_unchanged_from)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.portal_salvar_ficha(UUID, UUID, JSONB, UUID, JSONB, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.portal_salvar_ficha(UUID, UUID, JSONB, UUID, JSONB, TEXT, UUID) TO service_role;

COMMIT;
