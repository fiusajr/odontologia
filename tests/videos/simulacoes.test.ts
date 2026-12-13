import { describe, expect, test } from 'vitest'
import {
  eventoFala, filaRespostas, CONEXAO_SIMULADA, respostaAviso, respostaEnvioOrcamento, simularWhatsApp,
} from '../../scripts/videos/simulacoes.mjs'

describe('eventoFala', () => {
  test('é um resultado final com a frase no formato do Chrome', () => {
    const e = eventoFala('Ok Dental, salvar')
    expect(e.resultIndex).toBe(0)
    expect(e.results[0].isFinal).toBe(true)
    expect(e.results[0][0].transcript).toBe('Ok Dental, salvar')
    expect(e.results.length).toBe(1)
  })
})

describe('filaRespostas', () => {
  test('devolve na ordem e depois repete a última', () => {
    const proxima = filaRespostas(['a', 'b'])
    expect([proxima(), proxima(), proxima()]).toEqual(['a', 'b', 'b'])
  })
  test('fila vazia devolve undefined', () => {
    expect(filaRespostas([])()).toBeUndefined()
  })
})

describe('CONEXAO_SIMULADA', () => {
  test('liga a IA e o Ok Dental', () => {
    expect(CONEXAO_SIMULADA.conectado).toBe(true)
    expect(CONEXAO_SIMULADA.vozComando).toBe(true)
  })
})

describe('respostaOrganizar', () => {
  test('monta o texto com os títulos do sistema e omite seções vazias', async () => {
    const { respostaOrganizar } = await import('../../scripts/videos/simulacoes.mjs')
    const r = respostaOrganizar({ motivo: 'Dor', procedimentos: 'Restauração', observacoes: '', proximos_passos: null })
    expect(r.texto).toBe('Motivo\nDor\n\nProcedimentos realizados\nRestauração')
    expect(r.sugestoes).toEqual([])
  })
})

describe('respostaAviso', () => {
  test('diz que todas as consultas pedidas foram avisadas, na ordem', () => {
    expect(respostaAviso({ consultaIds: ['a', 'b'] })).toEqual({ resultados: [{ id: 'a', ok: true }, { id: 'b', ok: true }] })
  })
})

describe('respostaEnvioOrcamento', () => {
  const url = 'http://x/orcamento/abc'
  test('troca o aviso de WhatsApp desconectado por enviado', () => {
    const r = { url, sent: false, warning: 'WhatsApp desconectado. O link foi criado: copie e envie por outro meio.' }
    expect(respostaEnvioOrcamento(r)).toEqual({ url, sent: true })
  })
  test('outro aviso volta igual', () => {
    const r = { url, sent: false, warning: 'Paciente sem telefone. O link foi criado: copie e envie por outro meio.' }
    expect(respostaEnvioOrcamento(r)).toEqual(r)
  })
  test('erro do servidor volta igual', () => {
    expect(respostaEnvioOrcamento({ error: 'Orçamento vazio' })).toEqual({ error: 'Orçamento vazio' })
    expect(respostaEnvioOrcamento(null)).toBeNull()
  })
})

describe('simularWhatsApp', () => {
  type Rota = { request: () => { method: () => string; postDataJSON: () => unknown }; fulfill: (r: { status?: number; body?: string; response?: unknown; json?: unknown }) => Promise<void>; continue: () => void; fetch: () => Promise<unknown> }

  /** Contexto falso: guarda as rotas e responde `pedir(caminho)` como o navegador faria (a última registrada vence). */
  function contexto(servidor: unknown = {}) {
    const rotas: { re: RegExp; fn: (r: Rota) => Promise<void> }[] = []
    const aoServidor: string[] = []
    const ctx = {
      route: async (glob: string, fn: (r: Rota) => Promise<void>) => {
        const re = glob.split('**').map((p) => p.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*')
        rotas.push({ re: new RegExp(`^${re}$`), fn })
      },
    }
    async function pedir(caminho: string, corpo: unknown = null) {
      const achada = rotas.findLast((r) => r.re.test(`http://localhost:3000${caminho}`))
      if (!achada) { aoServidor.push(caminho); return { semRota: true } }
      let saida: { status: number; corpo: unknown } | undefined
      await achada.fn({
        request: () => ({ method: () => 'POST', postDataJSON: () => corpo }),
        fulfill: async (r) => { saida = { status: r.status ?? 200, corpo: r.json ?? JSON.parse(r.body ?? 'null') } },
        continue: () => { aoServidor.push(caminho) },
        fetch: async () => { aoServidor.push(caminho); return { status: () => 200, json: async () => servidor } },
      })
      return saida
    }
    return { ctx, pedir, aoServidor }
  }

  test('conectado desde o início', async () => {
    const { ctx, pedir } = contexto()
    await simularWhatsApp(ctx)
    expect(await pedir('/api/whatsapp/status')).toEqual({ status: 200, corpo: { status: 'connected', phone: null, everConnected: true } })
  })

  test('desconectado até chamar conectar()', async () => {
    const { ctx, pedir } = contexto()
    const w = await simularWhatsApp(ctx, { conectado: false })
    expect(await pedir('/api/whatsapp/status')).toEqual({ status: 200, corpo: { status: 'disconnected', phone: null, everConnected: false } })
    w.conectar()
    expect(await pedir('/api/whatsapp/status')).toMatchObject({ corpo: { status: 'connected', everConnected: true } })
  })

  test('nenhuma rota de envio chega ao servidor', async () => {
    const { ctx, pedir, aoServidor } = contexto()
    await simularWhatsApp(ctx)
    for (const r of ['/api/messages/send', '/api/messages/abc/retry', '/api/whatsapp/connect', '/api/whatsapp/disconnect']) {
      expect(await pedir(r, {}), r).toMatchObject({ status: 200 })
    }
    expect(await pedir('/api/agenda/bloqueios/abc/avisar', { consultaIds: ['a'] })).toEqual({ status: 200, corpo: { resultados: [{ id: 'a', ok: true }] } })
    expect(aoServidor).toEqual([])
  })

  test('o envio do orçamento passa pelo servidor e volta como enviado', async () => {
    const { ctx, pedir, aoServidor } = contexto({ url: 'u', sent: false, warning: 'WhatsApp desconectado. O link foi criado.' })
    await simularWhatsApp(ctx)
    expect(await pedir('/api/orcamentos/abc/enviar', {})).toEqual({ status: 200, corpo: { url: 'u', sent: true } })
    expect(aoServidor).toEqual(['/api/orcamentos/abc/enviar'])
  })
})
