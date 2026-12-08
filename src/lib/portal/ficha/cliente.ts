import type { DadosCadastro, EnvioFicha } from './validar'

export type EstadoEnvio = {
  dados: DadosCadastro
  templateId: string
  respostas: Record<string, string>
  nadaMudou: boolean
  revisadaId: string | null
}

const vazio = (s: string | null | undefined) => (s ?? '').trim() === ''

/** Monta o corpo do POST da ficha. Vazios viram null; "Particular" (sem convênio) zera carteirinha e validade. */
export function montarCorpoEnvio(e: EstadoEnvio): EnvioFicha {
  const d = e.dados
  const plano = vazio(d.insurance_plan_id) ? null : d.insurance_plan_id
  const end = d.address
  return {
    dados: {
      phone: vazio(d.phone) ? null : d.phone,
      email: vazio(d.email) ? null : d.email,
      address: !end || Object.values(end).every(vazio) ? null : end,
      insurance_plan_id: plano,
      insurance_card: plano && !vazio(d.insurance_card) ? d.insurance_card : null,
      insurance_card_valid_until: plano && !vazio(d.insurance_card_valid_until) ? d.insurance_card_valid_until : null,
    },
    ficha: {
      template_id: e.templateId,
      answers: e.respostas,
      nada_mudou: e.nadaMudou,
      revisada_id: e.revisadaId,
    },
  }
}
