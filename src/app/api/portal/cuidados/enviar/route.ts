import type { NextRequest } from 'next/server'
import { withClinic } from '@/lib/ia/rotas'
import { enviarPelaEquipe } from '@/lib/portal/cuidados/envio'
import { createCuidadosDeps } from '@/lib/portal/cuidados/repo'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  return withClinic('cuidados enviar POST', { modulo: 'prontuario', nivel: 'write' }, ({ clinicId, userId, admin }) =>
    enviarPelaEquipe({ clinicId, actorId: userId, body }, createCuidadosDeps(admin)),
  )
}
