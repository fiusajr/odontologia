'use client'

import { useEffect, useRef, useState } from 'react'
import { ModalBase, CaixaErro, btnPriCls, btnSecCls } from '@/components/estoque/ModalBase'
import { enviarCuidadoCliente, resultadoNaTela, type ResultadoNaTela } from '@/lib/portal/cuidados/cliente'
import type { SugestaoCuidado } from '@/lib/portal/cuidados/envio'

const FECHA_ENVIADO_MS = 1_500

/** Pergunta se envia os cuidados de um guia ao paciente (um aviso por vez, depois da baixa de material). */
export function AvisoCuidados({ sugestao, onFechar }: { sugestao: SugestaoCuidado; onFechar(): void }) {
  const [enviando, setEnviando] = useState(false)
  const [tela, setTela] = useState<ResultadoNaTela | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  async function enviar() {
    if (enviando) return
    setEnviando(true)
    setTela(null)
    const r = await enviarCuidadoCliente({
      patient_id: sugestao.patient_id,
      guide_id: sugestao.guide_id,
      treatment_ids: sugestao.treatment_ids,
      via: 'aviso',
    })
    setTela(resultadoNaTela(r))
    setEnviando(false)
    if (!('error' in r) && r.resultado === 'enviado') timer.current = setTimeout(onFechar, FECHA_ENVIADO_MS)
  }

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto)
      setTela({ texto: 'Copiado.', erro: false, copiavel: null })
    } catch {
      setTela((t) => (t ? { ...t, texto: 'Não foi possível copiar.', erro: true } : t))
    }
  }

  // Envio concluído (com ou sem WhatsApp): só resta fechar ou copiar.
  const concluido = tela !== null && (!tela.erro || tela.copiavel !== null)
  const copiavel = tela?.copiavel ?? null

  return (
    <ModalBase
      titulo="Cuidados após o procedimento"
      bloqueado={enviando}
      onClose={onFechar}
      rodape={
        concluido ? (
          <button type="button" className={btnSecCls} onClick={onFechar}>Fechar</button>
        ) : (
          <>
            <button type="button" className={btnSecCls} disabled={enviando} onClick={onFechar}>Agora não</button>
            <button type="button" className={btnPriCls} disabled={enviando} onClick={() => void enviar()}>
              {enviando ? 'Enviando...' : 'Enviar'}
            </button>
          </>
        )
      }
    >
      {concluido ? (
        <>
          <p role="status" className={`text-sm ${tela.erro ? 'text-red-700' : 'text-tinta-2'}`}>{tela.texto}</p>
          {copiavel && (
            <button type="button" className={btnSecCls} onClick={() => void copiar(copiavel.texto)}>
              {copiavel.rotulo}
            </button>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-tinta">
            Enviar cuidados de <strong>{sugestao.titulo}</strong> para <strong>{sugestao.paciente_nome}</strong>?
          </p>
          {tela?.erro && <CaixaErro>{tela.texto}</CaixaErro>}
        </>
      )}
    </ModalBase>
  )
}
