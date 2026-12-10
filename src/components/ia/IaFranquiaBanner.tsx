'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { AlertTriangle, X } from 'lucide-react'
import { usePode } from '@/lib/acesso/tela'
import { faixaFranquia } from '@/lib/ia/telaIa'

const POLL_MS = 5 * 60_000
const SETTINGS_PATH = '/configuracoes/ia'
/** Escondido pelo X: volta quando a aba é fechada e aberta de novo. */
const CHAVE_OCULTO = 'aviso-ia-franquia-oculto'

type Faixa = NonNullable<ReturnType<typeof faixaFranquia>>

/** Faixa (uma linha) quando a franquia da IA incluída no plano está perto do fim ou acabou. O X esconde até fechar a aba. */
export function IaFranquiaBanner() {
  const pathname = usePathname()
  const podeConfig = usePode('configuracoes', 'read')
  const [faixa, setFaixa] = useState<Faixa | null>(null)
  const [oculto, setOculto] = useState(() => typeof window !== 'undefined' && sessionStorage.getItem(CHAVE_OCULTO) === '1')

  useEffect(() => {
    if (!podeConfig) return
    let active = true
    async function check() {
      try {
        const res = await fetch('/api/ia/conexao', { cache: 'no-store' })
        if (!res.ok) return // erros: sem alteração
        const data = await res.json()
        if (active) setFaixa(faixaFranquia(data))
      } catch {
        // falha de rede: ignora silenciosamente
      }
    }
    check()
    const timer = setInterval(check, POLL_MS)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [podeConfig])

  if (!podeConfig || !faixa || oculto || pathname?.startsWith(SETTINGS_PATH)) return null

  function esconder() {
    sessionStorage.setItem(CHAVE_OCULTO, '1')
    setOculto(true)
  }

  const cor = faixa.nivel === 'atencao' ? 'bg-warning text-tinta' : 'bg-destructive text-white'
  const hover = faixa.nivel === 'atencao' ? 'hover:bg-black/10' : 'hover:bg-white/15'

  return (
    <div
      role="alert"
      className={`fixed inset-x-3 md:left-[236px] bottom-[7.75rem] md:bottom-16 z-40 mx-auto w-fit max-w-[calc(100%-1.5rem)] md:max-w-2xl rounded-full shadow-lg ${cor} text-xs md:text-sm pl-3 pr-1 py-1 flex items-center gap-2`}
    >
      <AlertTriangle className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
      <span className="truncate">{faixa.texto}</span>
      <Link href={SETTINGS_PATH} className="shrink-0 font-semibold underline underline-offset-2 hover:opacity-90">
        Ver detalhes
      </Link>
      <button type="button" onClick={esconder} aria-label="Esconder aviso" title="Esconder até fechar esta aba"
        className={`shrink-0 p-1.5 rounded-full ${hover}`}>
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
