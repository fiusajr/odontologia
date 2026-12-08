import type { NextRequest } from 'next/server'
import { withClinic } from '@/lib/ia/rotas'
import { salvarGuia } from '@/lib/portal/cuidados/envio'
import { createGuiasDeps, listarGuias } from '@/lib/portal/cuidados/repo'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withClinic('cuidados guias GET', { modulo: 'configuracoes', nivel: 'read' }, async ({ clinicId, admin }) => ({
    status: 200,
    body: { guias: await listarGuias(admin, clinicId) },
  }))
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  return withClinic('cuidados guias POST', { modulo: 'configuracoes', nivel: 'write' }, ({ clinicId, admin }) =>
    salvarGuia({ clinicId, id: null, body }, createGuiasDeps(admin)),
  )
}
