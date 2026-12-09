'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, MessageCircle } from 'lucide-react'
import { mesAnterior, mesDe, primeiroDia, rotuloMes, ultimoDia } from '@/lib/comissoes/periodo'
import type { Filtro, ItemAvaliacao, RespostaAvaliacoes } from '@/lib/avaliacao/equipe'
import { waMe } from '@/lib/portal/whatsapp'
import { pctInteiro } from '@/components/relatorios/CartaoIndicador'

function proximoMes(mes: string): string {
  const [y, m] = mes.split('-').map(Number)
  const d = new Date(Date.UTC(y, m, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** AAAA-MM-DD -> DD/MM/AAAA */
function dataBr(ymd: string): string {
  const [y, m, d] = ymd.split('-')
  return `${d}/${m}/${y}`
}

/** null = deixar o servidor escolher (mês corrente no fuso da clínica; "Para retornar" se houver alguma, de qualquer mês). */
type Consulta = { mes: string | null; filtro: Filtro | null }

function Cartao({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="bg-white rounded-xl border border-linha p-5">
      <span className="text-sm text-tinta-3">{titulo}</span>
      <div className="text-2xl font-bold text-tinta mt-2">{valor}</div>
    </div>
  )
}

function Estrelas({ nota }: { nota: number }) {
  return (
    <span className="text-base tracking-tight" role="img" aria-label={`Nota ${nota} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} aria-hidden="true" className={i <= nota ? 'text-warning' : 'text-linha-forte'}>★</span>
      ))}
    </span>
  )
}

function Item({ item, podeResolver, onResolver }: {
  item: ItemAvaliacao
  podeResolver: boolean
  onResolver: (id: string) => Promise<string | null>
}) {
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const whats = item.paraRetornar ? waMe(item.paciente.whatsapp) : null

  async function resolver() {
    if (salvando) return
    setSalvando(true)
    setErro('')
    const e = await onResolver(item.id)
    setSalvando(false)
    if (e) setErro(e)
  }

  return (
    <li className="bg-white rounded-xl border border-linha p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href={`/pacientes/${item.paciente.id}`} className="font-semibold text-tinta hover:text-petroleo hover:underline">
              {item.paciente.nome || 'Paciente'}
            </Link>
            <Estrelas nota={item.rating} />
          </div>
          <p className="text-sm text-tinta-3 mt-0.5">
            Consulta em {dataBr(item.appointment_date)}
            {item.dentista ? ` · ${item.dentista}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {item.paraRetornar && <span className="px-2 py-0.5 rounded-full bg-destructive/10 text-destructive font-medium">Para retornar</span>}
          {item.resolved_at && <span className="px-2 py-0.5 rounded-full bg-success/15 text-tinta font-medium">Resolvida</span>}
          {item.google_clicked_at && <span className="px-2 py-0.5 rounded-full bg-petroleo-50 text-petroleo font-medium">Foi ao Google</span>}
        </div>
      </div>

      {item.comment && (
        <p className="mt-3 text-sm text-tinta whitespace-pre-wrap break-words bg-porcelana rounded-lg px-3 py-2">{item.comment}</p>
      )}

      {item.paraRetornar && (whats || podeResolver) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {whats && (
            <a href={whats} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-linha text-petroleo hover:bg-petroleo-50">
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          )}
          {podeResolver && (
            <button type="button" onClick={resolver} disabled={salvando}
              className="px-3 py-1.5 rounded-lg text-sm font-medium bg-petroleo text-white hover:bg-petroleo-escuro disabled:opacity-50 disabled:cursor-not-allowed">
              {salvando ? 'Salvando...' : 'Marcar como resolvida'}
            </button>
          )}
        </div>
      )}
      {erro && <p role="alert" className="mt-2 text-sm text-destructive">{erro}</p>}
    </li>
  )
}

export default function AvaliacoesPage() {
  const [consulta, setConsulta] = useState<Consulta>({ mes: null, filtro: null })
  const [recarga, setRecarga] = useState(0)
  const [dados, setDados] = useState<RespostaAvaliacoes | null>(null)
  const [mesAtual, setMesAtual] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const seq = useRef(0)

  useEffect(() => {
    const mine = ++seq.current
    const qs = new URLSearchParams()
    if (consulta.mes) {
      qs.set('de', primeiroDia(consulta.mes))
      qs.set('ate', ultimoDia(consulta.mes))
    }
    if (consulta.filtro) qs.set('filtro', consulta.filtro)
    fetch(`/api/avaliacoes?${qs}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (mine !== seq.current) return
        if (!res.ok) {
          setErro(typeof json.error === 'string' ? json.error : 'Não foi possível carregar as avaliações')
          return
        }
        const r = json as RespostaAvaliacoes
        setErro('')
        setDados(r)
        if (!consulta.mes) setMesAtual((m) => m ?? mesDe(r.de))
      })
      .catch(() => {
        if (mine === seq.current) setErro('Não foi possível carregar as avaliações. Verifique a conexão.')
      })
  }, [consulta, recarga])

  const mes = dados ? mesDe(dados.de) : consulta.mes
  const filtro = dados?.filtro ?? consulta.filtro

  function irParaMes(m: string) {
    setDados(null)
    setConsulta({ mes: m, filtro: null })
  }

  function escolherFiltro(f: Filtro) {
    if (!mes || f === filtro) return
    setDados(null)
    setConsulta({ mes, filtro: f })
  }

  async function resolver(id: string): Promise<string | null> {
    try {
      const res = await fetch(`/api/avaliacoes/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolvida: true }),
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        return typeof json.error === 'string' ? json.error : 'Não foi possível marcar como resolvida'
      }
    } catch {
      return 'Não foi possível marcar como resolvida. Verifique a conexão.'
    }
    if (mes && filtro) setConsulta({ mes, filtro })
    setRecarga((n) => n + 1)
    return null
  }

  const r = dados?.resumo
  const media = r?.media == null ? '—' : r.media.toFixed(1).replace('.', ',')

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div>
        <Link href="/relatorios" className="inline-flex items-center gap-1 text-sm text-tinta-3 hover:text-tinta">
          <ChevronLeft className="w-4 h-4" /> Relatórios
        </Link>
        <h1 className="text-2xl sm:text-[26px] font-semibold text-tinta leading-tight mt-1">Avaliações</h1>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => mes && irParaMes(mesAnterior(mes))} aria-label="Mês anterior" disabled={!mes}
            className="p-1.5 rounded-lg hover:bg-porcelana text-tinta-3 disabled:opacity-40">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-base font-semibold text-tinta w-28 text-center">{mes ? rotuloMes(mes) : '—'}</span>
          <button onClick={() => mes && irParaMes(proximoMes(mes))} aria-label="Próximo mês"
            disabled={!mes || !mesAtual || mes >= mesAtual}
            className="p-1.5 rounded-lg hover:bg-porcelana text-tinta-3 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="inline-flex rounded-lg border border-linha bg-white p-0.5" role="group" aria-label="Filtro">
          {([['retornar', 'Para retornar'], ['todas', 'Todas']] as const).map(([f, rotulo]) => (
            <button key={f} type="button" onClick={() => escolherFiltro(f)} aria-pressed={filtro === f}
              className={`px-3 py-1.5 rounded-md text-sm font-medium ${filtro === f ? 'bg-petroleo text-white' : 'text-tinta-3 hover:text-tinta'}`}>
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      {erro && <p role="alert" className="text-sm text-destructive bg-destructive/10 border border-destructive/30 rounded-lg px-3 py-2">{erro}</p>}

      {!dados && !erro && (
        <div className="flex items-center justify-center py-16">
          <div className="w-6 h-6 border-2 border-petroleo border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {dados && r && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <Cartao titulo="Nota média" valor={media} />
            <Cartao titulo="Respostas" valor={String(r.respostas)} />
            <Cartao titulo="Taxa de resposta" valor={pctInteiro(r.taxa)} />
            <Cartao titulo="Foram ao Google" valor={String(r.google)} />
            <Cartao titulo="Para retornar" valor={String(r.paraRetornar)} />
          </div>

          {dados.itens.length === 0 ? (
            <p className="text-sm text-tinta-3 bg-white rounded-xl border border-linha px-4 py-6 text-center">
              {filtro === 'retornar' ? 'Nenhuma avaliação para retornar.' : 'Nenhuma avaliação respondida neste mês.'}
            </p>
          ) : (
            <ul className="space-y-3">
              {dados.itens.map((item) => (
                <Item key={item.id} item={item} podeResolver={dados.podeResolver} onResolver={resolver} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
