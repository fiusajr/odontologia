'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Sparkles, X } from 'lucide-react'
import { useClinicStore } from '@/store/clinicStore'
import { useIaStatus } from '@/components/ia/useIaStatus'

/** Dispensado uma vez, para sempre neste navegador. */
const CHAVE_VISTO = 'aviso-ia-incluida-visto'

/** Cartão único para o Dono: a IA agora vem incluída no plano (e quem processa os dados). */
export function AvisoIaIncluida() {
  const isOwner = useClinicStore((s) => s.isOwner)
  const { incluida } = useIaStatus()
  const [visto, setVisto] = useState(() => typeof window !== 'undefined' && localStorage.getItem(CHAVE_VISTO) === '1')

  if (!isOwner || !incluida || visto) return null

  function dispensar() {
    localStorage.setItem(CHAVE_VISTO, '1')
    setVisto(true)
  }

  return (
    <div role="status" className="mx-4 md:mx-6 mt-4 print:hidden rounded-xl border border-petroleo-200 bg-petroleo-50 p-4 flex items-start gap-3">
      <Sparkles className="w-5 h-5 text-petroleo shrink-0 mt-0.5" />
      <p className="flex-1 text-sm text-tinta">
        A inteligência artificial agora vem incluída no seu plano, sem precisar de conta na OpenAI. Ela é fornecida pela
        OpenAI, que processa os áudios e textos enviados para a IA em nome do Sistema Dental.{' '}
        <Link href="/ajuda#ia" className="font-medium text-petroleo underline underline-offset-2 hover:text-petroleo-escuro">
          Saiba mais
        </Link>
      </p>
      <button type="button" onClick={dispensar} aria-label="Dispensar aviso"
        className="shrink-0 p-1 rounded-lg text-tinta-3 hover:bg-petroleo-100">
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
