'use client'

import { useEffect, useState } from 'react'

/** `conectado` = a IA existe para a clínica (chave própria ou incluída no plano, mesmo que a franquia tenha acabado). */
export function useIaStatus(): { conectado: boolean; incluida: boolean; carregando: boolean } {
  const [state, setState] = useState({ conectado: false, incluida: false, carregando: true })

  useEffect(() => {
    let vivo = true
    fetch('/api/ia/conexao')
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (vivo) setState({ conectado: !!j?.conectado, incluida: j?.franquia?.incluida === true, carregando: false })
      })
      .catch(() => {
        if (vivo) setState({ conectado: false, incluida: false, carregando: false })
      })
    return () => {
      vivo = false
    }
  }, [])

  return state
}
