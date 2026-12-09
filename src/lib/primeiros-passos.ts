import type { SupabaseClient } from '@supabase/supabase-js'

export type ItensPrimeirosPassos = {
  clinica: boolean
  tabela: boolean
  horario: boolean
  /** null quando o plano da clínica não tem o módulo de mensagens. */
  whatsapp: boolean | null
  paciente: boolean
  equipe: boolean
}

export type Passo = {
  chave: keyof ItensPrimeirosPassos
  titulo: string
  href: string
  feito: boolean
  opcional: boolean
}

export function montarPassos(itens: ItensPrimeirosPassos): Passo[] {
  const passos: Passo[] = [
    { chave: 'clinica', titulo: 'Complete os dados da clínica', href: '/configuracoes/clinica', feito: itens.clinica, opcional: false },
    { chave: 'tabela', titulo: 'Defina os valores da sua tabela particular', href: '/configuracoes/tabela-particular', feito: itens.tabela, opcional: false },
    { chave: 'horario', titulo: 'Configure os horários de marcação online (opcional)', href: '/configuracoes/profissionais', feito: itens.horario, opcional: true },
  ]
  if (itens.whatsapp !== null) {
    passos.push({ chave: 'whatsapp', titulo: 'Conecte o WhatsApp', href: '/configuracoes/mensagens', feito: itens.whatsapp, opcional: false })
  }
  passos.push(
    { chave: 'paciente', titulo: 'Cadastre seu primeiro paciente', href: '/pacientes', feito: itens.paciente, opcional: false },
    { chave: 'equipe', titulo: 'Convide sua equipe (opcional)', href: '/configuracoes/usuarios', feito: itens.equipe, opcional: true },
  )
  return passos
}

/** Progresso só dos passos obrigatórios. */
export function progresso(passos: Passo[]): { feitos: number; total: number } {
  const obrigatorios = passos.filter((p) => !p.opcional)
  return { feitos: obrigatorios.filter((p) => p.feito).length, total: obrigatorios.length }
}

/** null = não mostrar (não é o dono, já dispensado/concluído) ou erro. */
export async function carregarPrimeirosPassos(sb: SupabaseClient): Promise<ItensPrimeirosPassos | null> {
  const { data, error } = await sb.rpc('primeiros_passos')
  if (error) {
    console.error('primeiros_passos', error)
    return null
  }
  return (data as ItensPrimeirosPassos | null) ?? null
}

export async function dispensarPrimeirosPassos(sb: SupabaseClient): Promise<boolean> {
  const { error } = await sb.rpc('dispensar_primeiros_passos')
  if (error) {
    console.error('dispensar_primeiros_passos', error)
    return false
  }
  return true
}
