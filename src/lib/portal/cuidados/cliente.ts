import type { RespostaConcluidos, ResultadoEnvio, SugestaoCuidado } from './envio'

/** Só para o navegador: importa apenas tipos de envio.ts. */
export async function pedirCuidados(treatmentIds: string[]): Promise<RespostaConcluidos | null> {
  if (treatmentIds.length === 0) return null
  try {
    const res = await fetch('/api/portal/cuidados/concluidos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ treatment_ids: treatmentIds }),
    })
    if (res.status !== 200) return null
    return (await res.json()) as RespostaConcluidos
  } catch {
    return null
  }
}

export async function enviarCuidadoCliente(input: {
  patient_id: string
  guide_id: string
  treatment_ids?: string[]
  via: 'aviso' | 'manual'
}): Promise<ResultadoEnvio | { error: string }> {
  try {
    const res = await fetch('/api/portal/cuidados/enviar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    })
    const json = (await res.json().catch(() => ({}))) as ResultadoEnvio & { error?: string }
    if (!res.ok || json.error) return { error: json.error ?? 'Não foi possível enviar os cuidados.' }
    return json
  } catch {
    return { error: 'Não foi possível enviar os cuidados. Verifique sua conexão.' }
  }
}

export type ResultadoNaTela = { texto: string; erro: boolean; copiavel: { rotulo: string; texto: string } | null }

/** O que a tela mostra depois de um envio (botão manual e aviso): mensagem e, se couber, o que copiar. */
export function resultadoNaTela(r: ResultadoEnvio | { error: string }): ResultadoNaTela {
  if ('error' in r) return { texto: r.error, erro: true, copiavel: null }
  if (r.resultado === 'enviado') return { texto: 'Cuidados enviados.', erro: false, copiavel: null }
  if (r.resultado === 'salvo_sem_whatsapp') {
    return { texto: r.aviso, erro: false, copiavel: { rotulo: 'Copiar link', texto: r.link } }
  }
  return {
    texto: 'Paciente sem acesso ao portal.',
    erro: false,
    copiavel: { rotulo: 'Copiar texto dos cuidados', texto: [r.titulo, r.corpo].join('\n\n') },
  }
}

/** Uma linha do aviso do modo automático. */
export function textoDoEnviado(e: SugestaoCuidado & ResultadoEnvio): string {
  if (e.resultado === 'enviado') return `Cuidados de ${e.titulo} enviados para ${e.paciente_nome}.`
  if (e.resultado === 'salvo_sem_whatsapp') return e.aviso
  return `${e.paciente_nome} não tem acesso ao portal; cuidados não enviados.`
}

/**
 * Espera a resposta de `pedirCuidados` por no máximo `ms`: a tela nunca fica presa num envio lento
 * (o modo automático manda o WhatsApp dentro da rota). Sem pedido ou prazo esgotado: null.
 */
export function cuidadosAte(pedido: Promise<RespostaConcluidos | null> | null, ms: number): Promise<RespostaConcluidos | null> {
  if (!pedido) return Promise.resolve(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  const prazo = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ms) })
  return Promise.race([pedido, prazo]).finally(() => clearTimeout(timer))
}
