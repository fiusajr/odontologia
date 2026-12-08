import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const read = (f: string) =>
  readFileSync(path.resolve(__dirname, '../../supabase', f), 'utf8').replace(/\r\n/g, '\n')

const ARQUIVO = '2026-12-07-bloqueios-agenda.sql'

// Corpo da última versão de uma função (o schema.sql acumula as versões antigas antes).
const funcao = (sql: string, nome: string) => {
  const inicio = sql.lastIndexOf(`CREATE OR REPLACE FUNCTION public.${nome}(`)
  expect(inicio, `função ${nome}`).toBeGreaterThan(-1)
  const resto = sql.slice(inicio)
  const tag = resto.match(/AS (\$[a-z]*\$)/)![1]
  const abre = resto.indexOf(tag)
  return resto.slice(0, resto.indexOf(tag, abre + tag.length) + tag.length)
}

describe.each([ARQUIVO, 'schema.sql'])('%s: bloqueios da agenda', (file) => {
  const sql = read(file)

  it('tabela, colunas e checks', () => {
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS agenda_blocks')
    expect(sql).toContain("CHECK (reason IN ('ferias','ausencia','evento','outro'))")
    expect(sql).toContain('CHECK (end_time > start_time)')
    expect(sql).toContain('ON agenda_blocks (clinic_id, start_time, end_time)')
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS block_id UUID REFERENCES agenda_blocks(id) ON DELETE SET NULL')
    expect(sql).toContain('ADD COLUMN IF NOT EXISTS block_notified_at TIMESTAMPTZ')
    expect(sql).toContain('ALTER TABLE agenda_blocks ADD COLUMN IF NOT EXISTS notifying_until TIMESTAMPTZ')
    expect(sql).toContain(
      'CREATE INDEX IF NOT EXISTS appointments_block_id_idx ON appointments (block_id) WHERE block_id IS NOT NULL',
    )
  })

  it('policies por agenda', () => {
    for (const p of ['agenda_blocks_ler', 'agenda_blocks_inserir', 'agenda_blocks_alterar', 'agenda_blocks_excluir']) {
      const i = sql.lastIndexOf(`CREATE POLICY "${p}"`)
      expect(i, p).toBeGreaterThan(-1)
      const trecho = sql.slice(i, sql.indexOf(';', i))
      expect(trecho, p).toMatch(/clinicas_(leitura|escrita)\(ARRAY\['agenda'\]\)/)
    }
    expect(sql).toContain("clinicas_leitura(ARRAY['agenda'])")
    expect(sql).toContain("clinicas_escrita(ARRAY['agenda'])")
    expect(sql).toMatch(/"agenda_blocks_excluir" ON agenda_blocks FOR DELETE/)
  })

  it('horario_bloqueado', () => {
    const f = funcao(sql, 'horario_bloqueado')
    expect(f).toContain('LANGUAGE sql')
    expect(f).toContain('STABLE')
    expect(f).toContain('SECURITY DEFINER SET search_path = public')
    expect(f).toContain('b.start_time < p_end AND b.end_time > p_start')
  })

  it('trava nas marcações', () => {
    for (const nome of ['book_whatsapp_appointment', 'book_voice_appointment']) {
      const f = funcao(sql, nome)
      const i = f.indexOf('horario_bloqueado(p_clinic_id, p_professional_id, p_start, p_end)')
      expect(i, nome).toBeGreaterThan(-1)
      expect(f.indexOf("RAISE EXCEPTION 'HORARIO_OCUPADO'", i), nome).toBeGreaterThan(i)
    }
  })

  it('aviso some quando deixa de valer', () => {
    const c = funcao(sql, 'limpar_aviso_bloqueio_consulta')
    expect(c).toContain('NEW.start_time IS DISTINCT FROM OLD.start_time')
    expect(c).toContain('NEW.end_time IS DISTINCT FROM OLD.end_time')
    expect(c).toContain('NEW.professional_id IS DISTINCT FROM OLD.professional_id')
    expect(c).toContain('NEW.block_id := NULL')
    expect(c).toContain('NEW.block_notified_at := NULL')
    expect(sql).toContain('BEFORE UPDATE OF start_time, end_time, professional_id ON appointments')
    const b = funcao(sql, 'limpar_avisos_do_bloqueio')
    expect(b).toContain('UPDATE appointments SET block_id = NULL, block_notified_at = NULL')
    expect(sql).toContain('BEFORE DELETE ON agenda_blocks')
    expect(sql).toContain('AFTER UPDATE ON agenda_blocks')
  })

  it('funções idênticas no arquivo e no schema', () => {
    const outro = read(file === ARQUIVO ? 'schema.sql' : ARQUIVO)
    for (const nome of ['horario_bloqueado', 'book_whatsapp_appointment', 'book_voice_appointment', 'limpar_aviso_bloqueio_consulta', 'limpar_avisos_do_bloqueio', 'validar_bloqueio_agenda', 'impedir_troca_clinica_bloqueio']) {
      expect(funcao(sql, nome), nome).toBe(funcao(outro, nome))
    }
  })
})
