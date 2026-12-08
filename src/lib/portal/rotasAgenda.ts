import { cookies } from 'next/headers'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { publicJson, INTERNAL_ERROR } from '@/lib/orcamentos/publicoHttp'
import { abrirSessao, type SessaoPortal } from './contexto'
import { createPortalAgendaDeps, createPortalDeps, type PortalAgendaDeps } from './repo'
import { nomeCookie } from './sessao'
import { createFichaDeps } from './ficha/repo'
import { enviarFicha } from './ficha/envio'
import { consultarHorarios, executarAcao, lerAcao, lerPedidoHorarios, ERRO_BLOQUEADA, ERRO_PEDIDO, type Resposta } from './agenda'

const SEM_SESSAO = 'Sua sessão terminou. Abra o link de novo.'

/** Abre a sessão do cookie e executa `fn`; sem sessão → 401, clínica bloqueada → 403. Toda resposta sai por publicJson. */
export async function comSessaoPortal(
  rotulo: string,
  token: string,
  fn: (sessao: SessaoPortal, admin: SupabaseClient, agora: Date) => Promise<Resposta>,
) {
  try {
    const admin = createAdminClient()
    const jar = await cookies()
    const agora = new Date()
    const r = await abrirSessao(token, jar.get(nomeCookie())?.value, agora, createPortalDeps(admin), process.env.PORTAL_SECRET)
    if (r.kind !== 'sessao') return publicJson({ error: SEM_SESSAO }, 401)
    // Clínica bloqueada: nada do portal funciona, antes de qualquer outra checagem.
    if (r.sessao.somenteLeitura) return publicJson({ error: ERRO_BLOQUEADA }, 403)
    const out = await fn(r.sessao, admin, agora)
    return publicJson(out.body, out.status)
  } catch (e) {
    console.error(`[portal/${rotulo}] falha:`, (e as Error).message)
    return publicJson({ error: INTERNAL_ERROR }, 500)
  }
}

function comSessao(
  rotulo: string,
  token: string,
  fn: (sessao: SessaoPortal, deps: PortalAgendaDeps, agora: Date) => Promise<Resposta>,
) {
  return comSessaoPortal(`agenda/${rotulo}`, token, (sessao, admin, agora) => fn(sessao, createPortalAgendaDeps(admin), agora))
}

export async function rotaAcao(tipo: 'confirmar' | 'desmarcar' | 'remarcar' | 'marcar', req: Request, token: string) {
  const acao = lerAcao(tipo, await req.json().catch(() => null))
  return comSessao(tipo, token, async (sessao, deps, agora) =>
    acao ? executarAcao(acao, sessao, agora, deps) : { status: 422, body: { error: ERRO_PEDIDO } })
}

export async function rotaHorarios(req: NextRequest, token: string) {
  const pedido = lerPedidoHorarios(req.nextUrl.searchParams)
  return comSessao('horarios', token, async (sessao, deps, agora) =>
    pedido ? consultarHorarios(pedido, sessao, agora, deps) : { status: 422, body: { error: ERRO_PEDIDO } })
}

export async function rotaFicha(req: Request, token: string) {
  const corpo = await req.json().catch(() => null)
  return comSessaoPortal('ficha', token, (sessao, admin, agora) =>
    enviarFicha(corpo, sessao, agora, createFichaDeps(admin)))
}
