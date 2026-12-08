'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { TextoCuidado } from '@/components/cuidados/TextoCuidado'
import type { GuiaCuidado } from '@/lib/portal/cuidados/regras'

const cardCls = 'bg-white rounded-xl border border-linha p-5 space-y-4'
const errCls = 'text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2'
const fieldCls = 'w-full px-3 py-2 rounded-lg border border-linha text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-petroleo disabled:opacity-50'
const smallBtn = 'px-3 py-1.5 rounded-lg border border-linha text-xs font-medium text-tinta-2 hover:bg-porcelana transition-colors disabled:opacity-50'
const primaryBtn = 'h-10 px-5 rounded-lg bg-petroleo text-white text-sm font-medium hover:bg-petroleo-escuro transition-colors disabled:opacity-50'

type Rascunho = { id: string | null; titulo: string; palavras: string; exclusoes: string; corpo: string }
const VAZIO: Rascunho = { id: null, titulo: '', palavras: '', exclusoes: '', corpo: '' }

/** Fica dentro do formulário da página: a chave grava no mesmo PUT; os guias gravam por conta própria (sem <form> aqui). */
export function SecaoCuidados({
  automatico,
  onAutomatico,
  somenteLeitura,
}: {
  automatico: boolean
  onAutomatico: (v: boolean) => void
  somenteLeitura: boolean
}) {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const [guias, setGuias] = useState<GuiaCuidado[] | null>(null)
  const [erroLista, setErroLista] = useState('')
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    try {
      const res = await fetch('/api/portal/cuidados/guias', { cache: 'no-store' })
      const json = (await res.json().catch(() => ({}))) as { guias?: GuiaCuidado[]; error?: string }
      if (!mounted.current) return
      if (!res.ok || !json.guias) {
        setErroLista(json.error ?? 'Não foi possível carregar os guias.')
        return
      }
      setErroLista('')
      setGuias(json.guias)
    } catch {
      if (mounted.current) setErroLista('Não foi possível carregar os guias. Verifique sua conexão.')
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(carregar, 0)
    return () => clearTimeout(t)
  }, [carregar])

  async function chamar(url: string, method: 'POST' | 'PATCH', body: unknown): Promise<boolean> {
    setOcupado(true)
    try {
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = (await res.json().catch(() => ({}))) as { error?: string }
      if (!mounted.current) return false
      if (!res.ok) {
        setErro(json.error ?? 'Não foi possível salvar o guia.')
        return false
      }
      setErro('')
      await carregar()
      return true
    } catch {
      if (mounted.current) setErro('Não foi possível salvar o guia. Verifique sua conexão.')
      return false
    } finally {
      if (mounted.current) setOcupado(false)
    }
  }

  async function salvar() {
    if (!rascunho || ocupado) return
    const dados = { titulo: rascunho.titulo, palavras_chave: rascunho.palavras, exclusoes: rascunho.exclusoes, corpo: rascunho.corpo }
    const ok = rascunho.id
      ? await chamar(`/api/portal/cuidados/guias/${rascunho.id}`, 'PATCH', dados)
      : await chamar('/api/portal/cuidados/guias', 'POST', dados)
    if (ok && mounted.current) setRascunho(null)
  }

  async function alternar(g: GuiaCuidado) {
    if (ocupado) return
    setRascunho(null)
    await chamar(`/api/portal/cuidados/guias/${g.id}`, 'PATCH', { ativo: !g.ativo })
  }

  function editar(g: GuiaCuidado) {
    setErro('')
    setRascunho({ id: g.id, titulo: g.titulo, palavras: g.palavras_chave.join(', '), exclusoes: g.exclusoes.join(', '), corpo: g.corpo })
  }

  const trava = somenteLeitura || ocupado

  return (
    <div className={cardCls}>
      <p className="text-sm font-medium text-tinta">Cuidados após o procedimento</p>
      <label className="flex items-center justify-between gap-3 text-sm text-tinta">
        Enviar cuidados automaticamente ao concluir o procedimento
        <input type="checkbox" role="switch" checked={automatico} disabled={somenteLeitura}
          onChange={e => onAutomatico(e.target.checked)} className="w-5 h-5 accent-petroleo shrink-0" />
      </label>

      {erroLista && <p className={errCls}>{erroLista}</p>}
      {!guias && !erroLista && <p className="text-sm text-tinta-3">Carregando...</p>}
      {guias && guias.length === 0 && <p className="text-sm text-tinta-3">Nenhum guia cadastrado.</p>}
      {guias && guias.map(g => (
        <div key={g.id} className="flex items-start justify-between gap-3 border-t border-linha pt-3">
          <div className="min-w-0">
            <p className="text-sm text-tinta font-medium">
              {g.titulo}
              {!g.ativo && <span className="ml-2 text-xs font-normal text-tinta-3 bg-porcelana-2 rounded px-1.5 py-0.5">Inativo</span>}
            </p>
            <p className="text-xs text-tinta-3 break-words">{g.palavras_chave.join(', ')}</p>
          </div>
          {!somenteLeitura && (
            <div className="flex gap-2 shrink-0">
              <button type="button" className={smallBtn} disabled={ocupado} onClick={() => editar(g)}>Editar</button>
              <button type="button" className={smallBtn} disabled={ocupado} onClick={() => void alternar(g)}>
                {g.ativo ? 'Desativar' : 'Ativar'}
              </button>
            </div>
          )}
        </div>
      ))}

      {!somenteLeitura && !rascunho && (
        <button type="button" className={smallBtn} onClick={() => { setErro(''); setRascunho(VAZIO) }}>Novo guia</button>
      )}

      {rascunho && (
        <div
          className="space-y-3 border-t border-linha pt-3"
          onKeyDown={e => {
            // Enter num campo do guia não pode enviar o formulário do portal.
            if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'text') e.preventDefault()
          }}
        >
          <div>
            <label htmlFor="guia-titulo" className="block text-xs text-tinta-3 mb-1">Título</label>
            <input id="guia-titulo" className={fieldCls} value={rascunho.titulo} disabled={trava} maxLength={60}
              onChange={e => setRascunho({ ...rascunho, titulo: e.target.value })} />
          </div>
          <div>
            <label htmlFor="guia-palavras" className="block text-xs text-tinta-3 mb-1">Palavras-chave (separadas por vírgula)</label>
            <input id="guia-palavras" className={fieldCls} value={rascunho.palavras} disabled={trava}
              onChange={e => setRascunho({ ...rascunho, palavras: e.target.value })} />
          </div>
          <div>
            <label htmlFor="guia-exclusoes" className="block text-xs text-tinta-3 mb-1">Exclusões (separadas por vírgula)</label>
            <input id="guia-exclusoes" className={fieldCls} value={rascunho.exclusoes} disabled={trava}
              onChange={e => setRascunho({ ...rascunho, exclusoes: e.target.value })} />
          </div>
          <div>
            <label htmlFor="guia-corpo" className="block text-xs text-tinta-3 mb-1">Texto dos cuidados</label>
            <textarea id="guia-corpo" rows={8} className={fieldCls} value={rascunho.corpo} disabled={trava} maxLength={4000}
              onChange={e => setRascunho({ ...rascunho, corpo: e.target.value })} />
            <p className="text-xs text-tinta-3 mt-1">
              Use **negrito**, linhas começando com &quot;- &quot; para listas e uma linha em branco entre parágrafos.
            </p>
          </div>
          {rascunho.corpo.trim() && (
            <div className="rounded-lg border border-linha bg-porcelana-2 p-3">
              <p className="text-xs text-tinta-3 mb-2">Prévia</p>
              <TextoCuidado corpo={rascunho.corpo} />
            </div>
          )}
          {erro && <p className={errCls}>{erro}</p>}
          <div className="flex gap-2">
            <button type="button" className={primaryBtn} disabled={trava} onClick={() => void salvar()}>
              {ocupado ? 'Salvando...' : 'Salvar guia'}
            </button>
            <button type="button" className={smallBtn} disabled={ocupado} onClick={() => { setRascunho(null); setErro('') }}>Cancelar</button>
          </div>
        </div>
      )}
      {!rascunho && erro && <p className={errCls}>{erro}</p>}
    </div>
  )
}
