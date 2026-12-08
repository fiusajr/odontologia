import { describe, it, expect } from 'vitest'
import { seloAnamnese, destacarResposta } from '@/lib/portal/ficha/selos'

const TZ = 'America/Sao_Paulo'

describe('seloAnamnese', () => {
  it('preenchida pelo paciente', () => {
    expect(seloAnamnese({ source: 'paciente', unchanged_from: null, created_at: '2026-12-08T15:00:00Z' }, TZ))
      .toBe('Preenchida pelo paciente em 08/12/2026')
  })
  it('confirmada sem mudanças', () => {
    expect(seloAnamnese({ source: 'paciente', unchanged_from: 'x', created_at: '2026-12-08T15:00:00Z' }, TZ))
      .toBe('Confirmada pelo paciente sem mudanças em 08/12/2026')
  })
  it('ficha da clínica não tem selo', () => {
    expect(seloAnamnese({ source: 'clinica', unchanged_from: null, created_at: '2026-12-08T15:00:00Z' }, TZ)).toBeNull()
  })
  it('usa o fuso informado', () => {
    expect(seloAnamnese({ source: 'paciente', unchanged_from: null, created_at: '2026-12-09T01:00:00Z' }, TZ))
      .toBe('Preenchida pelo paciente em 08/12/2026')
  })
})

describe('destacarResposta', () => {
  it('só yesno com Sim', () => {
    expect(destacarResposta({ id: 'a', text: 'q', type: 'yesno' }, 'Sim')).toBe(true)
    expect(destacarResposta({ id: 'a', text: 'q', type: 'yesno' }, 'Não')).toBe(false)
    expect(destacarResposta({ id: 'a', text: 'q', type: 'options', options: ['Sim'] }, 'Sim')).toBe(false)
    expect(destacarResposta({ id: 'a', text: 'q', type: 'yesno' }, undefined)).toBe(false)
  })
})
