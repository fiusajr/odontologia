import { createAdminClient } from '@/lib/supabase/admin'
import { createAvaliacaoDeps } from '@/lib/avaliacao/repo'
import { clicarGoogle } from '@/lib/avaliacao/publico'
import { INTERNAL_ERROR, publicJson } from '@/lib/orcamentos/publicoHttp'

export const dynamic = 'force-dynamic'

export async function POST(_req: Request, ctx: RouteContext<'/a/[token]/api/google'>) {
  try {
    const { token } = await ctx.params
    const r = await clicarGoogle(token, new Date(), createAvaliacaoDeps(createAdminClient()))
    return publicJson(r.body, r.status)
  } catch (e) {
    console.error('[a/google] falha:', (e as Error).message)
    return publicJson({ error: INTERNAL_ERROR }, 500)
  }
}
