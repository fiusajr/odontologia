import { createAdminClient } from '@/lib/supabase/admin'
import { createAvaliacaoDeps } from '@/lib/avaliacao/repo'
import { enviarComentario } from '@/lib/avaliacao/publico'
import { INTERNAL_ERROR, publicJson } from '@/lib/orcamentos/publicoHttp'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, ctx: RouteContext<'/a/[token]/api/comentario'>) {
  try {
    const { token } = await ctx.params
    const body: unknown = await req.json().catch(() => null)
    const r = await enviarComentario(token, body, new Date(), createAvaliacaoDeps(createAdminClient()))
    return publicJson(r.body, r.status)
  } catch (e) {
    console.error('[a/comentario] falha:', (e as Error).message)
    return publicJson({ error: INTERNAL_ERROR }, 500)
  }
}
