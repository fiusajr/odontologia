import { digitosTelefone, exibirTelefone, mascaraTelefone } from '@/lib/mascaras'
import { respostasIguais } from './regra'
import type { DadosCadastro, Endereco, EnvioFicha } from './validar'

export type EstadoEnvio = {
  dados: DadosCadastro
  templateId: string
  respostas: Record<string, string>
  nadaMudou: boolean
  revisadaId: string | null
}

export const ENDERECO_VAZIO: Endereco = { street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zip: '' }

const vazio = (s: string | null | undefined) => (s ?? '').trim() === ''

/**
 * Estado inicial do passo 1: telefone completo mascarado (sem o 55 do país); com texto junto ou
 * incompleto, como foi gravado, para o passo 1 apontar o erro. Endereço sempre com as 7 chaves.
 */
export function dadosIniciais(d: DadosCadastro): DadosCadastro & { address: Endereco } {
  return { ...d, phone: exibirTelefone(d.phone), address: { ...ENDERECO_VAZIO, ...(d.address ?? {}) } }
}

/** Ao digitar o telefone: só números ganham a máscara; com texto junto, fica como está para o paciente apagar. */
export function telefoneDigitado(v: string): string {
  return digitosTelefone(v) === null ? v : mascaraTelefone(v)
}

/**
 * Na revisão, "Enviar" sem mexer em nenhuma resposta conta como "Nada mudou" (spec §6.4):
 * vai com as respostas levadas. Fora da revisão, é sempre uma ficha normal.
 */
export function escolherEnvio(
  clicouNadaMudou: boolean,
  revisadaId: string | null,
  respostas: Record<string, string>,
  levadas: Record<string, string>,
): { nadaMudou: boolean; respostas: Record<string, string> } {
  if (revisadaId !== null && (clicouNadaMudou || respostasIguais(respostas, levadas))) return { nadaMudou: true, respostas: levadas }
  return { nadaMudou: false, respostas }
}

/** Monta o corpo do POST da ficha. Vazios viram null; "Particular" (sem convênio) zera carteirinha e validade. */
export function montarCorpoEnvio(e: EstadoEnvio): EnvioFicha {
  const d = e.dados
  const plano = vazio(d.insurance_plan_id) ? null : d.insurance_plan_id
  const end = d.address
  // Telefone só com números vai em dígitos (sem o 55); com texto junto vai como está e o servidor recusa.
  const fone = digitosTelefone(d.phone)
  return {
    dados: {
      phone: fone === null ? (d.phone ?? '').trim() : fone || null,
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
