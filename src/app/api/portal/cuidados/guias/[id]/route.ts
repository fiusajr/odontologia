import type { NextRequest } from 'next/server'
import { withClinic } from '@/lib/ia/rotas'
import { salvarGuia } from '@/lib/portal/cuidados/envio'
import { createGuiasDeps } from '@/lib/portal/cuidados/repo'

export const dynamic = 'force-dynamic'

export async function PATCH(req: NextRequest, rc: RouteContext<'/api/portal/cuidados/guias/[id]'>) {
  const { id } = await rc.params
  const body = await req.json().catch(() => null)
  return withClinic('cuidados guia PATCH', { modulo: 'configuracoes', nivel: 'write' }, ({ clinicId, admin }) =>
    salvarGuia({ clinicId, id, body }, createGuiasDeps(admin)),
  )
}
