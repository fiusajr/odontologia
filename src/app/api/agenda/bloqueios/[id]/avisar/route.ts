import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { exigirAcesso } from '@/lib/acesso/rota'
import { createAdminClient } from '@/lib/supabase/admin'
import { isUuid } from '@/lib/ia/uuid'
import { sendManual } from '@/lib/messaging/manual'
import { createManualDeps } from '@/lib/messaging/manualDeps'
import { normalizeMessagingConfig } from '@/lib/messaging/config'
import { garantirLinkPortal } from '@/lib/portal/links'
import { normalizePortalConfig } from '@/lib/portal/config'
import type { Bloqueio } from '@/lib/agenda/bloqueios'
import { avisarAfetados, validarCorpoAviso, type ConsultaAviso, type DepsAviso } from '@/lib/agenda/aviso-bloqueio'

export const dynamic = 'force-dynamic'

const ERRO_INTERNO = { error: 'Erro interno. Tente novamente.' }
const NAO_ENCONTRADO = { error: 'Bloqueio não encontrado.' }

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

type LinhaConsulta = Omit<ConsultaAviso, 'patient' | 'professional_name'> & {
  patient: { name: string; birthdate: string | null } | null
  professional: { name: string } | null
}

function depsReais(admin: SupabaseClient): DepsAviso {
  const manual = createManualDeps(admin)
  return {
    async consultas(clinicId, ids) {
      const { data, error } = await admin
        .from('appointments')
        .select(
          'id, patient_id, professional_id, start_time, end_time, status, block_id, block_notified_at, patient:patients(name, birthdate), professional:professionals(name)',
        )
        .eq('clinic_id', clinicId)
        .in('id', ids)
      check(error)
      return ((data ?? []) as unknown as LinhaConsulta[]).map(({ patient, professional, ...c }) => ({
        ...c,
        patient: patient ?? { name: '', birthdate: null },
        professional_name: professional?.name ?? null,
      }))
    },
    async portalLigado(clinicId) {
      const cli = await admin.from('clinics').select('portal_config').eq('id', clinicId).single()
      check(cli.error)
      const plano = await admin.rpc('modulo_no_plano', { p_clinic: clinicId, p_modulo: 'portal_paciente' })
      check(plano.error)
      return normalizePortalConfig((cli.data as { portal_config: unknown }).portal_config).enabled && plano.data === true
    },
    linkPortal: async (clinicId, patientId) => (await garantirLinkPortal(admin, clinicId, patientId)).url,
    async clinica(clinicId) {
      const { data, error } = await admin.from('clinics').select('name, messaging_config').eq('id', clinicId).single()
      check(error)
      const c = data as { name: string; messaging_config: unknown }
      return { name: c.name, timezone: normalizeMessagingConfig(c.messaging_config).timezone }
    },
    enviar: (clinicId, patientId, body) => sendManual({ clinicId, patient_id: patientId, body }, manual),
    async carimbar(clinicId, bloqueioId, consultaId, agora) {
      const { error } = await admin
        .from('appointments')
        .update({ block_id: bloqueioId, block_notified_at: agora.toISOString() })
        .eq('id', consultaId)
        .eq('clinic_id', clinicId)
      check(error)
    },
  }
}

// Avisa por WhatsApp os pacientes com consulta dentro do bloqueio (sem mencionar o motivo).
export async function POST(req: NextRequest, ctx: RouteContext<'/api/agenda/bloqueios/[id]/avisar'>) {
  let clinicId: string
  try {
    const guard = await exigirAcesso({ modulo: 'agenda', nivel: 'write' })
    if (!guard.ok) return guard.response
    clinicId = guard.acesso.clinicId
  } catch (e) {
    console.error('[agenda/bloqueios/avisar] falha ao identificar a clínica:', (e as Error).message)
    return NextResponse.json(ERRO_INTERNO, { status: 500 })
  }

  const { id } = await ctx.params
  if (!isUuid(id)) return NextResponse.json(NAO_ENCONTRADO, { status: 404 })

  const corpo = validarCorpoAviso(await req.json().catch(() => null))
  if (!corpo.ok) return NextResponse.json({ error: corpo.error }, { status: 422 })

  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from('agenda_blocks')
      .select('id, clinic_id, professional_id, start_time, end_time, all_day, reason, notes')
      .eq('id', id)
      .eq('clinic_id', clinicId)
      .maybeSingle()
    check(error)
    if (!data) return NextResponse.json(NAO_ENCONTRADO, { status: 404 })

    const resultados = await avisarAfetados(
      { clinicId, bloqueio: data as Bloqueio, consultaIds: corpo.consultaIds, modelo: corpo.modelo, agora: new Date() },
      depsReais(admin),
    )
    return NextResponse.json({ resultados })
  } catch (e) {
    console.error('[agenda/bloqueios/avisar] falha:', (e as Error).message)
    return NextResponse.json(ERRO_INTERNO, { status: 500 })
  }
}
