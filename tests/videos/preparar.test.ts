import { describe, expect, test } from 'vitest'
import { exigirSemWhatsApp } from '../../scripts/videos/preparar.mjs'

/** Banco falso: responde à consulta de whatsapp_connections da clínica pedida. */
function banco(resposta: { data: unknown; error: { message: string } | null }) {
  const pedidos: string[] = []
  const db = {
    from: (tabela: string) => ({
      select: () => ({ eq: async (coluna: string, valor: string) => { pedidos.push(`${tabela}.${coluna}=${valor}`); return resposta } }),
    }),
  }
  return { db, pedidos }
}

describe('exigirSemWhatsApp', () => {
  test('passa quando a clínica não tem conexão', async () => {
    const { db, pedidos } = banco({ data: [], error: null })
    await expect(exigirSemWhatsApp(db, 'c1')).resolves.toBeUndefined()
    expect(pedidos).toEqual(['whatsapp_connections.clinic_id=c1'])
  })
  test.each(['connected', 'disconnected', 'connecting'])('para com uma conexão %s', async (status) => {
    const { db } = banco({ data: [{ status }], error: null })
    await expect(exigirSemWhatsApp(db, 'c1')).rejects.toThrow('a clínica demo tem um WhatsApp cadastrado; remova a conexão antes de gravar')
  })
  test('para quando não consegue conferir', async () => {
    const { db } = banco({ data: null, error: { message: 'sem rede' } })
    await expect(exigirSemWhatsApp(db, 'c1')).rejects.toThrow('sem rede')
  })
})
