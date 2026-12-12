import { describe, it, expect } from 'vitest'
import { LIMPEZA, CLINICA_INICIAL, MENSAGENS_LIGADAS } from '../../scripts/demo/restauracao.mjs'

describe('restauração da clínica demo', () => {
  it('apaga os bloqueios de agenda depois das consultas', () => {
    expect(LIMPEZA).toContain('agenda_blocks')
    expect(LIMPEZA.indexOf('appointments')).toBeLessThan(LIMPEZA.indexOf('agenda_blocks'))
  })
  it('volta o horário de envio ao padrão e esconde os primeiros passos', () => {
    expect(CLINICA_INICIAL.messaging_config).toEqual({
      window_start: '08:00', window_end: '20:00', daily_limit: 300, timezone: 'America/Sao_Paulo',
    })
    expect(CLINICA_INICIAL.onboarding_dismissed_at).toBeTruthy()
    expect(CLINICA_INICIAL.onboarding_completed_at).toBeNull()
  })
  it('só as mensagens ligadas por padrão ficam ligadas', () => {
    expect([...MENSAGENS_LIGADAS].sort()).toEqual(['budget', 'budget_reminder', 'care'])
  })
})
