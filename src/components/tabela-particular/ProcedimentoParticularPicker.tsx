'use client'

import { useState, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils'
import { buscarProcedimentosParticulares } from '@/lib/tabela-particular/dados'
import type { ProcedimentoParticular } from '@/lib/tabela-particular/tipos'

interface Props {
  clinicId: string
  text: string
  onText: (v: string) => void
  onPick: (p: ProcedimentoParticular) => void
  placeholder: string
  required?: boolean
  /** Altura do campo; padrão h-10 (modais de tratamento). */
  inputClassName?: string
}

export function ProcedimentoParticularPicker({ clinicId, text, onText, onPick, placeholder, required, inputClassName = 'h-10' }: Props) {
  const [results, setResults] = useState<ProcedimentoParticular[]>([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seq = useRef(0)

  function search(q: string) {
    if (timer.current) clearTimeout(timer.current)
    const mine = ++seq.current
    timer.current = setTimeout(async () => {
      setSearching(true)
      let data: ProcedimentoParticular[] = []
      try {
        data = await buscarProcedimentosParticulares(createClient(), clinicId, q)
      } catch {
        data = []
      }
      if (mine !== seq.current) return
      setResults(data)
      setSearching(false)
    }, 250)
  }

  return (
    <div className="relative">
      <input
        type="text" value={text} required={required}
        onChange={e => { onText(e.target.value); setOpen(true); search(e.target.value) }}
        onFocus={() => { setOpen(true); search(text) }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className={`w-full ${inputClassName} px-3 rounded-lg border border-linha text-sm focus:outline-none focus:ring-2 focus:ring-petroleo`}
      />
      {open && (
        <div className="absolute z-20 left-0 right-0 mt-1 bg-white border border-linha rounded-lg shadow-lg max-h-56 overflow-y-auto">
          {searching ? (
            <p className="px-3 py-2 text-xs text-tinta-4">Buscando...</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-xs text-tinta-4">Nenhum procedimento na tabela particular.</p>
          ) : (
            results.map(p => (
              <button
                key={p.id} type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => { onPick(p); setOpen(false) }}
                className="w-full text-left px-3 py-2 text-sm hover:bg-porcelana flex items-center justify-between gap-3"
              >
                <span className="min-w-0 truncate text-tinta">{p.name}</span>
                <span className="text-xs text-tinta-3 shrink-0">
                  {p.value === null ? 'sem valor' : formatCurrency(p.value)}
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
