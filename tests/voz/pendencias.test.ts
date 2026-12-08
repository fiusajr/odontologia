import { describe, it, expect } from 'vitest'
import { comCuidados, comPendencias, juntarCuidados, pendenciaDeRetorno, semBaixa, semCuidado, semPaciente, semRetorno } from '@/lib/voz/pendencias'

const p = { pacienteId: 'p1', pacienteNome: 'Maria', baixas: ['t1', 't2'], retorno: { data: '2027-06-01', motivo: 'limpeza', professionalId: 'd1' }, cuidados: [] as { guide_id: string; titulo: string; treatment_ids: string[] }[] }
const q = { pacienteId: 'p2', pacienteNome: 'João', baixas: ['t3'], retorno: { data: '2027-07-01', motivo: 'canal', professionalId: 'd2' }, cuidados: [] as { guide_id: string; titulo: string; treatment_ids: string[] }[] }

describe('pendências da evolução (lista por paciente)', () => {
  it('comPendencias: outro paciente entra no fim; mesmo paciente substitui e vira o mais recente', () => {
    expect(comPendencias([], p)).toEqual([p])
    expect(comPendencias([p], q)).toEqual([p, q])
    const p2 = { ...p, baixas: ['t9'], retorno: null }
    expect(comPendencias([p, q], p2)).toEqual([q, p2])
  })
  it('comPendencias vazia só tira a do paciente', () => {
    expect(comPendencias([p, q], { ...p, baixas: [], retorno: null, cuidados: [] })).toEqual([q])
  })
  it('semPaciente dispensa só aquele paciente', () => {
    expect(semPaciente([p, q], 'p1')).toEqual([q])
  })
  it('semRetorno tira o retorno só do paciente indicado', () => {
    expect(semRetorno([p, q], 'p1')).toEqual([{ ...p, retorno: null }, q])
    expect(semRetorno([p], 'p3')).toEqual([p])
    expect(semRetorno([], 'p1')).toEqual([])
  })
  it('semRetorno sem baixas restantes tira a linha', () => {
    expect(semRetorno([{ ...p, baixas: [] }, q], 'p1')).toEqual([q])
  })
  it('semBaixa tira a baixa da linha que a tem; sem nada restante tira a linha', () => {
    expect(semBaixa([p, q], 't1')).toEqual([{ ...p, baixas: ['t2'] }, q])
    expect(semBaixa([p, { ...q, retorno: null }], 't3')).toEqual([p])
    expect(semBaixa([], 't1')).toEqual([])
  })
  it('semCuidado tira só o guia indicado do paciente; sem nada restante tira a linha', () => {
    const extracao = { guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }
    const implante = { guide_id: 'g2', titulo: 'Implante', treatment_ids: ['t2'] }
    const comCuidados = { ...p, cuidados: [extracao, implante] }
    expect(semCuidado([comCuidados, q], 'p1', 'g1')).toEqual([{ ...p, cuidados: [implante] }, q])
    expect(semCuidado([comCuidados, q], 'p2', 'g1')).toEqual([comCuidados, q])
    const soCuidado = { ...p, baixas: [], retorno: null, cuidados: [extracao] }
    expect(semCuidado([soCuidado, q], 'p1', 'g1')).toEqual([q])
  })
  it('pendência só com cuidados não é vazia', () => {
    const soCuidado = { ...p, baixas: [], retorno: null, cuidados: [{ guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }] }
    expect(comPendencias([], soCuidado)).toEqual([soCuidado])
    expect(semRetorno([{ ...soCuidado }], 'p1')).toEqual([soCuidado])
  })
  it('semBaixa numa linha que ainda tem cuidados mantém a linha', () => {
    const linha = { ...p, baixas: ['t1'], retorno: null, cuidados: [{ guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }] }
    expect(semBaixa([linha], 't1')).toEqual([{ ...linha, baixas: [] }])
  })
  it('juntarCuidados: guia novo entra no fim; guia repetido junta os tratamentos sem duplicar', () => {
    const antigos = [{ guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }]
    const novos = [
      { patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1', 't5'] },
      { patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g2', titulo: 'Implante', treatment_ids: ['t6'] },
    ]
    expect(juntarCuidados(antigos, novos)).toEqual([
      { guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1', 't5'] },
      { guide_id: 'g2', titulo: 'Implante', treatment_ids: ['t6'] },
    ])
    expect(juntarCuidados([], [])).toEqual([])
    expect(antigos).toEqual([{ guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }])
  })
  it('comCuidados: junta na linha do paciente sem mexer no resto; sem linha, cria uma só com cuidados', () => {
    const extracao = { patient_id: 'p1', paciente_nome: 'Maria', guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }
    expect(comCuidados([p, q], 'p1', 'Maria Silva', [extracao])).toEqual([
      { ...p, cuidados: [{ guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }] },
      q,
    ])
    expect(comCuidados([q], 'p1', 'Maria Silva', [extracao])).toEqual([
      q,
      { pacienteId: 'p1', pacienteNome: 'Maria Silva', baixas: [], retorno: null, cuidados: [{ guide_id: 'g1', titulo: 'Extração', treatment_ids: ['t1'] }] },
    ])
    expect(comCuidados([p, q], 'p1', 'Maria Silva', [])).toEqual([p, q])
  })
  it('pendenciaDeRetorno: a do paciente na tela, senão a mais recente com retorno', () => {
    expect(pendenciaDeRetorno([p, q], null)).toBe(q)
    expect(pendenciaDeRetorno([p, q], 'p1')).toBe(p)
    expect(pendenciaDeRetorno([p, { ...q, retorno: null }], 'p2')).toBe(p)
    expect(pendenciaDeRetorno([{ ...p, retorno: null }], null)).toBeNull()
  })
})
