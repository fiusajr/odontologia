import type { NextRequest } from 'next/server'
import { withClinic } from '@/lib/ia/rotas'
import { createEquipeDeps, resolverAvaliacao } from '@/lib/avaliacao/equipe'

export const dynamic = 'force-dynamic'

export async function PATCH(req: NextRequest, rc: RouteContext<'/api/avaliacoes/[id]'>) {
  const { id } = await rc.params
  const body = await req.json().catch(() => null)
  return withClinic('avaliacoes PATCH', { modulo: 'pacientes', nivel: 'write' }, ({ clinicId, userId, admin }) =>
    resolverAvaliacao({ clinicId, userId, id, body, agora: new Date() }, createEquipeDeps(admin)),
  )
}
