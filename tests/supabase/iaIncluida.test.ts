import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (f: string) =>
  readFileSync(path.resolve(__dirname, '../../supabase', f), 'utf8').replace(/\r\n/g, '\n')

describe.each(['2026-12-09-ia-incluida.sql', 'schema.sql'])('%s', (file) => {
  const sql = read(file)
  it('cria a franquia do plano', () => {
    expect(sql).toMatch(/ai_allowance_cents\s+INTEGER NOT NULL DEFAULT 0/)
  })
  it('marca a fonte do uso', () => {
    expect(sql).toContain("CHECK (fonte IN ('propria','plataforma'))")
  })
  it('cria a tabela de avisos', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS ai_quota_notices/)
    expect(sql).toContain('PRIMARY KEY (clinic_id, month, milestone)')
  })
  it('guarda o mês do aviso de IA pausada na conversa', () => {
    expect(sql).toMatch(/ai_paused_notice_month\s+TEXT/)
  })
  it('esconde a franquia dos logins (leitura de plans por coluna)', () => {
    expect(sql).toContain('REVOKE SELECT ON TABLE plans FROM authenticated;')
    expect(sql).toMatch(/GRANT SELECT \(id, name, description, price_cents, max_professionals, trial_days, modules, public, active, sort_order, created_at\)\s+ON TABLE plans TO authenticated;/)
  })
  it('cria a função de consumo restrita ao service_role', () => {
    expect(sql).toMatch(/FUNCTION public\.ia_consumo_plataforma\(p_clinic_id UUID, p_desde TIMESTAMPTZ\)/)
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.ia_consumo_plataforma\(UUID, TIMESTAMPTZ\) TO service_role/)
  })
})

describe('2026-12-09-ia-incluida.sql (arquivo novo)', () => {
  it('deixa a chave própria opcional', () => {
    expect(read('2026-12-09-ia-incluida.sql')).toMatch(/ALTER COLUMN api_key DROP NOT NULL/)
  })
})
