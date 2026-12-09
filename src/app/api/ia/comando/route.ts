import type { NextRequest } from 'next/server'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { COMANDO_SYSTEM, ComandoIaSchema, parseComandoBody, resolverComando } from '@/lib/ia/comando/esquema'
import { obterIa } from '@/lib/ia/conexao'
import { falhaDaIa, respostaSemIa } from '@/lib/ia/erros'
import { createAiDeps, recordUsage } from '@/lib/ia/repo'
import { withClinic } from '@/lib/ia/rotas'
import { SOMENTE_LEITURA } from '@/lib/acesso/rota'
import { normalizeMessagingConfig } from '@/lib/messaging/config'
import { todayYmd } from '@/lib/messaging/time'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  let body: unknown = null
  try {
    body = await req.json()
  } catch {
    body = null
  }
  return withClinic('comando', { modulo: 'prontuario', nivel: 'read' }, async ({ clinicId, userId, admin, acesso }) => {
    // O comando gasta IA e abre telas de escrita: clínica somente leitura (atrasada/suspensa) não usa.
    if (acesso.somenteLeitura) return { status: 403, body: { error: SOMENTE_LEITURA } }
    const p = parseComandoBody(body)
    if (!p.ok) return { status: p.status, body: { error: p.error } }

    const deps = createAiDeps(admin)
    const stored = await deps.getStored(clinicId)
    // Clínica desligou o Ok Dental (ou nunca configurou): recusa antes de chamar a IA.
    if (stored?.voice_commands !== true) return { status: 403, body: { error: 'Comando de voz desativado na clínica' } }
    const ai = await obterIa(clinicId, deps, 'consultorio')
    if (!ai.ok) return respostaSemIa(ai.motivo)

    const { data: clinica, error } = await admin
      .from('clinics')
      .select('messaging_config')
      .eq('id', clinicId)
      .maybeSingle()
    if (error) throw new Error('falha ao buscar a configuração da clínica')
    const tz = normalizeMessagingConfig(clinica?.messaging_config).timezone
    const hoje = todayYmd(new Date(), tz)
    const [y, m, d] = hoje.split('-').map(Number)
    const diaSemana = format(new Date(y, m - 1, d, 12), 'EEEE', { locale: ptBR })

    const uso = { kind: 'comando' as const, model: ai.model, fonte: ai.fonte, audio_seconds: null }
    let r
    try {
      r = await ai.client.organize({
        model: ai.model,
        schema: ComandoIaSchema,
        name: 'comando',
        system: COMANDO_SYSTEM,
        user: `Hoje: ${hoje} (${diaSemana})\n\nComando:\n${p.texto}`,
      })
    } catch (e) {
      await recordUsage(admin, clinicId, userId, { ...uso, input_tokens: null, output_tokens: null, ok: false })
      return falhaDaIa(e, ai.fonte)
    }
    await recordUsage(admin, clinicId, userId, {
      ...uso, input_tokens: r.inputTokens, output_tokens: r.outputTokens, ok: true,
    })
    return { status: 200, body: resolverComando(r.data, hoje) }
  })
}
