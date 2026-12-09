import { custoCentavos, marcosAtingidos, mesDe, type ConsumoModelo, type Marco } from './franquia'
import { monthStartIso } from './uso'

export interface AvisosDeps {
  franquiaCentavos(clinicId: string): Promise<number>
  consumo(clinicId: string, desdeIso: string): Promise<ConsumoModelo[]>
  reservarAviso(clinicId: string, mes: string, marco: Marco): Promise<boolean>
  liberarAviso(clinicId: string, mes: string, marco: Marco): Promise<void>
  destinatarios(clinicId: string): Promise<{ clinica: string; emails: string[] }>
  enviar(msg: { para: string[]; assunto: string; texto: string }): Promise<boolean>
  cotacao: number
  appUrl: string
}

export function textoAviso(marco: Marco, clinica: string, appUrl: string): { assunto: string; texto: string } {
  if (marco === 80) {
    return {
      assunto: 'IA do Sistema Dental: 80% da franquia do mês usada',
      texto: `A clínica ${clinica} já usou 80% da IA incluída no plano este mês. Quando chegar a 100%, a gravação e a organização por IA param até o dia 1º. Para não parar, você pode cadastrar sua própria chave da OpenAI em ${appUrl}/configuracoes/ia.`,
    }
  }
  if (marco === 100) {
    return {
      assunto: 'IA do Sistema Dental: a franquia do mês acabou',
      texto: `A IA incluída no plano da clínica ${clinica} acabou este mês. Gravar e organizar evoluções e anamneses por IA voltam no dia 1º. O agente do WhatsApp continua por pouco tempo e depois também para. Para continuar agora, cadastre sua chave da OpenAI em ${appUrl}/configuracoes/ia.`,
    }
  }
  return {
    assunto: 'IA do Sistema Dental: o agente do WhatsApp parou de responder',
    texto: `O agente do WhatsApp da clínica ${clinica} parou de responder porque a IA incluída no plano acabou este mês. Os pacientes recebem um aviso de que alguém da clínica vai responder: confira as conversas não lidas em ${appUrl}/mensagens. A IA volta no dia 1º, ou cadastre sua chave da OpenAI em ${appUrl}/configuracoes/ia.`,
  }
}

/** Avisa o Dono por e-mail quando a clínica cruza 80/100/110% da franquia. Nunca lança. */
export async function verificarAvisosFranquia(clinicId: string, deps: AvisosDeps, now: Date): Promise<void> {
  try {
    const franquia = await deps.franquiaCentavos(clinicId)
    if (franquia <= 0) return
    const consumo = await deps.consumo(clinicId, monthStartIso(now))
    const marcos = marcosAtingidos(custoCentavos(consumo, deps.cotacao), franquia)
    if (marcos.length === 0) return
    const mes = mesDe(now)
    let destino: { clinica: string; emails: string[] } | null = null
    for (const marco of marcos) {
      if (!(await deps.reservarAviso(clinicId, mes, marco))) continue
      let enviado = false
      try {
        destino ??= await deps.destinatarios(clinicId)
        if (destino.emails.length > 0) {
          const { assunto, texto } = textoAviso(marco, destino.clinica, deps.appUrl)
          enviado = await deps.enviar({ para: destino.emails, assunto, texto })
        }
      } finally {
        if (!enviado) await deps.liberarAviso(clinicId, mes, marco)
      }
    }
  } catch (e) {
    console.error('[ia/avisos] falha ao verificar avisos da franquia:', (e as Error).message)
  }
}
