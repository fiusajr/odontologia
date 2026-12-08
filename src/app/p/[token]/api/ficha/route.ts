import { rotaFicha } from '@/lib/portal/rotasAgenda'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, ctx: RouteContext<'/p/[token]/api/ficha'>) {
  const { token } = await ctx.params
  return rotaFicha(req, token)
}
