import type { NextRequest } from 'next/server'
import { withClinic } from '@/lib/ia/rotas'
import { processarConcluidos } from '@/lib/portal/cuidados/envio'
import { createCuidadosDeps } from '@/lib/portal/cuidados/repo'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const json = (await req.json().catch(() => null)) as { treatment_ids?: unknown } | null
  return withClinic('cuidados concluidos POST', { modulo: 'prontuario', nivel: 'write' }, ({ clinicId, userId, admin }) =>
    processarConcluidos({ clinicId, treatmentIds: json?.treatment_ids, actorId: userId }, createCuidadosDeps(admin)),
  )
}
