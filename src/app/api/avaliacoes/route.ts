import type { NextRequest } from 'next/server'
import { withClinic } from '@/lib/ia/rotas'
import { createEquipeDeps, listarAvaliacoes } from '@/lib/avaliacao/equipe'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  return withClinic('avaliacoes GET', { modulo: 'relatorios', nivel: 'read' }, ({ clinicId, admin, acesso }) =>
    listarAvaliacoes(
      { clinicId, params: new URL(req.url).searchParams, agora: new Date(), permissoes: acesso.permissoes },
      createEquipeDeps(admin),
    ),
  )
}
