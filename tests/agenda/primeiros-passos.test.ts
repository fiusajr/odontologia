import { describe, it, expect, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  montarPassos,
  progresso,
  carregarPrimeirosPassos,
  dispensarPrimeirosPassos,
  type ItensPrimeirosPassos,
} from '@/lib/primeiros-passos'

const pendentes: ItensPrimeirosPassos = {
  clinica: false, tabela: false, horario: false, whatsapp: false, paciente: false, equipe: false,
}

function fakeRpc(result: unknown) {
  const rpc = vi.fn(async () => result)
  return { sb: { rpc } as unknown as SupabaseClient, rpc }
}

describe('montarPassos', () => {
  it('omite o WhatsApp quando o plano não tem mensagens', () => {
    const p = montarPassos({ ...pendentes, whatsapp: null })
    expect(p).toHaveLength(5)
    expect(p.map((x) => x.chave)).not.toContain('whatsapp')
  })
  it('inclui o WhatsApp quando é false', () => {
    expect(montarPassos(pendentes)).toHaveLength(6)
  })
  it('usa textos, links e ordem exatos', () => {
    const p = montarPassos(pendentes)
    expect(p.map((x) => [x.chave, x.titulo, x.href, x.opcional])).toEqual([
      ['clinica', 'Complete os dados da clínica', '/configuracoes/clinica', false],
      ['tabela', 'Defina os valores da sua tabela particular', '/configuracoes/tabela-particular', false],
      ['horario', 'Configure os horários de marcação online (opcional)', '/configuracoes/profissionais', true],
      ['whatsapp', 'Conecte o WhatsApp', '/configuracoes/mensagens', false],
      ['paciente', 'Cadastre seu primeiro paciente', '/pacientes', false],
      ['equipe', 'Convide sua equipe (opcional)', '/configuracoes/usuarios', true],
    ])
  })
})

describe('progresso', () => {
  it('tudo pendente e plano sem WhatsApp', () => {
    expect(progresso(montarPassos({ ...pendentes, whatsapp: null }))).toEqual({ feitos: 0, total: 3 })
  })
  it('opcional não conta', () => {
    expect(progresso(montarPassos({ ...pendentes, equipe: true, horario: true })).feitos).toBe(0)
  })
  it('conta os feitos', () => {
    expect(progresso(montarPassos({ ...pendentes, clinica: true, paciente: true }))).toEqual({ feitos: 2, total: 4 })
  })
})

describe('carregarPrimeirosPassos', () => {
  it('erro do rpc devolve null', async () => {
    const { sb } = fakeRpc({ data: null, error: { message: 'x' } })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await carregarPrimeirosPassos(sb)).toBeNull()
  })
  it('devolve os itens', async () => {
    const { sb, rpc } = fakeRpc({ data: pendentes, error: null })
    expect(await carregarPrimeirosPassos(sb)).toEqual(pendentes)
    expect(rpc).toHaveBeenCalledWith('primeiros_passos')
  })
  it('null do banco continua null', async () => {
    const { sb } = fakeRpc({ data: null, error: null })
    expect(await carregarPrimeirosPassos(sb)).toBeNull()
  })
})

describe('dispensarPrimeirosPassos', () => {
  it('true sem erro, false com erro', async () => {
    expect(await dispensarPrimeirosPassos(fakeRpc({ error: null }).sb)).toBe(true)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await dispensarPrimeirosPassos(fakeRpc({ error: { message: 'SO_DONO' } }).sb)).toBe(false)
  })
})
