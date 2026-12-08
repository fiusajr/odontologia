import type { AnamnesisTemplate } from '@/types'
import type { SessaoPortal } from '../contexto'
import type { EventoPortal } from '../repo'
import type { Resposta } from '../agenda'
import { escolherModelo, respostasIguais, respostasLevadas, situacaoFicha } from './regra'
import { lerEnvioFicha, type DadosCadastro } from './validar'

export const ERRO_FICHA_INDISPONIVEL = 'A ficha de saúde não está disponível agora'
export const ERRO_FICHA_PEDIDO = 'Confira os dados e tente de novo.'

export type CadastroPortal = DadosCadastro & {
  name: string
  cpf: string | null
  birthdate: string | null
  whatsapp: string | null
}

export type UltimaAnamnese = {
  id: string
  template_id: string | null
  answers: Record<string, string>
  notes: string | null
  created_at: string
}

export interface FichaDeps {
  modelos(clinicId: string): Promise<AnamnesisTemplate[]>
  ultimaAnamnese(clinicId: string, patientId: string): Promise<UltimaAnamnese | null>
  cadastro(clinicId: string, patientId: string): Promise<CadastroPortal>
  convenios(clinicId: string): Promise<{ id: string; name: string }[]>
  salvar(p: {
    clinicId: string
    patientId: string
    dados: DadosCadastro
    templateId: string
    answers: Record<string, string>
    notes: string | null
    unchangedFrom: string | null
  }): Promise<string>
  registrarEvento(e: EventoPortal): Promise<void>
}

export type TelaFicha =
  | { kind: 'indisponivel' }
  | {
      kind: 'em_dia' | 'nova' | 'revisar'
      cadastro: CadastroPortal
      convenios: { id: string; name: string }[]
      modelo: AnamnesisTemplate
      respostas: Record<string, string>
      revisadaId: string | null
    }

/** Modelo e última ficha, ou null quando a ficha não está disponível para esta sessão. */
async function contexto(sessao: SessaoPortal, deps: FichaDeps) {
  if (!sessao.clinica.portal_config.ficha_saude || sessao.somenteLeitura) return null
  const [modelos, ultima] = await Promise.all([
    deps.modelos(sessao.clinicId),
    deps.ultimaAnamnese(sessao.clinicId, sessao.patientId),
  ])
  const modelo = escolherModelo(modelos, ultima?.template_id)
  return modelo ? { modelos, ultima, modelo } : null
}

export async function montarTelaFicha(sessao: SessaoPortal, agora: Date, deps: FichaDeps): Promise<TelaFicha> {
  const ctx = await contexto(sessao, deps)
  if (!ctx) return { kind: 'indisponivel' }
  const { ultima, modelo } = ctx
  const [cadastro, convenios] = await Promise.all([
    deps.cadastro(sessao.clinicId, sessao.patientId),
    deps.convenios(sessao.clinicId),
  ])
  return {
    kind: situacaoFicha(ultima?.created_at ?? null, agora, sessao.clinica.timezone),
    cadastro,
    convenios,
    modelo,
    respostas: ultima ? respostasLevadas(ultima.answers, modelo.questions) : {},
    revisadaId: ultima?.id ?? null,
  }
}

const PEDIDO_INVALIDO: Resposta = { status: 422, body: { error: ERRO_FICHA_PEDIDO } }

export async function enviarFicha(body: unknown, sessao: SessaoPortal, _agora: Date, deps: FichaDeps): Promise<Resposta> {
  const ctx = await contexto(sessao, deps)
  if (!ctx) return { status: 403, body: { error: ERRO_FICHA_INDISPONIVEL } }
  const { modelos, ultima } = ctx

  // Só modelos desta clínica: um template_id de fora não resolve.
  const perguntas = (id: string) => modelos.find((m) => m.id === id)?.questions ?? null
  const envio = lerEnvioFicha(body, perguntas)
  if (!envio) return PEDIDO_INVALIDO
  const { dados, ficha } = envio

  let notes: string | null = null
  let unchangedFrom: string | null = null
  if (ficha.nada_mudou) {
    const qs = perguntas(ficha.template_id)
    if (!ultima || !qs || ficha.revisada_id !== ultima.id) return PEDIDO_INVALIDO
    if (!respostasIguais(ficha.answers, respostasLevadas(ultima.answers, qs))) return PEDIDO_INVALIDO
    notes = ultima.notes
    unchangedFrom = ultima.id
  }

  try {
    await deps.salvar({
      clinicId: sessao.clinicId,
      patientId: sessao.patientId,
      dados,
      templateId: ficha.template_id,
      answers: ficha.answers,
      notes,
      unchangedFrom,
    })
  } catch (e) {
    if ((e as Error).message?.includes('ficha_invalida')) return PEDIDO_INVALIDO
    throw e
  }

  await deps.registrarEvento({
    clinic_id: sessao.clinicId,
    patient_id: sessao.patientId,
    link_id: sessao.linkId,
    kind: 'ficha_enviada',
  })
  return { status: 200, body: { ok: true } }
}
