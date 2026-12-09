-- ============================================================
-- DADOS INICIAIS DA CLÍNICA
-- Acrescenta: a tabela private_procedures (tabela particular da clínica: 47 procedimentos
-- padrão só com os nomes, valor em branco), suas policies (leitura prontuario, orcamentos,
-- financeiro e configuracoes; escrita configuracoes; sem DELETE, o item é desativado) e o
-- gatilho que semeia a lista em clínica nova. Nas clínicas que já existem e ainda não têm
-- procedimentos: semeia a lista.
-- Rode depois de supabase/2026-12-08-avaliacao.sql.
-- Idempotente: pode rodar mais de uma vez (não duplica nem recria o que a clínica apagou,
-- nem reativa o que desativou: só semeia clínica sem nenhum procedimento).
-- Rode primeiro na homologação e depois na produção, antes do deploy.
--
-- Como aplicar: Supabase Dashboard > SQL Editor > New query >
-- cole este arquivo inteiro > Run.
-- (Bancos novos criados com supabase/schema.sql já vêm assim.)
-- ============================================================

BEGIN;

-- ── 1. Tabela particular ────────────────────────────────────
-- Procedimentos da tabela particular da clínica: só os nomes (valor em branco, a clínica
-- preenche). Sem policy de DELETE: o item é desativado (active = false), não apagado.

CREATE TABLE IF NOT EXISTS private_procedures (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id  UUID NOT NULL REFERENCES clinics(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  category   TEXT,
  value      NUMERIC(10,2) CHECK (value >= 0),
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Nome único por clínica, sem diferenciar maiúsculas, minúsculas e espaços nas pontas.
CREATE UNIQUE INDEX IF NOT EXISTS private_procedures_clinic_name_uidx
  ON private_procedures (clinic_id, lower(btrim(name)));

ALTER TABLE private_procedures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "private_procedures_ler" ON private_procedures;
DROP POLICY IF EXISTS "private_procedures_inserir" ON private_procedures;
DROP POLICY IF EXISTS "private_procedures_alterar" ON private_procedures;
-- private_procedures: leitura prontuario, orcamentos, financeiro, configuracoes; escrita configuracoes.
CREATE POLICY "private_procedures_ler" ON private_procedures FOR SELECT TO authenticated
  USING (clinic_id IN (SELECT public.clinicas_leitura(ARRAY['prontuario','orcamentos','financeiro','configuracoes'])));
CREATE POLICY "private_procedures_inserir" ON private_procedures FOR INSERT TO authenticated
  WITH CHECK (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['configuracoes'])));
CREATE POLICY "private_procedures_alterar" ON private_procedures FOR UPDATE TO authenticated
  USING (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['configuracoes'])))
  WITH CHECK (clinic_id IN (SELECT public.clinicas_escrita(ARRAY['configuracoes'])));

-- Os 47 nomes padrão. Só semeia clínica que ainda não tem nenhum procedimento: rodar de
-- novo não traz de volta o que a clínica apagou nem reativa o que ela desativou.
CREATE OR REPLACE FUNCTION public.seed_private_procedures(p_clinic UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF EXISTS (SELECT 1 FROM private_procedures WHERE clinic_id = p_clinic) THEN
    RETURN;
  END IF;
  INSERT INTO private_procedures (clinic_id, name, category) VALUES
  (p_clinic, 'Consulta / avaliação', 'Clínico geral'),
  (p_clinic, 'Consulta de urgência', 'Clínico geral'),
  (p_clinic, 'Profilaxia (limpeza)', 'Clínico geral'),
  (p_clinic, 'Aplicação tópica de flúor', 'Clínico geral'),
  (p_clinic, 'Raspagem supragengival', 'Clínico geral'),
  (p_clinic, 'Radiografia periapical', 'Clínico geral'),
  (p_clinic, 'Radiografia interproximal (bite-wing)', 'Clínico geral'),
  (p_clinic, 'Selante (por dente)', 'Clínico geral'),
  (p_clinic, 'Restauração em resina – 1 face', 'Dentística'),
  (p_clinic, 'Restauração em resina – 2 faces', 'Dentística'),
  (p_clinic, 'Restauração em resina – 3 ou mais faces', 'Dentística'),
  (p_clinic, 'Faceta em resina', 'Dentística'),
  (p_clinic, 'Clareamento caseiro', 'Dentística'),
  (p_clinic, 'Clareamento de consultório', 'Dentística'),
  (p_clinic, 'Tratamento de canal – incisivo/canino', 'Endodontia'),
  (p_clinic, 'Tratamento de canal – pré-molar', 'Endodontia'),
  (p_clinic, 'Tratamento de canal – molar', 'Endodontia'),
  (p_clinic, 'Retratamento de canal', 'Endodontia'),
  (p_clinic, 'Pulpotomia', 'Endodontia'),
  (p_clinic, 'Raspagem subgengival (por sextante)', 'Periodontia'),
  (p_clinic, 'Gengivoplastia', 'Periodontia'),
  (p_clinic, 'Cirurgia periodontal', 'Periodontia'),
  (p_clinic, 'Extração simples', 'Cirurgia'),
  (p_clinic, 'Extração de dente incluso/semi-incluso (siso)', 'Cirurgia'),
  (p_clinic, 'Frenectomia', 'Cirurgia'),
  (p_clinic, 'Biópsia', 'Cirurgia'),
  (p_clinic, 'Coroa provisória', 'Prótese'),
  (p_clinic, 'Coroa em porcelana / cerâmica', 'Prótese'),
  (p_clinic, 'Coroa metalocerâmica', 'Prótese'),
  (p_clinic, 'Núcleo / pino', 'Prótese'),
  (p_clinic, 'Prótese total (dentadura)', 'Prótese'),
  (p_clinic, 'Prótese parcial removível', 'Prótese'),
  (p_clinic, 'Placa de bruxismo', 'Prótese'),
  (p_clinic, 'Restauração indireta (onlay/inlay)', 'Prótese'),
  (p_clinic, 'Implante dentário (unidade)', 'Implantodontia'),
  (p_clinic, 'Coroa sobre implante', 'Implantodontia'),
  (p_clinic, 'Enxerto ósseo', 'Implantodontia'),
  (p_clinic, 'Prótese protocolo', 'Implantodontia'),
  (p_clinic, 'Documentação ortodôntica', 'Ortodontia'),
  (p_clinic, 'Instalação de aparelho fixo', 'Ortodontia'),
  (p_clinic, 'Manutenção de aparelho fixo', 'Ortodontia'),
  (p_clinic, 'Aparelho removível', 'Ortodontia'),
  (p_clinic, 'Alinhadores', 'Ortodontia'),
  (p_clinic, 'Contenção', 'Ortodontia'),
  (p_clinic, 'Consulta infantil', 'Odontopediatria'),
  (p_clinic, 'Restauração em dente decíduo', 'Odontopediatria'),
  (p_clinic, 'Extração de dente decíduo', 'Odontopediatria')
  ON CONFLICT DO NOTHING;
END;
$fn$;
-- Só o gatilho e o SQL Editor chamam; usuários logados não.
REVOKE ALL ON FUNCTION public.seed_private_procedures(UUID) FROM PUBLIC, anon, authenticated;

-- Clínica nova: ganha a lista junto.
CREATE OR REPLACE FUNCTION public.on_clinic_created_seed_private_procedures()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  PERFORM public.seed_private_procedures(NEW.id);
  RETURN NEW;
END;
$fn$;
REVOKE ALL ON FUNCTION public.on_clinic_created_seed_private_procedures() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS clinics_seed_private_procedures ON clinics;
CREATE TRIGGER clinics_seed_private_procedures
  AFTER INSERT ON clinics
  FOR EACH ROW EXECUTE FUNCTION public.on_clinic_created_seed_private_procedures();

-- Clínicas que já existem (a própria função pula quem já tem procedimentos).
DO $seed$
BEGIN
  PERFORM public.seed_private_procedures(c.id) FROM clinics c;
END
$seed$;

COMMIT;
