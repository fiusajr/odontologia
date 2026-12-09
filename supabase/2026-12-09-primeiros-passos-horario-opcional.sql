-- ============================================================
-- PRIMEIROS PASSOS: HORÁRIO OPCIONAL
-- O passo "Configure os horários de marcação online" passa a ser opcional: o cartão conclui
-- sem ele (como "Convide sua equipe"). Só troca a função primeiros_passos(); os dados não mudam.
-- Rode depois de supabase/2026-12-08-dados-iniciais.sql, primeiro na homologação e depois na
-- produção, antes do deploy. Pode rodar mais de uma vez.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- Situação de cada passo para o Dono ativo. NULL: quem chama não é Dono, ou o cartão já foi
-- dispensado ou concluído. whatsapp NULL: o plano não tem mensagens (não conta).
-- Quando os obrigatórios estão feitos (clínica, tabela, paciente e, se o plano tem mensagens,
-- WhatsApp; horário e equipe são opcionais), grava onboarding_completed_at e devolve NULL.
CREATE OR REPLACE FUNCTION public.primeiros_passos()
RETURNS JSONB
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_clinic UUID;
  v_ok     BOOLEAN;
  r        JSONB;
BEGIN
  SELECT cu.clinic_id INTO v_clinic
  FROM clinic_users cu
  JOIN clinic_roles ro ON ro.id = cu.role_id
  JOIN clinics c ON c.id = cu.clinic_id
  WHERE cu.user_id = auth.uid() AND cu.active AND ro.is_owner
    AND c.onboarding_dismissed_at IS NULL AND c.onboarding_completed_at IS NULL
  LIMIT 1;
  IF v_clinic IS NULL THEN RETURN NULL; END IF;

  SELECT jsonb_build_object(
    'clinica', coalesce(nullif(btrim(c.cnpj), ''), nullif(btrim(c.billing_document), '')) IS NOT NULL
               AND nullif(btrim(c.address), '') IS NOT NULL,
    'tabela', EXISTS (SELECT 1 FROM private_procedures pp
                      WHERE pp.clinic_id = c.id AND pp.active AND pp.value IS NOT NULL),
    'horario', EXISTS (SELECT 1 FROM professionals p
                       WHERE p.clinic_id = c.id AND p.working_hours IS NOT NULL
                         AND p.working_hours <> '{}'::jsonb AND p.working_hours <> 'null'::jsonb),
    'whatsapp', CASE WHEN NOT public.modulo_no_plano(c.id, 'mensagens') THEN NULL
                     ELSE EXISTS (SELECT 1 FROM whatsapp_connections w
                                  WHERE w.clinic_id = c.id AND w.status = 'connected') END,
    'paciente', EXISTS (SELECT 1 FROM patients pa WHERE pa.clinic_id = c.id),
    'equipe', (SELECT count(*) FROM clinic_users u WHERE u.clinic_id = c.id AND u.active) > 1
  ) INTO r
  FROM clinics c WHERE c.id = v_clinic;

  v_ok := (r->'clinica')::boolean AND (r->'tabela')::boolean
          AND (r->'paciente')::boolean AND COALESCE((r->'whatsapp')::boolean, true);
  IF v_ok THEN
    UPDATE clinics SET onboarding_completed_at = now() WHERE id = v_clinic;
    RETURN NULL;
  END IF;
  RETURN r;
END;
$fn$;
REVOKE ALL ON FUNCTION public.primeiros_passos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.primeiros_passos() TO authenticated;

COMMIT;
