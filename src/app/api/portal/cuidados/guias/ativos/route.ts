import { withClinic } from '@/lib/ia/rotas'
import { listarGuiasAtivos } from '@/lib/portal/cuidados/repo'

export const dynamic = 'force-dynamic'

export async function GET() {
  return withClinic('cuidados guias ativos', { modulo: 'prontuario', nivel: 'read' }, async ({ clinicId, admin }) => ({
    status: 200,
    body: { guias: await listarGuiasAtivos(admin, clinicId) },
  }))
}
