'use client'

import { useState } from 'react'
import { COMENTARIO_MAX } from '@/lib/avaliacao/regras'
import { etapaAposComentario, etapaAposNota, type Etapa } from '@/lib/avaliacao/etapas'

const ERRO = 'Não foi possível enviar. Tente novamente.'

type Props = {
  token: string
  clinicaNome: string
  googleUrl: string | null
  /** Nota baixa já dada e comentário ainda não enviado. */
  comentarioPendente?: boolean
  /** Link no prazo e já respondido: abre no agradecimento (com o Google, se houver). */
  jaRespondida?: boolean
}

export default function TelaAvaliacao({ token, clinicaNome, googleUrl: googleInicial, comentarioPendente, jaRespondida }: Props) {
  const [etapa, setEtapa] = useState<Etapa>(jaRespondida ? 'jaRespondida' : comentarioPendente ? 'comentario' : 'nota')
  const [nota, setNota] = useState<number | null>(null)
  const [googleUrl, setGoogleUrl] = useState<string | null>(googleInicial)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function post(rota: string, corpo?: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
    const res = await fetch(`/a/${token}/api/${rota}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>
    return { status: res.status, body }
  }

  async function darNota(n: number) {
    if (ocupado) return
    setOcupado(true)
    setErro(null)
    setNota(n)
    try {
      const r = await post('nota', { nota: n })
      const proxima = etapaAposNota(r.status, r.body.baixa === true)
      if (r.status === 200) setGoogleUrl(typeof r.body.googleUrl === 'string' ? r.body.googleUrl : null)
      if (proxima) {
        setEtapa(proxima)
      } else {
        setNota(null)
        setErro(ERRO)
      }
    } catch {
      setNota(null)
      setErro(ERRO)
    } finally {
      setOcupado(false)
    }
  }

  async function enviarComentario() {
    if (ocupado) return
    // o comentário é opcional: sem texto, só agradece
    if (texto.trim() === '') {
      setEtapa('obrigadoBaixa')
      return
    }
    setOcupado(true)
    setErro(null)
    try {
      const r = await post('comentario', { texto })
      const proxima = etapaAposComentario(r.status)
      if (proxima) setEtapa(proxima)
      else setErro(r.status === 422 && typeof r.body.error === 'string' ? r.body.error : ERRO)
    } catch {
      setErro(ERRO)
    } finally {
      setOcupado(false)
    }
  }

  function abrirGoogle() {
    if (!googleUrl) return
    // abre já no clique (sem esperar a rede, para o navegador não bloquear) e registra em segundo plano
    window.open(googleUrl, '_blank', 'noopener')
    fetch(`/a/${token}/api/google`, { method: 'POST', keepalive: true }).catch(() => undefined)
  }

  return (
    <main className="min-h-full bg-porcelana-2 px-4 py-8">
      <div className="mx-auto w-full max-w-lg rounded-xl border border-linha bg-white p-6 text-center">
        <p className="text-sm font-medium text-tinta-3">{clinicaNome}</p>

        {etapa === 'nota' && (
          <>
            <h1 className="mt-2 text-xl font-semibold text-tinta">Como foi sua consulta?</h1>
            <div className="mt-6 flex justify-center gap-1" role="group" aria-label="Nota da consulta">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`Nota ${n} de 5`}
                  aria-pressed={nota === n}
                  disabled={ocupado}
                  onClick={() => darNota(n)}
                  className={`flex h-14 w-14 items-center justify-center rounded-xl text-5xl leading-none transition-colors focus-visible:outline-2 focus-visible:outline-petroleo disabled:opacity-60 ${
                    nota !== null && n <= nota ? 'text-warning' : 'text-linha-forte hover:text-warning'
                  }`}
                >
                  <span aria-hidden="true">★</span>
                </button>
              ))}
            </div>
            <p className="mt-3 text-xs text-tinta-4">Toque numa estrela: 1 é ruim e 5 é ótimo.</p>
          </>
        )}

        {etapa === 'comentario' && (
          <>
            <h1 className="mt-2 text-lg font-semibold text-tinta">Sentimos muito. Conte o que aconteceu — a clínica vai entrar em contato.</h1>
            <label htmlFor="comentario" className="sr-only">
              O que aconteceu
            </label>
            <textarea
              id="comentario"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={COMENTARIO_MAX}
              rows={5}
              className="mt-4 w-full rounded-xl border border-linha-forte p-3 text-left text-sm text-tinta focus:border-petroleo focus:outline-none"
            />
            <p className="mt-1 text-right text-xs text-tinta-4">
              {texto.length}/{COMENTARIO_MAX}
            </p>
            <button
              type="button"
              disabled={ocupado}
              onClick={enviarComentario}
              className="mt-3 w-full rounded-xl bg-petroleo px-5 py-3 text-sm font-medium text-white hover:bg-petroleo-escuro disabled:opacity-60"
            >
              {ocupado ? 'Enviando…' : 'Enviar'}
            </button>
          </>
        )}

        {etapa === 'obrigadoBaixa' && (
          <>
            <h1 className="mt-2 text-lg font-semibold text-tinta">Obrigado! A clínica vai entrar em contato.</h1>
            {googleUrl && (
              <button
                type="button"
                onClick={abrirGoogle}
                className="mt-5 w-full rounded-xl border border-petroleo px-5 py-3 text-sm font-medium text-petroleo hover:bg-petroleo-50"
              >
                Se quiser, avalie também no Google
              </button>
            )}
          </>
        )}

        {etapa === 'obrigadoAlta' &&
          (googleUrl ? (
            <>
              <h1 className="mt-2 text-lg font-semibold text-tinta">Que bom! Pode contar isso no Google? Leva menos de um minuto.</h1>
              <button
                type="button"
                onClick={abrirGoogle}
                className="mt-5 w-full rounded-xl bg-petroleo px-5 py-3 text-sm font-medium text-white hover:bg-petroleo-escuro"
              >
                Avaliar no Google
              </button>
            </>
          ) : (
            <h1 className="mt-2 text-lg font-semibold text-tinta">Obrigado pela sua avaliação!</h1>
          ))}

        {etapa === 'jaRespondida' && (
          <>
            <h1 className="mt-2 text-lg font-semibold text-tinta">Obrigado pela sua avaliação!</h1>
            {googleUrl && (
              <button
                type="button"
                onClick={abrirGoogle}
                className="mt-5 w-full rounded-xl bg-petroleo px-5 py-3 text-sm font-medium text-white hover:bg-petroleo-escuro"
              >
                Avaliar no Google
              </button>
            )}
          </>
        )}

        {etapa === 'indisponivel' && (
          <h1 className="mt-2 text-lg font-semibold text-tinta">Este link de avaliação não está mais disponível</h1>
        )}

        {erro && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {erro}
          </p>
        )}
      </div>
    </main>
  )
}
