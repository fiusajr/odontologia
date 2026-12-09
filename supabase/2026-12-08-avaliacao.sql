-- ============================================================
-- AVALIAÇÃO PÓS-CONSULTA
-- Acrescenta: a tabela appointment_reviews (uma avaliação por consulta enviada, com o
-- link por token, a nota, o comentário e o acompanhamento da clínica), o tipo de mensagem
-- 'review' (message_settings e messages) e uma nova versão de seed_message_settings (modelo
-- 'review' desligado; mantém o 'care' e os guias de cuidados na clínica nova).
-- Nas clínicas que já existem: cria o modelo 'review' desligado.
-- Tudo é acessado só pelo servidor (service role).
-- Rode depois de supabase/2026-12-08-portal-ficha.sql.
-- Idempotente: pode rodar mais de uma vez.
-- Rode primeiro na homologação e depois na produção, antes do deploy.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- ── Avaliações ──────────────────────────────────────────────
-- Uma por consulta concluída (dedupe_key único por clínica). rating e answered_at andam
-- juntos: ou os dois nulos (ainda sem resposta) ou os dois preenchidos.

CREATE TABLE IF NOT EXISTS appointment_reviews (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id        UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  appointment_id   UUID REFERENCES appointments(id) ON DELETE SET NULL,
  appointment_date DATE NOT NULL,
  professional_id  UUID REFERENCES professionals(id) ON DELETE SET NULL,
  dedupe_key       TEXT NOT NULL,
  token            TEXT NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{43}$'),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at       TIMESTAMPTZ NOT NULL,
  rating           SMALLINT CHECK (rating BETWEEN 1 AND 5),
  comment          TEXT CHECK (comment IS NULL OR char_length(comment) <= 2000),
  answered_at      TIMESTAMPTZ,
  google_clicked_at TIMESTAMPTZ,
  resolved_at      TIMESTAMPTZ,
  resolved_by      UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (clinic_id, dedupe_key),
  CHECK ((rating IS NULL) = (answered_at IS NULL))
);
CREATE INDEX IF NOT EXISTS appointment_reviews_paciente_idx ON appointment_reviews (clinic_id, patient_id, created_at DESC);

ALTER TABLE appointment_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE appointment_reviews FROM PUBLIC, anon, authenticated;

-- ── Mensagem 'review' ───────────────────────────────────────

ALTER TABLE message_settings DROP CONSTRAINT IF EXISTS message_settings_type_check;
ALTER TABLE message_settings ADD CONSTRAINT message_settings_type_check CHECK (type IN ('confirmation','reminder','recall','birthday','charge','payment_due','budget','budget_reminder','care','review'));
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_type_check;
ALTER TABLE messages ADD CONSTRAINT messages_type_check CHECK (type IN ('confirmation','reminder','recall','birthday','charge','payment_due','budget','budget_reminder','manual','auto_reply','incoming','agent','human','care','review'));

-- ── Modelos padrão: acrescenta 'review' (desligado) ─────────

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
  (p_clinic, 'care', TRUE, 'Olá, {paciente}! Seguem os cuidados após seu procedimento na {clinica}: {portal}', '{}'),
  (p_clinic, 'review', FALSE, 'Olá, {paciente}! Como foi sua consulta na {clinica}? Sua opinião ajuda muito: {avaliacao}', '{}')
  ON CONFLICT (clinic_id, type) DO NOTHING;
  PERFORM public.seed_care_guides(p_clinic);
END;
$fn$;

-- Só o servidor/trigger chama; usuários logados não.
REVOKE ALL ON FUNCTION public.seed_message_settings(UUID) FROM PUBLIC, anon, authenticated;

-- Clínicas que já existem: modelo 'review' desligado.
INSERT INTO message_settings (clinic_id, type, enabled, template, config)
SELECT id, 'review', false, 'Olá, {paciente}! Como foi sua consulta na {clinica}? Sua opinião ajuda muito: {avaliacao}', '{}'
FROM clinics
ON CONFLICT (clinic_id, type) DO NOTHING;

COMMIT;
