import { describe, expect, it, vi } from 'vitest'
import {
  clicarGoogle,
  enviarComentario,
  enviarNota,
  telaAvaliacao,
  type AvaliacaoDeps,
} from '@/lib/avaliacao/publico'
import { etapaAposComentario, etapaAposNota } from '@/lib/avaliacao/etapas'
import { createAvaliacaoDeps } from '@/lib/avaliacao/repo'
import { rotaSemLogin } from '@/lib/auth/rotaSemLogin'
import { fakeAdmin } from '../fakeSupabase'

const AGORA = new Date('2026-12-08T15:00:00.000Z')
const TOKEN = 'a'.repeat(43)
const GOOGLE = 'https://g.page/r/clinica-exemplo/review'

type Linha = {
  id: string
  token: string
  rating: number | null
  comment: string | null
  expires_at: string
  google_clicked_at: string | null
  // dados que existem no banco e nunca podem sair numa resposta
  paciente: string
  dentista: string
}

/** Deps falsas com estado em memória e o mesmo "where" das deps reais. */
function falsas(opts: { linha?: Partial<Linha> | null; google?: string | null } = {}) {
  const linha: Linha | null =
    opts.linha === null
      ? null
      : {
          id: 'r-1',
          token: TOKEN,
          rating: null,
          comment: null,
          expires_at: '2026-12-15T15:00:00.000Z',
          google_clicked_at: null,
          paciente: 'Maria Paciente da Silva',
          dentista: 'Dr. João Dentista',
          ...opts.linha,
        }
  const google = opts.google === undefined ? GOOGLE : opts.google
  const deps: AvaliacaoDeps = {
    buscar: vi.fn(async (token: string, agora: Date) => {
      if (!linha || linha.token !== token) return null
      return {
        id: linha.id,
        clinicaNome: 'Clínica Sorriso',
        googleUrl: google,
        rating: linha.rating,
        comment: linha.comment,
        expirada: new Date(linha.expires_at).getTime() <= agora.getTime(),
      }
    }),
    gravarNota: vi.fn(async (id: string, nota: number, agora: Date) => {
      if (!linha || linha.id !== id || linha.rating !== null) return false
      if (new Date(linha.expires_at).getTime() <= agora.getTime()) return false
      linha.rating = nota
      return true
    }),
    gravarComentario: vi.fn(async (id: string, texto: string) => {
      if (!linha || linha.id !== id || linha.comment !== null || linha.rating === null || linha.rating > 3) return false
      linha.comment = texto
      return true
    }),
    registrarGoogle: vi.fn(async (id: string, agora: Date) => {
      if (linha && linha.id === id && linha.google_clicked_at === null) linha.google_clicked_at = agora.toISOString()
    }),
  }
  return { deps, linha }
}

describe('rotaSemLogin libera /a/ (e só ela)', () => {
  it('página e rotas da avaliação', () => {
    expect(rotaSemLogin(`/a/${TOKEN}`)).toBe(true)
    expect(rotaSemLogin(`/a/${TOKEN}/api/nota`)).toBe(true)
  })
  it('não libera /admin, /agenda, /a nem /api', () => {
    expect(rotaSemLogin('/admin')).toBe(false)
    expect(rotaSemLogin('/admin/clinicas')).toBe(false)
    expect(rotaSemLogin('/agenda')).toBe(false)
    expect(rotaSemLogin('/a')).toBe(false)
    expect(rotaSemLogin('/api/a/x')).toBe(false)
  })
})

describe('token', () => {
  it('formato inválido → 404 sem consultar o banco', async () => {
    const { deps } = falsas()
    for (const t of ['curto', 'a'.repeat(44), `${'a'.repeat(42)}!`]) {
      expect((await enviarNota(t, { nota: 5 }, AGORA, deps)).status).toBe(404)
      expect((await enviarComentario(t, { texto: 'x' }, AGORA, deps)).status).toBe(404)
      expect((await clicarGoogle(t, AGORA, deps)).status).toBe(404)
      expect(await telaAvaliacao(t, AGORA, deps)).toEqual({ kind: 'indisponivel' })
    }
    expect(deps.buscar).not.toHaveBeenCalled()
    expect(deps.gravarNota).not.toHaveBeenCalled()
  })

  it('inexistente → 404', async () => {
    const { deps } = falsas({ linha: null })
    expect((await enviarNota(TOKEN, { nota: 5 }, AGORA, deps)).status).toBe(404)
  })

  it('expirado → 404 sem gravar', async () => {
    const { deps } = falsas({ linha: { expires_at: '2026-12-08T14:59:59.000Z' } })
    expect((await enviarNota(TOKEN, { nota: 5 }, AGORA, deps)).status).toBe(404)
    expect((await clicarGoogle(TOKEN, AGORA, deps)).status).toBe(404)
    expect(deps.gravarNota).not.toHaveBeenCalled()
  })
})

describe('enviarNota', () => {
  it('nota fora de 1..5, não inteira ou texto → 422', async () => {
    const { deps } = falsas()
    for (const body of [{ nota: 0 }, { nota: 6 }, { nota: 2.5 }, { nota: '5' }, {}, null, 'x']) {
      const r = await enviarNota(TOKEN, body, AGORA, deps)
      expect(r.status).toBe(422)
    }
    expect(deps.gravarNota).not.toHaveBeenCalled()
  })

  it('nota 2 → baixa e grava', async () => {
    const { deps, linha } = falsas()
    const r = await enviarNota(TOKEN, { nota: 2 }, AGORA, deps)
    expect(r).toEqual({ status: 200, body: { ok: true, baixa: true, googleUrl: GOOGLE } })
    expect(deps.gravarNota).toHaveBeenCalledWith('r-1', 2, AGORA)
    expect(linha!.rating).toBe(2)
  })

  it('nota 5 → não baixa, com o link do Google', async () => {
    const { deps } = falsas()
    expect(await enviarNota(TOKEN, { nota: 5 }, AGORA, deps)).toEqual({
      status: 200,
      body: { ok: true, baixa: false, googleUrl: GOOGLE },
    })
  })

  it('sem link do Google → googleUrl null', async () => {
    const { deps } = falsas({ google: null })
    expect((await enviarNota(TOKEN, { nota: 5 }, AGORA, deps)).body).toEqual({ ok: true, baixa: false, googleUrl: null })
  })

  it('segunda nota → 409', async () => {
    const { deps, linha } = falsas()
    expect((await enviarNota(TOKEN, { nota: 5 }, AGORA, deps)).status).toBe(200)
    expect((await enviarNota(TOKEN, { nota: 1 }, AGORA, deps)).status).toBe(409)
    expect(linha!.rating).toBe(5)
  })

  it('toque duplo (o update não mudou nada) → 409', async () => {
    const { deps } = falsas()
    deps.gravarNota = vi.fn(async () => false)
    expect((await enviarNota(TOKEN, { nota: 4 }, AGORA, deps)).status).toBe(409)
  })
})

describe('enviarComentario', () => {
  it('depois de uma nota 4 → 409', async () => {
    const { deps } = falsas({ linha: { rating: 4 } })
    expect((await enviarComentario(TOKEN, { texto: 'ótimo' }, AGORA, deps)).status).toBe(409)
    expect(deps.gravarComentario).not.toHaveBeenCalled()
  })

  it('antes da nota → 409', async () => {
    const { deps } = falsas()
    expect((await enviarComentario(TOKEN, { texto: 'oi' }, AGORA, deps)).status).toBe(409)
  })

  it('depois de uma nota 2 → 200 com o texto aparado; o segundo → 409', async () => {
    const { deps, linha } = falsas()
    await enviarNota(TOKEN, { nota: 2 }, AGORA, deps)
    expect(await enviarComentario(TOKEN, { texto: '  demorou muito  ' }, AGORA, deps)).toEqual({ status: 200, body: { ok: true } })
    expect(linha!.comment).toBe('demorou muito')
    expect((await enviarComentario(TOKEN, { texto: 'de novo' }, AGORA, deps)).status).toBe(409)
    expect(linha!.comment).toBe('demorou muito')
  })

  it('o update não mudou nada → 409', async () => {
    const { deps } = falsas({ linha: { rating: 1 } })
    deps.gravarComentario = vi.fn(async () => false)
    expect((await enviarComentario(TOKEN, { texto: 'x' }, AGORA, deps)).status).toBe(409)
  })

  it('2001 caracteres, só espaços ou sem texto → 422', async () => {
    const { deps } = falsas({ linha: { rating: 2 } })
    for (const body of [{ texto: 'a'.repeat(2001) }, { texto: '   \n ' }, { texto: 5 }, {}, null]) {
      expect((await enviarComentario(TOKEN, body, AGORA, deps)).status).toBe(422)
    }
    expect((await enviarComentario(TOKEN, { texto: 'a'.repeat(2000) }, AGORA, deps)).status).toBe(200)
  })

  it('expirado → 404', async () => {
    const { deps } = falsas({ linha: { rating: 2, expires_at: '2026-12-01T00:00:00.000Z' } })
    expect((await enviarComentario(TOKEN, { texto: 'x' }, AGORA, deps)).status).toBe(404)
  })
})

describe('clicarGoogle', () => {
  it('sem link → 404', async () => {
    const { deps } = falsas({ linha: { rating: 5 }, google: null })
    expect((await clicarGoogle(TOKEN, AGORA, deps)).status).toBe(404)
    expect(deps.registrarGoogle).not.toHaveBeenCalled()
  })

  it('com link → registra e devolve a url', async () => {
    const { deps, linha } = falsas({ linha: { rating: 5 } })
    expect(await clicarGoogle(TOKEN, AGORA, deps)).toEqual({ status: 200, body: { ok: true, url: GOOGLE } })
    expect(linha!.google_clicked_at).toBe(AGORA.toISOString())
  })
})

describe('respostas sem dados pessoais', () => {
  it('nenhuma resposta tem o nome do paciente nem do dentista', async () => {
    const { deps } = falsas()
    const respostas = [
      await telaAvaliacao(TOKEN, AGORA, deps),
      await enviarNota(TOKEN, { nota: 'x' }, AGORA, deps),
      await enviarNota(TOKEN, { nota: 2 }, AGORA, deps),
      await enviarNota(TOKEN, { nota: 2 }, AGORA, deps),
      await telaAvaliacao(TOKEN, AGORA, deps),
      await enviarComentario(TOKEN, { texto: 'atraso' }, AGORA, deps),
      await enviarComentario(TOKEN, { texto: 'atraso' }, AGORA, deps),
      await clicarGoogle(TOKEN, AGORA, deps),
      await telaAvaliacao(TOKEN, AGORA, deps),
    ]
    const tudo = JSON.stringify(respostas)
    expect(tudo).not.toContain('Maria')
    expect(tudo).not.toContain('João')
    expect(tudo).not.toContain('atraso')
  })
})

describe('telaAvaliacao', () => {
  it('inexistente ou expirado sem nota → indisponivel', async () => {
    expect(await telaAvaliacao(TOKEN, AGORA, falsas({ linha: null }).deps)).toEqual({ kind: 'indisponivel' })
    const exp = falsas({ linha: { expires_at: '2026-12-01T00:00:00.000Z' } })
    expect(await telaAvaliacao(TOKEN, AGORA, exp.deps)).toEqual({ kind: 'indisponivel' })
  })

  it('sem nota → aberta, no passo da nota', async () => {
    expect(await telaAvaliacao(TOKEN, AGORA, falsas().deps)).toEqual({
      kind: 'aberta',
      clinicaNome: 'Clínica Sorriso',
      temGoogle: true,
      comentarioPendente: false,
      googleUrl: GOOGLE,
    })
    expect(await telaAvaliacao(TOKEN, AGORA, falsas({ google: null }).deps)).toMatchObject({ kind: 'aberta', temGoogle: false, googleUrl: null })
  })

  it('nota baixa sem comentário → aberta, para terminar o comentário', async () => {
    expect(await telaAvaliacao(TOKEN, AGORA, falsas({ linha: { rating: 3 } }).deps)).toMatchObject({
      kind: 'aberta',
      comentarioPendente: true,
    })
  })

  it('nota alta, ou nota baixa já comentada, no prazo → respondida com o link do Google', async () => {
    const valida = { kind: 'respondida', expirada: false, clinicaNome: 'Clínica Sorriso', googleUrl: GOOGLE }
    expect(await telaAvaliacao(TOKEN, AGORA, falsas({ linha: { rating: 5 } }).deps)).toEqual(valida)
    expect(await telaAvaliacao(TOKEN, AGORA, falsas({ linha: { rating: 1, comment: 'x' } }).deps)).toEqual(valida)
  })

  it('respondida no prazo sem link do Google → googleUrl null', async () => {
    expect(await telaAvaliacao(TOKEN, AGORA, falsas({ linha: { rating: 5 }, google: null }).deps)).toEqual({
      kind: 'respondida',
      expirada: false,
      clinicaNome: 'Clínica Sorriso',
      googleUrl: null,
    })
  })

  it('nota dada e link expirado → respondida expirada, sem Google (mesmo com comentário pendente)', async () => {
    const exp = '2026-12-01T00:00:00.000Z'
    for (const linha of [{ rating: 2, expires_at: exp }, { rating: 5, expires_at: exp }]) {
      expect(await telaAvaliacao(TOKEN, AGORA, falsas({ linha }).deps)).toEqual({
        kind: 'respondida',
        expirada: true,
        clinicaNome: 'Clínica Sorriso',
        googleUrl: null,
      })
    }
  })

  it('depois da nota alta, o clique no Google ainda é registrado enquanto o link vale', async () => {
    const { deps, linha } = falsas({ linha: { rating: 5 } })
    expect(await clicarGoogle(TOKEN, AGORA, deps)).toEqual({ status: 200, body: { ok: true, url: GOOGLE } })
    expect(linha?.google_clicked_at).toBe(AGORA.toISOString())
  })
})

describe('etapas da tela pública', () => {
  it('nota: 200 segue pela nota; 409 → já respondida; 404 → indisponível; outro → erro', () => {
    expect(etapaAposNota(200, true)).toBe('comentario')
    expect(etapaAposNota(200, false)).toBe('obrigadoAlta')
    expect(etapaAposNota(409, false)).toBe('jaRespondida')
    expect(etapaAposNota(404, false)).toBe('indisponivel')
    expect(etapaAposNota(500, false)).toBeNull()
    expect(etapaAposNota(422, false)).toBeNull()
  })

  it('comentário: 200/409 → obrigado; 404 → indisponível; outro → erro', () => {
    expect(etapaAposComentario(200)).toBe('obrigadoBaixa')
    expect(etapaAposComentario(409)).toBe('obrigadoBaixa')
    expect(etapaAposComentario(404)).toBe('indisponivel')
    expect(etapaAposComentario(422)).toBeNull()
    expect(etapaAposComentario(500)).toBeNull()
  })
})

describe('createAvaliacaoDeps', () => {
  const linhaDb = {
    id: 'r-1',
    clinic_id: 'c-1',
    rating: null,
    comment: null,
    expires_at: '2026-12-15T15:00:00.000Z',
    clinics: { name: 'Clínica Sorriso' },
  }

  it('buscar lê pelo token e o link do Google do tipo review (só se válido)', async () => {
    const f = fakeAdmin((q) =>
      q.table === 'appointment_reviews'
        ? { data: linhaDb, error: null }
        : { data: { config: { google_url: GOOGLE } }, error: null },
    )
    const deps = createAvaliacaoDeps(f.admin)
    expect(await deps.buscar(TOKEN, AGORA)).toEqual({
      id: 'r-1',
      clinicaNome: 'Clínica Sorriso',
      googleUrl: GOOGLE,
      rating: null,
      comment: null,
      expirada: false,
    })
    expect(f.queries[0].calls).toContainEqual(['eq', 'token', TOKEN])
    const ms = f.queries[1]
    expect(ms.table).toBe('message_settings')
    expect(ms.calls).toContainEqual(['eq', 'clinic_id', 'c-1'])
    expect(ms.calls).toContainEqual(['eq', 'type', 'review'])
  })

  it('buscar: link do Google inválido vira null; expirada quando expires_at <= agora; inexistente → null', async () => {
    const f = fakeAdmin((q) =>
      q.table === 'appointment_reviews'
        ? { data: { ...linhaDb, expires_at: AGORA.toISOString() }, error: null }
        : { data: { config: { google_url: 'http://inseguro.com' } }, error: null },
    )
    expect(await createAvaliacaoDeps(f.admin).buscar(TOKEN, AGORA)).toMatchObject({ googleUrl: null, expirada: true })
    const vazio = fakeAdmin(() => ({ data: null, error: null }))
    expect(await createAvaliacaoDeps(vazio.admin).buscar(TOKEN, AGORA)).toBeNull()
  })

  it('gravarNota: um único update condicionado à nota vazia e ao prazo', async () => {
    const f = fakeAdmin(() => ({ data: [{ id: 'r-1' }], error: null }))
    expect(await createAvaliacaoDeps(f.admin).gravarNota('r-1', 4, AGORA)).toBe(true)
    expect(f.queries).toHaveLength(1)
    const c = f.queries[0].calls
    expect(c).toContainEqual(['update', { rating: 4, answered_at: AGORA.toISOString() }])
    expect(c).toContainEqual(['eq', 'id', 'r-1'])
    expect(c).toContainEqual(['is', 'rating', null])
    expect(c).toContainEqual(['gt', 'expires_at', AGORA.toISOString()])
    const nada = fakeAdmin(() => ({ data: [], error: null }))
    expect(await createAvaliacaoDeps(nada.admin).gravarNota('r-1', 4, AGORA)).toBe(false)
  })

  it('gravarComentario: só sem comentário e com nota baixa', async () => {
    const f = fakeAdmin(() => ({ data: [{ id: 'r-1' }], error: null }))
    expect(await createAvaliacaoDeps(f.admin).gravarComentario('r-1', 'x')).toBe(true)
    const c = f.queries[0].calls
    expect(c).toContainEqual(['update', { comment: 'x' }])
    expect(c).toContainEqual(['is', 'comment', null])
    expect(c).toContainEqual(['lte', 'rating', 3])
  })

  it('registrarGoogle: só a primeira vez', async () => {
    const f = fakeAdmin(() => ({ data: null, error: null }))
    await createAvaliacaoDeps(f.admin).registrarGoogle('r-1', AGORA)
    const c = f.queries[0].calls
    expect(c).toContainEqual(['update', { google_clicked_at: AGORA.toISOString() }])
    expect(c).toContainEqual(['is', 'google_clicked_at', null])
  })

  it('erro do banco é lançado', async () => {
    const f = fakeAdmin(() => ({ data: null, error: { message: 'falhou' } }))
    await expect(createAvaliacaoDeps(f.admin).buscar(TOKEN, AGORA)).rejects.toThrow('falhou')
  })
})
