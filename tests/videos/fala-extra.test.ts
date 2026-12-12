import { describe, it, expect } from 'vitest'
import { criarFalaExtra } from '../../scripts/videos/motor.mjs'

describe('criarFalaExtra', () => {
  it('tira do vídeo o tempo de gerar a voz do dentista (cache vazio)', async () => {
    let relogio = 10
    const cortes: { ini: number; fim: number }[] = []
    const falasExtras: { t: number; arquivo: string }[] = []
    const semEspera = async <T,>(fn: () => Promise<T>, { manter = 0.4 } = {}) => {
      const ini = relogio + manter
      const r = await fn()
      if (relogio > ini) cortes.push({ ini, fim: relogio })
      return r
    }
    const falaExtra = criarFalaExtra({
      falar: async () => { relogio += 4; return { arquivo: 'd.mp3', segundos: 2 } },
      agora: () => relogio,
      T0: () => 0,
      pausa: async (ms: number) => { relogio += ms / 1000 },
      semEspera,
      falasExtras,
      dirVoz: 'cache',
    })
    const seg = await falaExtra('Confirma', 'voz')
    expect(seg).toBe(2)
    expect(cortes).toEqual([{ ini: 10, fim: 14 }])
    expect(falasExtras).toEqual([{ t: 14, arquivo: 'd.mp3' }])
  })
})
