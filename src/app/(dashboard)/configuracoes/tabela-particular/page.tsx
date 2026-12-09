'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import Link from 'next/link'
import { ChevronLeft, Plus, Search } from 'lucide-react'
import { usePode, useSomenteLeitura } from '@/lib/acesso/tela'
import { useClinicStore } from '@/store/clinicStore'
import { createClient } from '@/lib/supabase/client'
import type { ProcedimentoParticular } from '@/lib/tabela-particular/tipos'
import { CATEGORIAS, agruparPorCategoria, resumoValores } from '@/lib/tabela-particular/categorias'
import { atualizarProcedimento, carregarTabela, criarProcedimento } from '@/lib/tabela-particular/dados'

const ERRO_CARREGAR = 'Não foi possível carregar a tabela particular. Tente de novo.'
const ERRO_VALOR_INVALIDO = 'Valor inválido. Digite só números, por exemplo 150,00.'
const OUTROS = 'Outros'

const inputCls =
  'w-full h-10 px-3 rounded-lg border border-linha text-sm text-tinta bg-white focus:outline-none focus:ring-2 focus:ring-petroleo'
const btnPrimario =
  'h-10 px-5 rounded-lg bg-petroleo text-white text-sm font-medium hover:bg-petroleo-escuro transition-colors disabled:opacity-50'
const btnSecundario =
  'h-10 px-4 rounded-lg border border-linha text-sm font-medium text-tinta-2 hover:bg-porcelana transition-colors disabled:opacity-50'

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Vazio vira null; aceita vírgula decimal; texto que não é número vira undefined (erro). */
function lerValor(txt: string): number | null | undefined {
  const t = txt.trim().replace(/^R\$\s*/i, '').replace(',', '.')
  if (t === '') return null
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : undefined
}

function valorParaCampo(v: number | null): string {
  return v === null ? '' : v.toFixed(2).replace('.', ',')
}

function LinhaProcedimento({
  item,
  podeEditar,
  busy,
  onSalvarValor,
  onRenomear,
  onAlternar,
}: {
  item: ProcedimentoParticular
  podeEditar: boolean
  busy: boolean
  onSalvarValor: (item: ProcedimentoParticular, valor: number | null) => Promise<boolean>
  onRenomear: (item: ProcedimentoParticular, nome: string) => Promise<boolean>
  onAlternar: (item: ProcedimentoParticular) => void
}) {
  const [valor, setValor] = useState(valorParaCampo(item.value))
  const [erroValor, setErroValor] = useState('')
  const [renomeando, setRenomeando] = useState(false)
  const [nome, setNome] = useState(item.name)

  async function confirmarValor() {
    const n = lerValor(valor)
    if (n === undefined) { setErroValor(ERRO_VALOR_INVALIDO); return }
    setErroValor('')
    if (n === item.value) { setValor(valorParaCampo(n)); return }
    const ok = await onSalvarValor(item, n)
    if (ok) setValor(valorParaCampo(n))
  }

  async function confirmarNome(e: React.FormEvent) {
    e.preventDefault()
    if (await onRenomear(item, nome)) setRenomeando(false)
  }

  if (renomeando) {
    return (
      <li className="px-5 py-3">
        <form onSubmit={confirmarNome} className="flex flex-wrap items-center gap-2">
          <input
            autoFocus
            aria-label="Novo nome do procedimento"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={`${inputCls} flex-1 min-w-[12rem]`}
          />
          <button type="button" disabled={busy} onClick={() => { setRenomeando(false); setNome(item.name) }} className={btnSecundario}>
            Cancelar
          </button>
          <button type="submit" disabled={busy} className={btnPrimario}>Salvar</button>
        </form>
      </li>
    )
  }

  return (
    <li className="px-5 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <p className={`flex-1 min-w-[10rem] text-sm font-medium truncate ${item.active ? 'text-tinta' : 'text-tinta-3'}`}>{item.name}</p>
        {item.value === null && item.active && (
          <span className="text-xs text-tinta-3 bg-porcelana rounded-full px-2 py-0.5">valor não definido</span>
        )}
        {podeEditar ? (
          <label className="flex items-center gap-1.5 text-sm text-tinta-3">
            R$
            <input
              inputMode="decimal"
              aria-label={`Valor de ${item.name}`}
              value={valor}
              disabled={busy}
              placeholder="0,00"
              onChange={(e) => { setValor(e.target.value); setErroValor('') }}
              onBlur={() => void confirmarValor()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              className="w-28 h-10 px-3 rounded-lg border border-linha text-sm text-tinta bg-white text-right focus:outline-none focus:ring-2 focus:ring-petroleo"
            />
          </label>
        ) : (
          item.value !== null && <span className="text-sm text-tinta">R$ {valorParaCampo(item.value)}</span>
        )}
        {podeEditar && (
          <>
            <button type="button" disabled={busy} onClick={() => { setNome(item.name); setRenomeando(true) }} aria-label={`Renomear ${item.name}`} className={btnSecundario}>
              Renomear
            </button>
            <button type="button" disabled={busy} onClick={() => onAlternar(item)} aria-label={`${item.active ? 'Desativar' : 'Reativar'} ${item.name}`} className={btnSecundario}>
              {item.active ? 'Desativar' : 'Reativar'}
            </button>
          </>
        )}
      </div>
      {erroValor && <p role="alert" className="text-xs text-red-600 mt-1 text-right">{erroValor}</p>}
    </li>
  )
}

export default function TabelaParticularPage() {
  const somenteLeitura = useSomenteLeitura()
  const podeEditar = usePode('configuracoes', 'write') && !somenteLeitura
  const clinicId = useClinicStore((s) => s.clinicId)
  const sb = useMemo(() => createClient(), [])

  const [itens, setItens] = useState<ProcedimentoParticular[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erroCarga, setErroCarga] = useState(false)
  const [busy, setBusy] = useState(false)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [mostrarDesativados, setMostrarDesativados] = useState(false)

  const [criando, setCriando] = useState(false)
  const [novoNome, setNovoNome] = useState('')
  const [novaCategoria, setNovaCategoria] = useState(CATEGORIAS[0])
  const [novoValor, setNovoValor] = useState('')
  const [erroNovoValor, setErroNovoValor] = useState('')

  const carregar = useCallback(async () => {
    if (!clinicId) return
    setCarregando(true)
    setErroCarga(false)
    try {
      setItens(await carregarTabela(sb, clinicId))
    } catch (e) {
      console.error('[tabela-particular] carregar', e)
      setErroCarga(true)
    } finally {
      setCarregando(false)
    }
  }, [sb, clinicId])

  useEffect(() => {
    if (!clinicId) return
    let vivo = true
    carregarTabela(sb, clinicId)
      .then((l) => { if (vivo) setItens(l) })
      .catch((e) => {
        console.error('[tabela-particular] carregar', e)
        if (vivo) setErroCarga(true)
      })
      .finally(() => { if (vivo) setCarregando(false) })
    return () => { vivo = false }
  }, [sb, clinicId])

  const resumo = useMemo(() => resumoValores(itens), [itens])
  const filtrados = useMemo(() => {
    const q = semAcento(busca.trim())
    return q ? itens.filter((i) => semAcento(i.name).includes(q)) : itens
  }, [itens, busca])
  const gruposAtivos = useMemo(() => agruparPorCategoria(filtrados.filter((i) => i.active)), [filtrados])
  const gruposDesativados = useMemo(() => agruparPorCategoria(filtrados.filter((i) => !i.active)), [filtrados])
  const qtdDesativados = filtrados.filter((i) => !i.active).length

  function aplicar(id: string, patch: Partial<ProcedimentoParticular>) {
    setItens((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  }

  async function salvarValor(item: ProcedimentoParticular, valor: number | null): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    setErro('')
    const r = await atualizarProcedimento(sb, item.id, { value: valor })
    if (r.ok) aplicar(item.id, { value: valor })
    else setErro(r.erro)
    setBusy(false)
    return r.ok
  }

  async function renomear(item: ProcedimentoParticular, nome: string): Promise<boolean> {
    if (busy) return false
    setBusy(true)
    setErro('')
    const r = await atualizarProcedimento(sb, item.id, { name: nome })
    if (r.ok) aplicar(item.id, { name: nome.trim() })
    else setErro(r.erro)
    setBusy(false)
    return r.ok
  }

  async function alternar(item: ProcedimentoParticular) {
    if (busy) return
    setBusy(true)
    setErro('')
    const r = await atualizarProcedimento(sb, item.id, { active: !item.active })
    if (r.ok) aplicar(item.id, { active: !item.active })
    else setErro(r.erro)
    setBusy(false)
  }

  function abrirCriar() {
    setErro('')
    setNovoNome('')
    setNovaCategoria(CATEGORIAS[0])
    setNovoValor('')
    setErroNovoValor('')
    setCriando(true)
  }

  async function criar(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !clinicId) return
    const valor = lerValor(novoValor)
    if (valor === undefined) { setErroNovoValor(ERRO_VALOR_INVALIDO); return }
    setBusy(true)
    setErro('')
    const r = await criarProcedimento(sb, clinicId, {
      name: novoNome,
      category: novaCategoria === OUTROS ? null : novaCategoria,
      value: valor,
    })
    if (r.ok) {
      setCriando(false)
      await carregar()
    } else {
      setErro(r.erro)
    }
    setBusy(false)
  }

  function renderGrupos(grupos: ReturnType<typeof agruparPorCategoria>) {
    return grupos.map((g) => (
      <section key={g.categoria}>
        <h2 className="text-xs font-semibold uppercase tracking-wide text-tinta-3 mb-2">{g.categoria}</h2>
        <ul className="bg-white rounded-xl ring-1 ring-linha divide-y divide-linha">
          {g.itens.map((it) => (
            <LinhaProcedimento
              key={`${it.id}:${it.value ?? "-"}`}
              item={it}
              podeEditar={podeEditar}
              busy={busy}
              onSalvarValor={salvarValor}
              onRenomear={renomear}
              onAlternar={(i) => void alternar(i)}
            />
          ))}
        </ul>
      </section>
    ))
  }

  return (
    <div className="p-6 max-w-3xl">
      <div className="flex items-start gap-3 mb-6">
        <Link href="/configuracoes" className="mt-0.5 p-1.5 rounded-lg hover:bg-porcelana text-tinta-3" aria-label="Voltar para Configurações">
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-[26px] font-semibold text-tinta leading-tight">Tabela particular</h1>
          {!carregando && !erroCarga && (
            <p className="text-sm text-tinta-3">{resumo.comValor} de {resumo.total} com valor definido</p>
          )}
        </div>
        {podeEditar && !carregando && !erroCarga && !criando && (
          <button type="button" onClick={abrirCriar} className={`${btnPrimario} flex items-center gap-1.5 shrink-0`}>
            <Plus aria-hidden="true" className="w-4 h-4" />
            Novo procedimento
          </button>
        )}
      </div>

      <div className="space-y-4">
        {podeEditar && criando && (
          <form onSubmit={criar} className="bg-white rounded-xl ring-1 ring-linha p-5 space-y-3">
            <h2 className="text-sm font-semibold text-tinta">Novo procedimento</h2>
            <input
              autoFocus
              aria-label="Nome do novo procedimento"
              placeholder="Nome do procedimento"
              value={novoNome}
              onChange={(e) => { setNovoNome(e.target.value); setErro('') }}
              className={inputCls}
            />
            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Categoria"
                value={novaCategoria}
                onChange={(e) => setNovaCategoria(e.target.value)}
                className={`${inputCls} flex-1 min-w-[10rem]`}
              >
                {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                <option value={OUTROS}>{OUTROS}</option>
              </select>
              <label className="flex items-center gap-1.5 text-sm text-tinta-3">
                R$
                <input
                  inputMode="decimal"
                  aria-label="Valor (opcional)"
                  placeholder="Valor (opcional)"
                  value={novoValor}
                  onChange={(e) => { setNovoValor(e.target.value); setErroNovoValor('') }}
                  className={`${inputCls} w-40 text-right`}
                />
              </label>
            </div>
            {erroNovoValor && <p role="alert" className="text-xs text-red-600">{erroNovoValor}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => { setCriando(false); setErro('') }} className={btnSecundario}>
                Cancelar
              </button>
              <button type="submit" disabled={busy} className={btnPrimario}>
                {busy ? 'Criando...' : 'Criar'}
              </button>
            </div>
          </form>
        )}

        {erro && <p role="alert" className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p>}

        {carregando ? (
          <div className="flex justify-center py-16">
            <div className="w-7 h-7 border-2 border-petroleo border-t-transparent rounded-full animate-spin" />
          </div>
        ) : erroCarga ? (
          <div role="alert" className="bg-white rounded-xl ring-1 ring-linha px-5 py-6 space-y-3">
            <p className="text-sm text-red-600">{ERRO_CARREGAR}</p>
            <button type="button" onClick={() => void carregar()} className={btnSecundario}>
              Tentar de novo
            </button>
          </div>
        ) : itens.length === 0 ? (
          <p className="text-sm text-tinta-3 bg-white rounded-xl ring-1 ring-linha px-5 py-6">
            {podeEditar ? 'Nenhum procedimento cadastrado. Crie o primeiro em "Novo procedimento".' : 'Nenhum procedimento cadastrado.'}
          </p>
        ) : (
          <>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-tinta-3 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Buscar procedimento"
                placeholder="Buscar procedimento"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className={`${inputCls} pl-9`}
              />
            </div>

            {gruposAtivos.length === 0 && qtdDesativados === 0 && (
              <p className="text-sm text-tinta-3 bg-white rounded-xl ring-1 ring-linha px-5 py-6">Nenhum procedimento encontrado.</p>
            )}

            {renderGrupos(gruposAtivos)}

            {qtdDesativados > 0 && (
              <div className="space-y-3">
                <button
                  type="button"
                  aria-expanded={mostrarDesativados}
                  onClick={() => setMostrarDesativados((v) => !v)}
                  className="text-sm font-medium text-tinta-2 hover:text-tinta"
                >
                  Desativados ({qtdDesativados}) {mostrarDesativados ? '▲' : '▼'}
                </button>
                {mostrarDesativados && renderGrupos(gruposDesativados)}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
