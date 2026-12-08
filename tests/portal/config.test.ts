import { describe, it, expect } from 'vitest'
import { normalizePortalConfig, validatePortalConfig, PORTAL_CONFIG_PADRAO } from '@/lib/portal/config'

describe('normalizePortalConfig', () => {
  it('null vira padrão', () => {
    expect(normalizePortalConfig(null)).toEqual(PORTAL_CONFIG_PADRAO)
  })
  it('horas inválidas voltam ao padrão', () => {
    expect(normalizePortalConfig({ horas_minimas_alterar: 'x' }).horas_minimas_alterar).toBe(24)
  })
})

describe('validatePortalConfig', () => {
  it('rejeita tipo inexistente', () => {
    const r = validatePortalConfig({ ...PORTAL_CONFIG_PADRAO, tipos_liberados: ['a', 'a', 'zz'] }, new Set(['a']))
    expect(r.ok).toBe(false)
  })
  it('remove duplicados', () => {
    const r = validatePortalConfig({ ...PORTAL_CONFIG_PADRAO, tipos_liberados: ['a', 'a'] }, new Set(['a']))
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.config.tipos_liberados).toEqual(['a'])
  })
  it('rejeita horas fora de 0-168', () => {
    const r = validatePortalConfig({ ...PORTAL_CONFIG_PADRAO, horas_minimas_alterar: 200 }, new Set())
    expect(r.ok).toBe(false)
  })
})

describe('cuidados_automatico', () => {
  it('padrão false', () => {
    expect(normalizePortalConfig({}).cuidados_automatico).toBe(false)
  })
  it('rejeita valor que não é boolean', () => {
    const r = validatePortalConfig({ ...PORTAL_CONFIG_PADRAO, cuidados_automatico: 'sim' }, new Set())
    expect(r.ok).toBe(false)
  })
  it('aceita boolean', () => {
    const r = validatePortalConfig({ ...PORTAL_CONFIG_PADRAO, cuidados_automatico: true }, new Set())
    expect(r.ok && r.config.cuidados_automatico).toBe(true)
  })
})

describe('ficha_saude', () => {
  it('sem a chave, padrão true', () => {
    expect(normalizePortalConfig({}).ficha_saude).toBe(true)
  })
  it('false é mantido', () => {
    expect(normalizePortalConfig({ ficha_saude: false }).ficha_saude).toBe(false)
  })
  it('rejeita valor que não é boolean', () => {
    const r = validatePortalConfig({ ...PORTAL_CONFIG_PADRAO, ficha_saude: 'x' }, new Set())
    expect(r.ok).toBe(false)
  })
  it('ausente na validação vira true', () => {
    const { ficha_saude: _f, ...resto } = PORTAL_CONFIG_PADRAO
    const r = validatePortalConfig(resto, new Set())
    expect(r.ok && r.config.ficha_saude).toBe(true)
  })
})
