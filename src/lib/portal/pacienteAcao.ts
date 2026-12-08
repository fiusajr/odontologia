import { renderTemplate } from '@/lib/messaging/templates'

export type AcaoPortal = 'enviar' | 'copiar' | 'novo' | 'destravar' | 'ficha'
export const ACOES_PORTAL: AcaoPortal[] = ['enviar', 'copiar', 'novo', 'destravar', 'ficha']

export const TEXTO_LINK_PORTAL =
  'Olá, {paciente}! Este é o seu acesso ao portal da {clinica}, para ver e remarcar consultas, tratamento e pagamentos: {portal}'

export const TEXTO_FICHA_PORTAL =
  'Olá, {paciente}! Antes da sua próxima consulta na {clinica}, preencha sua ficha de saúde: {portal}'

export interface CtxPortalPaciente {
  clinicId: string
  patientId: string
  portalLigado: boolean
  fichaLigada: boolean
  birthdate: string | null
  pacienteNome: string
  clinicaNome: string
}

export interface DepsPortalPaciente {
  garantir(): Promise<{ token: string; url: string }>
  revogarECriar(): Promise<{ url: string }>
  destravar(): Promise<void>
  enviar(body: string): Promise<{ status: number; body: unknown }>
}

const erro = (status: number, error: string) => ({ status, body: { error } as Record<string, unknown> })

export async function acaoPortalPaciente(
  acao: AcaoPortal,
  ctx: CtxPortalPaciente,
  deps: DepsPortalPaciente,
): Promise<{ status: number; body: Record<string, unknown> }> {
  switch (acao) {
    case 'enviar': {
      if (!ctx.birthdate) return erro(422, 'Cadastre a data de nascimento do paciente para enviar o link.')
      if (!ctx.portalLigado) return erro(422, 'Ligue o portal em Configurações → Portal do paciente.')
      const { url } = await deps.garantir()
      const texto = renderTemplate(TEXTO_LINK_PORTAL, {
        paciente: ctx.pacienteNome.trim().split(/\s+/)[0] ?? '',
        paciente_completo: ctx.pacienteNome.trim(),
        clinica: ctx.clinicaNome,
        portal: url,
      })
      const r = await deps.enviar(texto)
      return { status: r.status, body: (r.body ?? {}) as Record<string, unknown> }
    }
    case 'ficha': {
      if (!ctx.birthdate) return erro(422, 'Cadastre a data de nascimento do paciente para enviar o link.')
      if (!ctx.portalLigado) return erro(422, 'Ligue o portal em Configurações → Portal do paciente.')
      if (!ctx.fichaLigada) return erro(422, 'Ligue a ficha de saúde em Configurações → Portal do paciente.')
      const { url } = await deps.garantir()
      const texto = renderTemplate(TEXTO_FICHA_PORTAL, {
        paciente: ctx.pacienteNome.trim().split(/\s+/)[0] ?? '',
        paciente_completo: ctx.pacienteNome.trim(),
        clinica: ctx.clinicaNome,
        portal: `${url}/ficha`,
      })
      const r = await deps.enviar(texto)
      return { status: r.status, body: (r.body ?? {}) as Record<string, unknown> }
    }
    case 'copiar': {
      const { url } = await deps.garantir()
      return { status: 200, body: { url } }
    }
    case 'novo': {
      // Não é transacional: se a criação falhar depois da revogação, o próximo "copiar"/"enviar" cria o link.
      const { url } = await deps.revogarECriar()
      return { status: 200, body: { url } }
    }
    case 'destravar':
      await deps.destravar()
      return { status: 200, body: { ok: true } }
  }
}
