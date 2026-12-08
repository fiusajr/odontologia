import { isUuid } from '@/lib/ia/uuid'
import { DEFAULT_TEMPLATES, buildContext, renderTemplate } from '@/lib/messaging/templates'
import { acharGuias, validarGuia, type GuiaCuidado } from './regras'

export type ViaCuidado = 'aviso' | 'automatico' | 'manual'

export type SugestaoCuidado = {
  patient_id: string
  /** Primeiro nome. */
  paciente_nome: string
  guide_id: string
  titulo: string
  treatment_ids: string[]
}

export type ResultadoEnvio =
  | { resultado: 'enviado' }
  | { resultado: 'salvo_sem_whatsapp'; aviso: string; link: string }
  | { resultado: 'sem_acesso'; titulo: string; corpo: string }

export type RespostaConcluidos =
  | { modo: 'aviso'; sugestoes: SugestaoCuidado[] }
  | { modo: 'automatico'; enviados: (SugestaoCuidado & ResultadoEnvio)[] }

export interface CuidadosDeps {
  /** Só os tratamentos da clínica com status 'completed'. */
  tratamentosConcluidos(clinicId: string, ids: string[]): Promise<{ id: string; patient_id: string; procedure: string }[]>
  guiasAtivos(clinicId: string): Promise<GuiaCuidado[]>
  guia(clinicId: string, id: string): Promise<GuiaCuidado | null>
  /** Ids de tratamento já cobertos por uma linha desse guia. */
  jaEnviados(clinicId: string, guideId: string, treatmentIds: string[]): Promise<Set<string>>
  paciente(clinicId: string, id: string): Promise<{ id: string; name: string; birthdate: string | null } | null>
  /** ligado = configuração do portal e plano. modeloCare null = sem linha em message_settings. */
  portalAtivo(clinicId: string): Promise<{
    ligado: boolean
    automatico: boolean
    clinicaNome: string
    tz: string
    modeloCare: { enabled: boolean; template: string } | null
  }>
  gravarEnvio(row: {
    clinic_id: string
    patient_id: string
    guide_id: string
    treatment_ids: string[]
    titulo: string
    corpo: string
    via: ViaCuidado
    sent_by: string | null
  }): Promise<void>
  /** Devolve a url do portal do paciente, criando o link se preciso. */
  garantirLink(clinicId: string, patientId: string): Promise<string>
  mandarWhatsApp(clinicId: string, patientId: string, body: string): Promise<{ ok: true } | { ok: false; error: string }>
}

type Resposta<T> = { status: number; body: T | { error: string } }

export const AVISO_SEM_WHATSAPP = 'Cuidados salvos no portal, mas o WhatsApp não foi enviado.'
const LISTA_INVALIDA = 'Lista de tratamentos inválida.'
const GUIA_NAO_ENCONTRADO = 'Guia não encontrado.'
const PACIENTE_NAO_ENCONTRADO = 'Paciente não encontrado.'
const MAX_TRATAMENTOS = 50

const fail = (status: number, error: string) => ({ status, body: { error } })

function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? ''
}

/** Lista de 1 a 50 UUIDs, sem repetidos; null se inválida. */
function listaDeIds(v: unknown): string[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_TRATAMENTOS || !v.every(isUuid)) return null
  return [...new Set(v as string[])]
}

export async function enviarCuidado(
  input: { clinicId: string; patientId: string; guideId: string; treatmentIds: string[]; via: ViaCuidado; actorId: string | null },
  deps: CuidadosDeps,
): Promise<Resposta<ResultadoEnvio>> {
  const { clinicId, patientId } = input
  const guia = await deps.guia(clinicId, input.guideId)
  if (!guia) return fail(404, GUIA_NAO_ENCONTRADO)
  const paciente = await deps.paciente(clinicId, patientId)
  if (!paciente) return fail(404, PACIENTE_NAO_ENCONTRADO)

  const portal = await deps.portalAtivo(clinicId)
  if (!portal.ligado || !paciente.birthdate) {
    return { status: 200, body: { resultado: 'sem_acesso', titulo: guia.titulo, corpo: guia.corpo } }
  }

  // Aviso e automático não repetem: pendência de voz depois do envio por Tratamentos, dois avisos
  // na fila ou nova tentativa após erro já gravado. Só o manual reenvia de propósito.
  let treatmentIds = input.treatmentIds
  if (input.via !== 'manual' && treatmentIds.length > 0) {
    const ja = await deps.jaEnviados(clinicId, guia.id, treatmentIds)
    treatmentIds = treatmentIds.filter((id) => !ja.has(id))
    if (treatmentIds.length === 0) return { status: 200, body: { resultado: 'enviado' } }
  }

  // Grava antes de enviar: o portal não perde o que a clínica quis entregar.
  await deps.gravarEnvio({
    clinic_id: clinicId,
    patient_id: patientId,
    guide_id: guia.id,
    treatment_ids: treatmentIds,
    titulo: guia.titulo,
    corpo: guia.corpo,
    via: input.via,
    sent_by: input.actorId,
  })
  const link = await deps.garantirLink(clinicId, patientId)

  if (portal.modeloCare?.enabled === false) {
    return { status: 200, body: { resultado: 'salvo_sem_whatsapp', aviso: AVISO_SEM_WHATSAPP, link } }
  }
  const texto = renderTemplate(
    portal.modeloCare?.template || DEFAULT_TEMPLATES.care,
    buildContext({
      patient: { ...paciente, phone: null, whatsapp: null, whatsapp_opt_out: false },
      clinicName: portal.clinicaNome,
      tz: portal.tz,
      portal: link,
    }),
  )
  const r = await deps.mandarWhatsApp(clinicId, patientId, texto)
  if (!r.ok) {
    return { status: 200, body: { resultado: 'salvo_sem_whatsapp', aviso: `${AVISO_SEM_WHATSAPP} ${r.error}`, link } }
  }
  return { status: 200, body: { resultado: 'enviado' } }
}

export async function processarConcluidos(
  input: { clinicId: string; treatmentIds: unknown; actorId: string | null },
  deps: CuidadosDeps,
): Promise<Resposta<RespostaConcluidos>> {
  const { clinicId } = input
  const ids = listaDeIds(input.treatmentIds)
  if (!ids) return fail(422, LISTA_INVALIDA)

  const portal = await deps.portalAtivo(clinicId)
  if (!portal.ligado) return { status: 200, body: { modo: 'aviso', sugestoes: [] } }

  const tratamentos = await deps.tratamentosConcluidos(clinicId, ids)
  const guias = tratamentos.length > 0 ? await deps.guiasAtivos(clinicId) : []

  const porPaciente = new Map<string, { id: string; procedure: string }[]>()
  for (const t of tratamentos) {
    const lista = porPaciente.get(t.patient_id) ?? []
    lista.push({ id: t.id, procedure: t.procedure })
    porPaciente.set(t.patient_id, lista)
  }

  const sugestoes: SugestaoCuidado[] = []
  for (const [patientId, lista] of porPaciente) {
    const grupos = acharGuias(lista, guias)
    if (grupos.length === 0) continue
    const paciente = await deps.paciente(clinicId, patientId)
    if (!paciente) continue
    for (const { guia, treatment_ids } of grupos) {
      const ja = await deps.jaEnviados(clinicId, guia.id, treatment_ids)
      const restantes = treatment_ids.filter((id) => !ja.has(id))
      if (restantes.length === 0) continue
      sugestoes.push({
        patient_id: patientId,
        paciente_nome: primeiroNome(paciente.name),
        guide_id: guia.id,
        titulo: guia.titulo,
        treatment_ids: restantes,
      })
    }
  }

  if (!portal.automatico) return { status: 200, body: { modo: 'aviso', sugestoes } }

  const enviados: (SugestaoCuidado & ResultadoEnvio)[] = []
  for (const s of sugestoes) {
    // Um guia que falha não derruba os outros. Fica fora da lista: não dá para dizer se a linha foi
    // gravada, e nenhum resultado existente descreve isso sem mentir.
    try {
      const r = await enviarCuidado(
        { clinicId, patientId: s.patient_id, guideId: s.guide_id, treatmentIds: s.treatment_ids, via: 'automatico', actorId: null },
        deps,
      )
      if (r.status === 200) enviados.push({ ...s, ...(r.body as ResultadoEnvio) })
    } catch (e) {
      console.error('[portal/cuidados] envio automático falhou:', s.guide_id, (e as Error).message)
    }
  }
  return { status: 200, body: { modo: 'automatico', enviados } }
}

/**
 * Envio pedido pela equipe (botão do aviso ou botão manual). Confere os ids contra a
 * clínica: só ficam os tratamentos concluídos da clínica e daquele paciente.
 */
export async function enviarPelaEquipe(
  input: { clinicId: string; actorId: string | null; body: unknown },
  deps: CuidadosDeps,
): Promise<Resposta<ResultadoEnvio>> {
  const o = input.body && typeof input.body === 'object' && !Array.isArray(input.body) ? (input.body as Record<string, unknown>) : {}
  if (o.via !== 'aviso' && o.via !== 'manual') return fail(422, 'Envio inválido.')
  if (!isUuid(o.patient_id)) return fail(404, PACIENTE_NAO_ENCONTRADO)
  if (!isUuid(o.guide_id)) return fail(404, GUIA_NAO_ENCONTRADO)
  let treatmentIds: string[] = []
  if (o.treatment_ids !== undefined && !(Array.isArray(o.treatment_ids) && o.treatment_ids.length === 0)) {
    const ids = listaDeIds(o.treatment_ids)
    if (!ids) return fail(422, LISTA_INVALIDA)
    const patientId = o.patient_id
    treatmentIds = (await deps.tratamentosConcluidos(input.clinicId, ids))
      .filter((t) => t.patient_id === patientId)
      .map((t) => t.id)
  }
  return enviarCuidado(
    { clinicId: input.clinicId, patientId: o.patient_id, guideId: o.guide_id, treatmentIds, via: o.via, actorId: input.actorId },
    deps,
  )
}

// ── Guias da clínica (Configurações) ─────────────────────────

export interface GuiasDeps {
  /** 'duplicado' = já existe guia com esse título na clínica (unique violation). */
  inserirGuia(clinicId: string, guia: Omit<GuiaCuidado, 'id'>): Promise<GuiaCuidado | 'duplicado'>
  /** null = guia inexistente ou de outra clínica. */
  atualizarGuia(clinicId: string, id: string, guia: Omit<GuiaCuidado, 'id'>): Promise<GuiaCuidado | 'duplicado' | null>
}

/** id null cria; com id, atualiza o guia da clínica. */
export async function salvarGuia(
  input: { clinicId: string; id: string | null; body: unknown },
  deps: GuiasDeps,
): Promise<Resposta<{ guia: GuiaCuidado }>> {
  if (input.id !== null && !isUuid(input.id)) return fail(404, GUIA_NAO_ENCONTRADO)
  const v = validarGuia(input.body)
  if (!v.ok) return fail(422, v.error)
  const r = input.id === null
    ? await deps.inserirGuia(input.clinicId, v.guia)
    : await deps.atualizarGuia(input.clinicId, input.id, v.guia)
  if (r === null) return fail(404, GUIA_NAO_ENCONTRADO)
  if (r === 'duplicado') return fail(409, 'Já existe um guia com esse título.')
  return { status: 200, body: { guia: r } }
}
