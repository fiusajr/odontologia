'use client'

import { useState } from 'react'
import type { TratamentoPortal } from '@/lib/portal/repo'
import { ARCADAS, rotuloAria, tituloDoDente, type EstadoDente, type SorrisoView } from '@/lib/portal/sorriso'
import { dataCompleta } from './formato'
import DenteSorriso from './DenteSorriso'

const COR_NUMERO: Record<EstadoDente, string> = {
  concluido: 'text-success',
  andamento: 'text-warning',
  previsto: 'text-petroleo-medio',
}

const COR_LEGENDA: { rotulo: string; classe: string }[] = [
  { rotulo: 'Concluído', classe: 'border-success bg-success/20' },
  { rotulo: 'Em andamento', classe: 'border-warning bg-warning/20' },
  { rotulo: 'Previsto', classe: 'border-petroleo-medio bg-petroleo-100' },
]

function Selo({ t }: { t: TratamentoPortal }) {
  const feito = t.status === 'completed'
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${feito ? 'bg-petroleo-50 text-petroleo-medio' : 'bg-gengiva-50 text-gengiva-escuro'}`}>
      {feito ? (t.executado_em ? `Feito · ${dataCompleta(t.executado_em)}` : 'Feito') : t.status === 'in_progress' ? 'Em andamento' : 'Falta'}
    </span>
  )
}

function Fileira({
  dentes,
  superior,
  view,
  selecionado,
  onSelecionar,
}: {
  dentes: number[]
  superior: boolean
  view: SorrisoView
  selecionado: number | null
  onSelecionar: (n: number) => void
}) {
  const metade = dentes.length / 2
  const itens: React.ReactNode[] = []
  dentes.forEach((n, i) => {
    if (i === metade) itens.push(<div key="meio" aria-hidden="true" className="mx-0.5 w-px self-stretch bg-linha" />)
    const estado = view.estados[n] ?? null
    const numero = (
      <span className={`text-[8px] leading-none ${estado ? `font-bold ${COR_NUMERO[estado]}` : 'text-tinta-4'}`}>{n}</span>
    )
    const conteudo = (
      <>
        {superior && numero}
        <DenteSorriso n={n} estado={estado} />
        {!superior && numero}
      </>
    )
    const base = 'flex min-w-0 max-w-[22px] flex-1 flex-col items-center gap-px rounded-md py-0.5'
    itens.push(
      estado ? (
        <button
          key={n}
          type="button"
          aria-label={rotuloAria(n, estado)}
          aria-pressed={selecionado === n}
          onClick={() => onSelecionar(n)}
          className={`${base} ${selecionado === n ? 'bg-petroleo-50' : ''}`}
        >
          {conteudo}
        </button>
      ) : (
        <div key={n} aria-hidden="true" className={base}>
          {conteudo}
        </div>
      ),
    )
  })
  return <div className={`flex justify-center ${superior ? 'items-end' : 'items-start'}`}>{itens}</div>
}

export default function MeuSorriso({ view }: { view: SorrisoView }) {
  const [selecionado, setSelecionado] = useState<number | null>(null)
  const { total, concluidos, emAndamento } = view
  const selecionar = (n: number) => setSelecionado((s) => (s === n ? null : n))
  const doDente = selecionado !== null ? (view.porDente[selecionado] ?? []) : []

  return (
    <>
      <h1 className="text-base font-semibold text-tinta">Meu sorriso</h1>
      {total > 0 && (
        <section className="rounded-xl border border-linha bg-white p-3">
          <p className="mb-2 text-[13px] text-tinta">
            <b className="text-lg">{concluidos} de {total}</b> procedimentos concluídos
          </p>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-porcelana">
            <i className="block h-full bg-success" style={{ width: `${(concluidos / total) * 100}%` }} />
            <i className="block h-full bg-warning" style={{ width: `${(emAndamento / total) * 100}%` }} />
          </div>
        </section>
      )}
      <section className="rounded-xl border border-linha bg-white p-3">
        <div className="flex flex-col gap-1.5">
          <Fileira dentes={ARCADAS.superior} superior view={view} selecionado={selecionado} onSelecionar={selecionar} />
          <Fileira dentes={ARCADAS.inferior} superior={false} view={view} selecionado={selecionado} onSelecionar={selecionar} />
        </div>
        {view.mostrarLeite && (
          <>
            <h2 className="mb-1 mt-3 text-center text-[11px] font-semibold uppercase tracking-wide text-tinta-3">Dentes de leite</h2>
            <div className="flex flex-col gap-1.5">
              <Fileira dentes={ARCADAS.leiteSuperior} superior view={view} selecionado={selecionado} onSelecionar={selecionar} />
              <Fileira dentes={ARCADAS.leiteInferior} superior={false} view={view} selecionado={selecionado} onSelecionar={selecionar} />
            </div>
          </>
        )}
        <ul className="mt-2.5 flex justify-center gap-3 text-[11px] text-tinta-3">
          {COR_LEGENDA.map((l) => (
            <li key={l.rotulo} className="flex items-center gap-1">
              <span aria-hidden="true" className={`inline-block size-[9px] rounded-[3px] border ${l.classe}`} />
              {l.rotulo}
            </li>
          ))}
        </ul>
        <div aria-live="polite">
          {selecionado === null ? (
            <p className="mt-2 text-center text-[11px] text-tinta-4">
              {total > 0 ? 'Toque num dente colorido para ver o que foi feito nele.' : 'Seu plano de tratamento aparecerá aqui.'}
            </p>
          ) : (
            <section className="mt-2.5 border-t border-porcelana pt-2.5">
              <h3 className="mb-1 text-[13px] font-semibold text-tinta">{tituloDoDente(selecionado)}</h3>
              <ul>
                {doDente.map((t) => (
                  <li key={t.id} className="flex items-start justify-between gap-2 border-t border-porcelana py-2 text-xs first:border-t-0">
                    <span className="min-w-0 break-words text-tinta">{t.procedure}</span>
                    <Selo t={t} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </section>
    </>
  )
}
