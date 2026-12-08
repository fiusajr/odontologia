'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { create } from 'zustand'
import { textoDoEnviado } from '@/lib/portal/cuidados/cliente'
import type { ResultadoEnvio, SugestaoCuidado } from '@/lib/portal/cuidados/envio'

type Enviado = SugestaoCuidado & ResultadoEnvio

const SOME_MS = 5_000

/** Aviso fixo no canto com o que o modo automático enviou; some sozinho depois de 5 s. */
export function AvisoEnviados({ enviados, onFechar }: { enviados: Enviado[]; onFechar(): void }) {
  const fecharRef = useRef(onFechar)
  useEffect(() => { fecharRef.current = onFechar })
  useEffect(() => {
    const t = setTimeout(() => fecharRef.current(), SOME_MS)
    return () => clearTimeout(t)
  }, [])

  return (
    <div role="status" className="flex items-start gap-3 max-w-sm rounded-xl border border-linha bg-white px-4 py-3 shadow-lg">
      <ul className="flex-1 space-y-1 text-sm text-tinta">
        {enviados.map((e) => (
          <li key={`${e.patient_id}:${e.guide_id}`}>{textoDoEnviado(e)}</li>
        ))}
      </ul>
      <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 -m-1 rounded-full text-tinta-4 hover:bg-porcelana hover:text-tinta-2">
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}

// O aviso precisa sobreviver à janela que o pediu (a evolução fecha logo depois de salvar):
// quem pede só registra aqui, e o layout mostra.
type LoteEnviados = { id: number; enviados: Enviado[] }

const useAvisosEnviados = create<{ lotes: LoteEnviados[] }>(() => ({ lotes: [] }))
let proximoLote = 0

/** Mostra o aviso do modo automático (lista vazia não mostra nada). */
export function mostrarAvisoEnviados(enviados: Enviado[]): void {
  if (enviados.length === 0) return
  const id = ++proximoLote
  useAvisosEnviados.setState((s) => ({ lotes: [...s.lotes, { id, enviados }] }))
}

/** Montado uma vez no layout do painel: os avisos do modo automático, no canto inferior direito. */
export function AvisosEnviadosNaTela() {
  const lotes = useAvisosEnviados((s) => s.lotes)
  if (lotes.length === 0) return null
  return (
    <div className="fixed right-4 bottom-20 md:bottom-4 z-[80] flex flex-col items-end gap-2 max-w-[calc(100vw-2rem)] print:hidden">
      {lotes.map((l) => (
        <AvisoEnviados
          key={l.id}
          enviados={l.enviados}
          onFechar={() => useAvisosEnviados.setState((s) => ({ lotes: s.lotes.filter((x) => x.id !== l.id) }))}
        />
      ))}
    </div>
  )
}
