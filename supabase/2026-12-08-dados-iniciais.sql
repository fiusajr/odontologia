-- ============================================================
-- DADOS INICIAIS DA CLÍNICA
-- Acrescenta: a tabela private_procedures (tabela particular da clínica: 47 procedimentos
-- padrão só com os nomes, valor em branco), suas policies (leitura prontuario, orcamentos,
-- financeiro e configuracoes; escrita configuracoes; sem DELETE, o item é desativado) e o
-- gatilho que semeia a lista em clínica nova. Nas clínicas que já existem e ainda não têm
-- procedimentos: semeia a lista.
-- Acrescenta também os modelos de anamnese Infantil, Ortodôntica e Cirurgia/Implante (nas
-- clínicas novas, junto com a Geral; nas que já existem, só os 3 novos) e garante que cada
-- clínica tenha um modelo padrão marcado.
-- Acrescenta ainda o cartão "Primeiros passos" do Dono: colunas onboarding_dismissed_at e
-- onboarding_completed_at em clinics (as clínicas que já existem nascem dispensadas, só na 1ª
-- execução) e as funções primeiros_passos() e dispensar_primeiros_passos().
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

-- ── 2. Modelos de anamnese ──────────────────────────────────
-- Clínica nova: 4 modelos (Geral, marcada como padrão, Infantil, Ortodôntica e
-- Cirurgia/Implante). Clínica que já existe: só os 3 novos, e só se ela não tem modelo com
-- o mesmo nome. Não recria a Geral que a clínica apagou ou renomeou.

-- As perguntas de cada modelo (id novo a cada chamada).
CREATE OR REPLACE FUNCTION public.anamnese_modelo_padrao(p_nome TEXT)
RETURNS JSONB
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $fn$
  SELECT jsonb_agg(
           jsonb_strip_nulls(jsonb_build_object(
             'id', gen_random_uuid()::text, 'text', q.text, 'type', q.type, 'options', q.options
           )) ORDER BY q.ord)
  FROM (VALUES
    ('Anamnese Geral', 1,  'Está em tratamento médico atualmente?',          'yesno',   NULL::jsonb),
    ('Anamnese Geral', 2,  'Faz uso de algum medicamento? Qual?',            'text',    NULL),
    ('Anamnese Geral', 3,  'Tem alergia a algum medicamento ou material?',   'yesno',   NULL),
    ('Anamnese Geral', 4,  'Tem pressão alta?',                              'yesno',   NULL),
    ('Anamnese Geral', 5,  'Tem diabetes?',                                  'yesno',   NULL),
    ('Anamnese Geral', 6,  'Tem problema cardíaco?',                         'yesno',   NULL),
    ('Anamnese Geral', 7,  'Está grávida?',                                  'yesno',   NULL),
    ('Anamnese Geral', 8,  'Fuma?',                                          'options', '["Não","Sim","Ex-fumante"]'),
    ('Anamnese Geral', 9,  'Já teve reação à anestesia odontológica?',       'yesno',   NULL),
    ('Anamnese Geral', 10, 'Com que frequência escova os dentes?',           'options', '["1 vez ao dia","2 vezes ao dia","3 ou mais vezes ao dia"]'),
    ('Anamnese Geral', 11, 'Qual o motivo da consulta?',                     'text',    NULL),

    ('Anamnese Infantil', 1,  'Nome do responsável',                         'text',    NULL),
    ('Anamnese Infantil', 2,  'A criança tem algum problema de saúde?',      'yesno',   NULL),
    ('Anamnese Infantil', 3,  'Toma algum medicamento? Qual?',               'text',    NULL),
    ('Anamnese Infantil', 4,  'Tem alergia a medicamento ou alimento?',      'yesno',   NULL),
    ('Anamnese Infantil', 5,  'Já foi ao dentista antes?',                   'yesno',   NULL),
    ('Anamnese Infantil', 6,  'Usa ou usou chupeta ou mamadeira?',           'options', '["Não","Chupeta","Mamadeira","Ambos"]'),
    ('Anamnese Infantil', 7,  'Chupa o dedo?',                               'yesno',   NULL),
    ('Anamnese Infantil', 8,  'Quantas vezes escova os dentes por dia?',     'options', '["1 vez","2 vezes","3 ou mais vezes"]'),
    ('Anamnese Infantil', 9,  'Alguém ajuda na escovação?',                  'yesno',   NULL),
    ('Anamnese Infantil', 10, 'Consome doces com frequência?',               'yesno',   NULL),
    ('Anamnese Infantil', 11, 'Range os dentes à noite?',                    'yesno',   NULL),
    ('Anamnese Infantil', 12, 'Qual o motivo da consulta?',                  'text',    NULL),

    ('Anamnese Ortodôntica', 1, 'Já usou aparelho ortodôntico?',                     'yesno', NULL),
    ('Anamnese Ortodôntica', 2, 'Tem dor ou estalo na articulação da mandíbula?',    'yesno', NULL),
    ('Anamnese Ortodôntica', 3, 'Range ou aperta os dentes?',                        'yesno', NULL),
    ('Anamnese Ortodôntica', 4, 'Respira pela boca?',                                'yesno', NULL),
    ('Anamnese Ortodôntica', 5, 'Ronca?',                                            'yesno', NULL),
    ('Anamnese Ortodôntica', 6, 'Tem hábito de roer unhas ou morder objetos?',       'yesno', NULL),
    ('Anamnese Ortodôntica', 7, 'Já extraiu algum dente permanente?',                'yesno', NULL),
    ('Anamnese Ortodôntica', 8, 'Toma algum medicamento? Qual?',                     'text',  NULL),
    ('Anamnese Ortodôntica', 9, 'O que mais incomoda no seu sorriso?',               'text',  NULL),

    ('Anamnese Cirurgia/Implante', 1,  'Tem pressão alta?',                                                   'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 2,  'Tem diabetes? Está controlada?',                                      'options', '["Não","Sim, controlada","Sim, não controlada"]'),
    ('Anamnese Cirurgia/Implante', 3,  'Tem problema cardíaco?',                                              'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 4,  'Usa anticoagulante (ex.: AAS, varfarina)?',                           'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 5,  'Usa ou já usou bisfosfonato (remédio para osteoporose)?',             'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 6,  'Tem problema de cicatrização ou sangramento?',                        'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 7,  'Fuma?',                                                               'options', '["Não","Sim","Ex-fumante"]'),
    ('Anamnese Cirurgia/Implante', 8,  'Faz radioterapia ou quimioterapia, ou já fez na cabeça/pescoço?',     'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 9,  'Tem alergia a medicamento, anestésico ou látex?',                     'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 10, 'Está grávida ou amamentando?',                                        'yesno',   NULL),
    ('Anamnese Cirurgia/Implante', 11, 'Já fez cirurgia odontológica antes? Teve complicação?',               'text',    NULL)
  ) AS q(modelo, ord, text, type, options)
  WHERE q.modelo = p_nome;
$fn$;
REVOKE ALL ON FUNCTION public.anamnese_modelo_padrao(TEXT) FROM PUBLIC, anon, authenticated;

-- Clínica sem nenhum modelo: cria os 4, a Geral como padrão.
CREATE OR REPLACE FUNCTION public.seed_anamnesis_template(p_clinic UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  -- Só cria se a clínica ainda não tem nenhum modelo.
  IF EXISTS (SELECT 1 FROM anamnesis_templates WHERE clinic_id = p_clinic) THEN
    RETURN;
  END IF;

  INSERT INTO anamnesis_templates (clinic_id, name, questions, is_default)
  SELECT p_clinic, n.nome, public.anamnese_modelo_padrao(n.nome), (n.ord = 1)
  FROM (VALUES (1, 'Anamnese Geral'), (2, 'Anamnese Infantil'), (3, 'Anamnese Ortodôntica'),
               (4, 'Anamnese Cirurgia/Implante')) AS n(ord, nome);
END;
$fn$;
REVOKE ALL ON FUNCTION public.seed_anamnesis_template(UUID) FROM PUBLIC, anon, authenticated;

-- Clínica que já existe: ganha os 3 modelos novos, a menos que já tenha algum deles
-- (mesmo nome, sem diferenciar maiúsculas e espaços nas pontas). Rodar de novo não traz de
-- volta o que a clínica apagou enquanto ainda tiver algum dos três.
CREATE OR REPLACE FUNCTION public.seed_anamnesis_novos_modelos(p_clinic UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
BEGIN
  IF EXISTS (
    SELECT 1 FROM anamnesis_templates
    WHERE clinic_id = p_clinic
      AND lower(btrim(name)) IN ('anamnese infantil', 'anamnese ortodôntica', 'anamnese cirurgia/implante')
  ) THEN
    RETURN;
  END IF;

  INSERT INTO anamnesis_templates (clinic_id, name, questions)
  SELECT p_clinic, n.nome, public.anamnese_modelo_padrao(n.nome)
  FROM (VALUES ('Anamnese Infantil'), ('Anamnese Ortodôntica'), ('Anamnese Cirurgia/Implante')) AS n(nome);
END;
$fn$;
REVOKE ALL ON FUNCTION public.seed_anamnesis_novos_modelos(UUID) FROM PUBLIC, anon, authenticated;

-- Clínicas que já existem:
-- (a) sem modelo padrão marcado: marca a Geral (pelo nome) ou, sem ela, o modelo mais antigo
--     (nunca um dos 3 novos, para rodar de novo não marcar um deles),
--     para os 3 novos não passarem à frente da Geral na escolha do padrão;
-- (b) os 3 modelos novos, só para clínica que já tem algum modelo (sem nenhum, continua sem).
DO $seed$
BEGIN
  UPDATE anamnesis_templates t SET is_default = TRUE
  FROM (
    SELECT DISTINCT ON (a.clinic_id) a.id
    FROM anamnesis_templates a
    WHERE NOT EXISTS (SELECT 1 FROM anamnesis_templates d WHERE d.clinic_id = a.clinic_id AND d.is_default)
      AND lower(btrim(a.name)) NOT IN ('anamnese infantil', 'anamnese ortodôntica', 'anamnese cirurgia/implante')
    ORDER BY a.clinic_id, (lower(btrim(a.name)) = 'anamnese geral') DESC, a.created_at, a.id
  ) x
  WHERE t.id = x.id;

  -- Clínica sem nenhum modelo continua sem modelos (não ganha os 3 novos).
  PERFORM public.seed_anamnesis_novos_modelos(c.id) FROM clinics c
  WHERE EXISTS (SELECT 1 FROM anamnesis_templates a WHERE a.clinic_id = c.id);
END
$seed$;

-- ── 3. Primeiros passos ─────────────────────────────────────
-- Cartão "Primeiros passos" do Dono da clínica nova. As colunas só são criadas na 1ª
-- execução, e é nela que as clínicas que já existem são dispensadas: rodar o arquivo de
-- novo não dispensa uma clínica cadastrada depois. Fora do GRANT UPDATE de clinics: só as
-- funções abaixo gravam.
DO $col$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'clinics'
                   AND column_name = 'onboarding_dismissed_at') THEN
    ALTER TABLE clinics ADD COLUMN onboarding_dismissed_at TIMESTAMPTZ;
    ALTER TABLE clinics ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;
    UPDATE clinics SET onboarding_dismissed_at = now();
  END IF;
  ALTER TABLE clinics ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;
END
$col$;

-- Situação de cada passo para o Dono ativo. NULL: quem chama não é Dono, ou o cartão já foi
-- dispensado ou concluído. whatsapp NULL: o plano não tem mensagens (não conta).
-- Quando os obrigatórios estão feitos (clínica, tabela, horário, paciente e, se o plano tem
-- mensagens, WhatsApp; equipe é opcional), grava onboarding_completed_at e devolve NULL.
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

  v_ok := (r->'clinica')::boolean AND (r->'tabela')::boolean AND (r->'horario')::boolean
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

-- "Dispensar" do cartão: só o Dono ativo.
CREATE OR REPLACE FUNCTION public.dispensar_primeiros_passos()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $fn$
DECLARE
  v_clinic UUID;
BEGIN
  SELECT cu.clinic_id INTO v_clinic
  FROM clinic_users cu
  JOIN clinic_roles ro ON ro.id = cu.role_id
  WHERE cu.user_id = auth.uid() AND cu.active AND ro.is_owner
  LIMIT 1;
  IF v_clinic IS NULL THEN
    RAISE EXCEPTION 'SO_DONO';
  END IF;
  UPDATE clinics SET onboarding_dismissed_at = now() WHERE id = v_clinic;
END;
$fn$;
REVOKE ALL ON FUNCTION public.dispensar_primeiros_passos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispensar_primeiros_passos() TO authenticated;

COMMIT;
