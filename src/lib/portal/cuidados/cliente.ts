import type { RespostaConcluidos, ResultadoEnvio } from './envio'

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
