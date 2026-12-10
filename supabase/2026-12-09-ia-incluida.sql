-- ============================================================
-- IA INCLUÍDA NO PLANO
-- Acrescenta: plans.ai_allowance_cents (franquia mensal de IA), ai_usage.fonte
-- (chave própria ou da plataforma), ai_connections com chave opcional,
-- ai_quota_notices (avisos de 80/100/110% já enviados), conversations.ai_paused_notice_month
-- e a função ia_consumo_plataforma (consumo da plataforma por modelo; só o servidor).
-- Rode ANTES do merge, primeiro na homologação e depois na produção.
-- Idempotente: pode rodar mais de uma vez.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- ── Franquia de IA no plano ─────────────────────────────────
-- Valor mensal da IA incluída (em centavos de real); 0 = sem IA incluída. Só o servidor lê:
-- os logins leem plans por coluna, sem esta (a clínica nunca vê o valor da franquia).
ALTER TABLE plans ADD COLUMN IF NOT EXISTS ai_allowance_cents INTEGER NOT NULL DEFAULT 0 CHECK (ai_allowance_cents >= 0);
REVOKE SELECT ON TABLE plans FROM authenticated;
GRANT SELECT (id, name, description, price_cents, max_professionals, trial_days, modules, public, active, sort_order, created_at)
  ON TABLE plans TO authenticated;

-- ── Fonte do uso: chave própria da clínica ou chave da plataforma ──
ALTER TABLE ai_usage ADD COLUMN IF NOT EXISTS fonte TEXT NOT NULL DEFAULT 'propria' CHECK (fonte IN ('propria','plataforma'));
CREATE INDEX IF NOT EXISTS ai_usage_plataforma_idx ON ai_usage (clinic_id, created_at) WHERE fonte = 'plataforma';

-- ── ai_connections: a linha pode existir só com voice_commands (sem chave própria) ──
ALTER TABLE ai_connections ALTER COLUMN api_key DROP NOT NULL;
ALTER TABLE ai_connections ALTER COLUMN api_key_last4 DROP NOT NULL;

-- ── Avisos de franquia já enviados (um por clínica, mês e marco) ──
CREATE TABLE IF NOT EXISTS ai_quota_notices (
  clinic_id UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  month     TEXT NOT NULL,
  milestone SMALLINT NOT NULL CHECK (milestone IN (80,100,110)),
  sent_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (clinic_id, month, milestone)
);
ALTER TABLE ai_quota_notices ENABLE ROW LEVEL SECURITY;  -- sem policies: só via service role

-- ── Conversa: mês em que o paciente já recebeu a frase de IA pausada ──
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS ai_paused_notice_month TEXT;

-- ── Consumo da chave da plataforma por modelo (todas as linhas, com ou sem ok) ──
CREATE OR REPLACE FUNCTION public.ia_consumo_plataforma(p_clinic_id UUID, p_desde TIMESTAMPTZ)
RETURNS TABLE (model TEXT, audio_seconds BIGINT, input_tokens BIGINT, output_tokens BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT u.model,
         COALESCE(SUM(u.audio_seconds), 0)::BIGINT,
         COALESCE(SUM(u.input_tokens), 0)::BIGINT,
         COALESCE(SUM(u.output_tokens), 0)::BIGINT
    FROM ai_usage u
   WHERE u.clinic_id = p_clinic_id
     AND u.fonte = 'plataforma'
     AND u.created_at >= p_desde
   GROUP BY u.model;
$fn$;
REVOKE ALL ON FUNCTION public.ia_consumo_plataforma(UUID, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ia_consumo_plataforma(UUID, TIMESTAMPTZ) TO service_role;

COMMIT;
