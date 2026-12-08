-- ============================================================
-- BLOQUEIOS DA AGENDA
-- Acrescenta: tabela agenda_blocks (férias, ausências, eventos: de um profissional ou da
-- clínica toda), as colunas appointments.block_id e block_notified_at (aviso ao paciente,
-- com índice em block_id), a coluna agenda_blocks.notifying_until (trava do envio de avisos),
-- a função horario_bloqueado, uma nova versão de book_whatsapp_appointment e de
-- book_voice_appointment (horário bloqueado conta como HORARIO_OCUPADO), os gatilhos que
-- limpam o aviso quando ele deixa de valer, gatilhos de validação do bloqueio e as policies
-- (módulo agenda).
-- Rode depois de supabase/2026-12-04-portal-paciente.sql.
-- Idempotente: pode rodar mais de uma vez.
-- Rode primeiro na homologação e depois na produção, antes do deploy.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- ── Bloqueios da agenda ─────────────────────────────────────
-- Período em que um profissional (ou a clínica toda, professional_id nulo) não atende:
-- férias, ausência, evento ou outro. Dia inteiro = 00:00 do primeiro dia até 00:00 do dia
-- seguinte ao último, no fuso da clínica (quem grava calcula). O motivo é interno.

CREATE TABLE IF NOT EXISTS agenda_blocks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  professional_id UUID REFERENCES professionals(id) ON DELETE CASCADE,
  start_time      TIMESTAMPTZ NOT NULL,
  end_time        TIMESTAMPTZ NOT NULL,
  all_day         BOOLEAN NOT NULL DEFAULT FALSE,
  reason          TEXT NOT NULL CHECK (reason IN ('ferias','ausencia','evento','outro')),
  notes           TEXT,
  created_by      UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS agenda_blocks_clinic_period_idx
  ON agenda_blocks (clinic_id, start_time, end_time);

ALTER TABLE agenda_blocks ENABLE ROW LEVEL SECURITY;

-- Trava do envio de avisos: enquanto estiver no futuro, outro envio para o mesmo bloqueio
-- é recusado (evita mensagens duplicadas com dois cliques ou duas abas).
ALTER TABLE agenda_blocks ADD COLUMN IF NOT EXISTS notifying_until TIMESTAMPTZ;

-- Aviso ao paciente: a consulta que caiu num bloqueio guarda qual e quando o paciente foi avisado.
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES agenda_blocks(id) ON DELETE SET NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS block_notified_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS appointments_block_id_idx ON appointments (block_id) WHERE block_id IS NOT NULL;

-- O profissional do bloqueio tem de ser da mesma clínica.
-- SECURITY DEFINER: precisa enxergar profissionais de outra clínica para recusá-los.
CREATE OR REPLACE FUNCTION public.validar_bloqueio_agenda()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF NEW.professional_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM professionals WHERE id = NEW.professional_id AND clinic_id = NEW.clinic_id
  ) THEN
    RAISE EXCEPTION 'bloqueio_profissional_de_outra_clinica';
  END IF;
  RETURN NEW;
END;
$fn$;
-- Só o gatilho usa.
REVOKE ALL ON FUNCTION public.validar_bloqueio_agenda() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS agenda_blocks_validar ON agenda_blocks;
CREATE TRIGGER agenda_blocks_validar
  BEFORE INSERT OR UPDATE OF professional_id, clinic_id ON agenda_blocks
  FOR EACH ROW EXECUTE FUNCTION public.validar_bloqueio_agenda();

-- Bloqueio não muda de clínica.
CREATE OR REPLACE FUNCTION public.impedir_troca_clinica_bloqueio()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $fn$
BEGIN
  RAISE EXCEPTION 'bloqueio_clinica_fixa';
END;
$fn$;
-- Só o gatilho usa.
REVOKE ALL ON FUNCTION public.impedir_troca_clinica_bloqueio() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS agenda_blocks_clinica_fixa ON agenda_blocks;
CREATE TRIGGER agenda_blocks_clinica_fixa
  BEFORE UPDATE OF clinic_id ON agenda_blocks
  FOR EACH ROW WHEN (NEW.clinic_id IS DISTINCT FROM OLD.clinic_id)
  EXECUTE FUNCTION public.impedir_troca_clinica_bloqueio();

-- Há bloqueio da clínica toda ou do profissional que encosta no intervalo?
CREATE OR REPLACE FUNCTION public.horario_bloqueado(p_clinic UUID, p_professional UUID, p_start TIMESTAMPTZ, p_end TIMESTAMPTZ)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM agenda_blocks b
    WHERE b.clinic_id = p_clinic
      AND (b.professional_id IS NULL OR b.professional_id = p_professional)
      AND b.start_time < p_end AND b.end_time > p_start
  );
$fn$;
REVOKE ALL ON FUNCTION public.horario_bloqueado(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.horario_bloqueado(UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;

-- ── Marcar pelo WhatsApp, portal ou voz: horário bloqueado conta como ocupado ──
-- Mesmas funções de 2026-12-04-portal-paciente.sql e 2026-12-03-comando-de-voz.sql,
-- com horario_bloqueado dentro do IF que dispara HORARIO_OCUPADO.

CREATE OR REPLACE FUNCTION public.book_whatsapp_appointment(
  p_clinic_id UUID, p_patient_id UUID, p_professional_id UUID,
  p_start TIMESTAMPTZ, p_end TIMESTAMPTZ, p_procedure TEXT,
  p_replace_id UUID DEFAULT NULL,
  p_source TEXT DEFAULT 'whatsapp'
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_id UUID;
  v_source TEXT := p_source;
BEGIN
  -- Marcação nova pelo portal: trava por paciente antes da trava por profissional (sempre nessa
  -- ordem, para não haver espera cruzada) e garante uma só consulta futura marcada pelo portal.
  IF p_source = 'portal' AND p_replace_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(p_patient_id::text));
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(p_professional_id::text));

  IF p_source IS NULL OR p_source NOT IN ('whatsapp','portal')
     OR p_start IS NULL OR p_end IS NULL OR p_end <= p_start
     OR NOT EXISTS (SELECT 1 FROM professionals WHERE id = p_professional_id AND clinic_id = p_clinic_id)
     OR NOT EXISTS (SELECT 1 FROM patients WHERE id = p_patient_id AND clinic_id = p_clinic_id)
     OR (p_replace_id IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM appointments
          WHERE id = p_replace_id AND clinic_id = p_clinic_id AND patient_id = p_patient_id
            AND status IN ('scheduled','confirmed')))
  THEN
    RAISE EXCEPTION 'CONSULTA_INVALIDA';
  END IF;

  IF p_source = 'portal' AND p_replace_id IS NULL AND EXISTS (
    SELECT 1 FROM appointments
    WHERE clinic_id = p_clinic_id AND patient_id = p_patient_id AND source = 'portal'
      AND status IN ('scheduled','confirmed') AND start_time > now()
  ) THEN
    RAISE EXCEPTION 'LIMITE_PORTAL';
  END IF;

  IF EXISTS (
    SELECT 1 FROM appointments
    WHERE clinic_id = p_clinic_id
      AND professional_id = p_professional_id
      AND status NOT IN ('cancelled','no_show')
      AND (p_replace_id IS NULL OR id <> p_replace_id)
      AND start_time < p_end AND end_time > p_start
  ) OR public.horario_bloqueado(p_clinic_id, p_professional_id, p_start, p_end) THEN
    RAISE EXCEPTION 'HORARIO_OCUPADO';
  END IF;

  IF p_replace_id IS NOT NULL THEN
    SELECT source INTO v_source FROM appointments WHERE id = p_replace_id;
  END IF;

  INSERT INTO appointments (clinic_id, patient_id, professional_id, start_time, end_time, status, procedure, source)
  VALUES (p_clinic_id, p_patient_id, p_professional_id, p_start, p_end, 'scheduled', p_procedure, v_source)
  RETURNING id INTO v_id;

  IF p_replace_id IS NOT NULL THEN
    UPDATE appointments SET status = 'cancelled', cancelled_by = 'patient'
    WHERE id = p_replace_id AND clinic_id = p_clinic_id AND patient_id = p_patient_id
      AND status IN ('scheduled','confirmed');
    IF NOT FOUND THEN
      RAISE EXCEPTION 'CONSULTA_INVALIDA';
    END IF;
  END IF;

  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.book_whatsapp_appointment(UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_whatsapp_appointment(UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT, UUID, TEXT) TO service_role;

CREATE OR REPLACE FUNCTION public.book_voice_appointment(
  p_clinic_id UUID, p_patient_id UUID, p_professional_id UUID,
  p_start TIMESTAMPTZ, p_end TIMESTAMPTZ, p_notes TEXT
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_id UUID;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_professional_id::text));

  IF p_start IS NULL OR p_end IS NULL OR p_end <= p_start
     OR NOT EXISTS (SELECT 1 FROM professionals WHERE id = p_professional_id AND clinic_id = p_clinic_id)
     OR NOT EXISTS (SELECT 1 FROM patients WHERE id = p_patient_id AND clinic_id = p_clinic_id)
  THEN
    RAISE EXCEPTION 'CONSULTA_INVALIDA';
  END IF;

  IF EXISTS (
    SELECT 1 FROM appointments
    WHERE clinic_id = p_clinic_id
      AND professional_id = p_professional_id
      AND status NOT IN ('cancelled','no_show')
      AND start_time < p_end AND end_time > p_start
  ) OR public.horario_bloqueado(p_clinic_id, p_professional_id, p_start, p_end) THEN
    RAISE EXCEPTION 'HORARIO_OCUPADO';
  END IF;

  INSERT INTO appointments (clinic_id, patient_id, professional_id, start_time, end_time, status, procedure, notes, source)
  VALUES (p_clinic_id, p_patient_id, p_professional_id, p_start, p_end, 'scheduled', NULL, p_notes, 'voz')
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.book_voice_appointment(UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_voice_appointment(UUID, UUID, UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO service_role;

-- ── O aviso some quando deixa de valer ──────────────────────
-- Consulta remarcada (horário ou profissional): zera block_id e block_notified_at.
CREATE OR REPLACE FUNCTION public.limpar_aviso_bloqueio_consulta()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $fn$
BEGIN
  IF (NEW.start_time IS DISTINCT FROM OLD.start_time
      OR NEW.end_time IS DISTINCT FROM OLD.end_time
      OR NEW.professional_id IS DISTINCT FROM OLD.professional_id)
     AND (NEW.block_id IS NOT NULL OR NEW.block_notified_at IS NOT NULL) THEN
    NEW.block_id := NULL;
    NEW.block_notified_at := NULL;
  END IF;
  RETURN NEW;
END;
$fn$;
-- Só o gatilho usa.
REVOKE ALL ON FUNCTION public.limpar_aviso_bloqueio_consulta() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS appointments_limpar_aviso_bloqueio ON appointments;
CREATE TRIGGER appointments_limpar_aviso_bloqueio
  BEFORE UPDATE OF start_time, end_time, professional_id ON appointments
  FOR EACH ROW EXECUTE FUNCTION public.limpar_aviso_bloqueio_consulta();

-- Bloqueio excluído, ou alterado de modo que a consulta não cai mais nele: zera o aviso.
CREATE OR REPLACE FUNCTION public.limpar_avisos_do_bloqueio()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF TG_OP = 'DELETE' THEN
    UPDATE appointments SET block_id = NULL, block_notified_at = NULL
     WHERE block_id = OLD.id;
    RETURN OLD;
  END IF;

  UPDATE appointments SET block_id = NULL, block_notified_at = NULL
   WHERE block_id = NEW.id
     AND NOT (start_time < NEW.end_time AND end_time > NEW.start_time
              AND (NEW.professional_id IS NULL OR professional_id = NEW.professional_id));
  RETURN NEW;
END;
$fn$;
-- Só o gatilho usa.
REVOKE ALL ON FUNCTION public.limpar_avisos_do_bloqueio() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS agenda_blocks_limpar_avisos_excluir ON agenda_blocks;
CREATE TRIGGER agenda_blocks_limpar_avisos_excluir
  BEFORE DELETE ON agenda_blocks
  FOR EACH ROW EXECUTE FUNCTION public.limpar_avisos_do_bloqueio();

DROP TRIGGER IF EXISTS agenda_blocks_limpar_avisos_alterar ON agenda_blocks;
CREATE TRIGGER agenda_blocks_limpar_avisos_alterar
  AFTER UPDATE ON agenda_blocks
  FOR EACH ROW EXECUTE FUNCTION public.limpar_avisos_do_bloqueio();

-- ── Policies ────────────────────────────────────────────────
DROP POLICY IF EXISTS "agenda_blocks_ler" ON agenda_blocks;
DROP POLICY IF EXISTS "agenda_blocks_inserir" ON agenda_blocks;
DROP POLICY IF EXISTS "agenda_blocks_alterar" ON agenda_blocks;
DROP POLICY IF EXISTS "agenda_blocks_excluir" ON agenda_blocks;
-- agenda_blocks: leitura e escrita pelo módulo agenda.
CREATE POLICY "agenda_blocks_ler" ON agenda_blocks FOR SELECT TO authenticated
  USING (clinic_id IN (SELECT public.clinicas_leitura(ARRAY['agenda'])));
CREATE POLICY "agenda_blocks_inserir" ON agenda_blocks FOR INSERT TO authenticated
  WITH CHECK (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['agenda'])));
CREATE POLICY "agenda_blocks_alterar" ON agenda_blocks FOR UPDATE TO authenticated
  USING (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['agenda'])))
  WITH CHECK (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['agenda'])));
CREATE POLICY "agenda_blocks_excluir" ON agenda_blocks FOR DELETE TO authenticated
  USING (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['agenda'])));

COMMIT;
