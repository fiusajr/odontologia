'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  carregarPrimeirosPassos,
  dispensarPrimeirosPassos,
  montarPassos,
  progresso,
  type Passo,
} from '@/lib/primeiros-passos'

/** Cartão de primeiros passos da clínica nova (só para o dono; some ao concluir ou dispensar). */
export function PrimeirosPassos() {
  const [passos, setPassos] = useState<Passo[] | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [erro, setErro] = useState(false)

  useEffect(() => {
    let vivo = true
    carregarPrimeirosPassos(createClient()).then((itens) => {
      if (vivo && itens) setPassos(montarPassos(itens))
    })
    return () => {
      vivo = false
    }
  }, [])

  if (!passos) return null
  const { feitos, total } = progresso(passos)

  async function dispensar() {
    if (await dispensarPrimeirosPassos(createClient())) setPassos(null)
    else setErro(true)
  }

  return (
    <section aria-label="Primeiros passos" className="rounded-xl border border-linha bg-white p-3 md:p-4">
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-semibold text-tinta">Primeiros passos</h2>
        <div className="flex flex-1 items-center gap-2 min-w-0">
          <div className="h-1.5 flex-1 max-w-48 rounded-full bg-porcelana overflow-hidden">
            <div className="h-full bg-petroleo" style={{ width: `${total ? (feitos / total) * 100 : 0}%` }} />
          </div>
          <span className="text-xs text-tinta-2">{feitos} de {total}</span>
        </div>
        {confirmando ? (
          <div className="flex items-center gap-2 text-xs text-tinta-2">
            <span>Esconder os primeiros passos? Eles não voltam.</span>
            <button type="button" onClick={dispensar} className="font-medium text-gengiva hover:underline">Esconder</button>
            <button type="button" onClick={() => setConfirmando(false)} className="hover:underline">Cancelar</button>
          </div>
        ) : (
          <button type="button" onClick={() => setConfirmando(true)} className="text-xs text-tinta-2 hover:underline">Dispensar</button>
        )}
      </div>
      {erro && <p className="mt-1 text-xs text-gengiva">Não foi possível esconder agora. Tente de novo.</p>}
      <ul className="mt-2 grid gap-1 md:grid-cols-2">
        {passos.map((p) => (
          <li key={p.chave} className="flex items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${p.feito ? 'border-petroleo bg-petroleo text-white' : 'border-linha'}`}
            >
              {p.feito && <Check className="h-3 w-3" />}
            </span>
            {p.feito ? (
              <span className="text-tinta-2 line-through">{p.titulo}</span>
            ) : (
              <Link href={p.href} className="text-petroleo hover:underline">{p.titulo}</Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
