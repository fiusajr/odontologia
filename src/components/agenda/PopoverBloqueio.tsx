'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CalendarOff, CalendarPlus, Edit2, FileText, Trash2, X } from 'lucide-react'
import { topoDentroDaJanela } from '@/lib/ui/posicaoMenu'
import { MOTIVOS_BLOQUEIO, textoPeriodoBloqueio, type Bloqueio } from '@/lib/agenda/bloqueios'

interface PopoverBloqueioProps {
  bloqueio: Bloqueio
  /** "Férias · Dra. Helena" ou "Evento · Clínica". */
  rotulo: string
  /** Fuso da clínica, para mostrar o período. */
  timezone: string
  /** Onde abrir (o ponto clicado na faixa). Sem ele, abre no meio da tela. */
  anchorRect?: DOMRect
  /** Sem escrita na agenda, o popover só mostra os dados. */
  podeEditar: boolean
  onEditar: () => void
  /** Chamado depois da confirmação no próprio popover; a página apaga e recarrega. */
  onExcluir: () => Promise<void>
  onMarcarMesmoAssim: () => void
  onFechar: () => void
}

const POP_W = 300
const MARGEM = 10

export function PopoverBloqueio({
  bloqueio, rotulo, timezone, anchorRect, podeEditar, onEditar, onExcluir, onMarcarMesmoAssim, onFechar,
}: PopoverBloqueioProps) {
  const popRef = useRef<HTMLDivElement>(null)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)
  const [excluindo, setExcluindo] = useState(false)

  // Fecha ao clicar fora (com um pequeno atraso para o próprio clique que abriu não fechar).
  useEffect(() => {
    function aoClicar(e: MouseEvent) {
      if (popRef.current && !popRef.current.contains(e.target as Node)) onFechar()
    }
    const timer = setTimeout(() => document.addEventListener('mousedown', aoClicar), 50)
    return () => { clearTimeout(timer); document.removeEventListener('mousedown', aoClicar) }
  }, [onFechar])

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', aoTeclar)
    return () => document.removeEventListener('keydown', aoTeclar)
  }, [onFechar])

  // Ao lado do clique (à direita se couber), sem passar do fim da janela; a altura é medida antes de aparecer.
  useLayoutEffect(() => {
    const pop = popRef.current
    if (!pop) return
    const vw = window.innerWidth
    let left: number
    let topo: number
    if (anchorRect) {
      left = anchorRect.right + MARGEM
      if (left + POP_W > vw - MARGEM) left = anchorRect.left - POP_W - MARGEM
      topo = anchorRect.top
    } else {
      left = (vw - POP_W) / 2
      topo = (window.innerHeight - pop.offsetHeight) / 2
    }
    pop.style.left = `${Math.max(MARGEM, Math.min(left, vw - POP_W - MARGEM))}px`
    pop.style.top = `${topoDentroDaJanela(topo, pop.offsetHeight, window.innerHeight)}px`
    pop.style.visibility = 'visible'
  }, [anchorRect, confirmarExclusao])

  async function excluir() {
    setExcluindo(true)
    try {
      await onExcluir()
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <div
      ref={popRef}
      role="dialog"
      aria-label={`Bloqueio: ${rotulo}`}
      className="invisible fixed z-50 bg-white rounded-xl shadow-2xl border border-linha overflow-x-hidden overflow-y-auto max-h-[calc(100vh-16px)]"
      style={{ width: POP_W, maxWidth: `calc(100vw - ${MARGEM * 2}px)` }}
    >
      <div className="h-1 w-full bg-linha-forte" />
      <div className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-porcelana text-tinta-2 ring-1 ring-inset ring-linha">
              <CalendarOff className="w-3 h-3" aria-hidden="true" />
              {MOTIVOS_BLOQUEIO[bloqueio.reason]}
            </span>
            <p className="mt-1.5 text-sm font-semibold text-tinta truncate">{rotulo}</p>
          </div>
          <button onClick={onFechar} aria-label="Fechar" className="p-1 rounded text-tinta-3 hover:text-tinta shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-tinta-2 tabular-nums">{textoPeriodoBloqueio(bloqueio, timezone)}</p>

        {bloqueio.notes && (
          <p className="flex items-start gap-2 text-sm text-tinta-3">
            <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words whitespace-pre-line">{bloqueio.notes}</span>
          </p>
        )}

        {podeEditar && (
          <div className="pt-1 space-y-2">
            <button
              type="button"
              onClick={onMarcarMesmoAssim}
              className="w-full flex items-center justify-center gap-1.5 h-9 rounded-lg bg-petroleo text-white text-sm font-medium hover:bg-petroleo-escuro transition-colors"
            >
              <CalendarPlus className="w-4 h-4" />
              Marcar consulta neste horário
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onEditar}
                className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg border border-linha text-sm font-medium text-tinta hover:bg-porcelana transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5" />
                Editar
              </button>
              <button
                type="button"
                onClick={() => setConfirmarExclusao(true)}
                disabled={confirmarExclusao}
                className="flex-1 flex items-center justify-center gap-1.5 h-9 rounded-lg border border-linha text-sm font-medium text-gengiva-escuro hover:bg-gengiva-50 transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir
              </button>
            </div>
            {confirmarExclusao && (
              <div className="rounded-lg bg-gengiva-50 px-3 py-2 flex items-center gap-3 text-xs">
                <span className="text-tinta-2 flex-1">Excluir este bloqueio?</span>
                <button
                  type="button"
                  autoFocus
                  onClick={() => void excluir()}
                  disabled={excluindo}
                  className="font-semibold text-gengiva-escuro hover:underline disabled:opacity-50"
                >
                  {excluindo ? 'Excluindo...' : 'Sim, excluir'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmarExclusao(false)}
                  disabled={excluindo}
                  className="text-tinta-3 hover:underline"
                >
                  Não
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
