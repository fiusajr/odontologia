import { describe, expect, test } from 'vitest'
import { exigirSemWhatsApp, prepararClinicaIncompleta, prepararGuia, prepararPrimeirosPassos } from '../../scripts/videos/preparar.mjs'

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

type Linha = Record<string, unknown>

/** Banco falso com tabelas em memória: filtra por igualdade e anota filtros e gravações por tabela. */
function bancoEmMemoria(tabelas: Record<string, Linha[]>) {
  const acessos: { tabela: string; filtros: Linha; gravou?: Linha }[] = []
  const from = (tabela: string) => {
    const acesso: (typeof acessos)[number] = { tabela, filtros: {} }
    acessos.push(acesso)
    const linhas = () => (tabelas[tabela] ?? []).filter((l) => Object.entries(acesso.filtros).every(([k, v]) => l[k] === v))
    const consulta = {
      select: () => consulta,
      order: () => consulta,
      eq: (coluna: string, valor: unknown) => { acesso.filtros[coluna] = valor; return consulta },
      insert: async (linha: Linha) => { acesso.gravou = linha; return { data: null, error: null } },
      then: (ok: (r: { data: Linha[]; error: null }) => unknown) => Promise.resolve({ data: linhas(), error: null }).then(ok),
    }
    return consulta
  }
  return { db: { from }, acessos }
}

describe('prepararGuia', () => {
  const C = { clinic_id: 'c1' }
  const paciente = (id: string, extra: Linha = {}) => ({
    ...C, id, name: `Paciente ${id}`, insurance_plan_id: 'op1', insurance_card: '800', insurance_card_valid_until: '2999-01-01', ...extra,
  })
  const base = (patients: Linha[]) => ({
    patients,
    treatments: [{ ...C, patient_id: 'com-tratamento', insurance_plan_id: 'op1' }],
    insurance_plans: [{ ...C, id: 'op1', name: 'Operadora Um' }],
    insurance_plan_procedures: [
      { ...C, id: 'pr1', insurance_plan_id: 'op1', name: 'Consulta', value: 80, requires_authorization: false },
      { ...C, id: 'pr2', insurance_plan_id: 'op1', name: 'Urgência', value: 126, requires_authorization: true },
      { ...C, id: 'pr3', insurance_plan_id: 'op2', name: 'De outra operadora', value: 10, requires_authorization: true },
    ],
    professionals: [{ ...C, id: 'd1', name: 'Dra. Ana Beatriz Costa' }],
  })

  test('insere um tratamento planejado, com procedimento que exige autorização, e devolve os nomes', async () => {
    const { db, acessos } = bancoEmMemoria(base([
      paciente('sem-convenio', { insurance_plan_id: null }),
      paciente('sem-carteirinha', { insurance_card: null }),
      paciente('vencida', { insurance_card_valid_until: '2020-01-01' }),
      paciente('com-tratamento'),
      paciente('p1'),
    ]))
    await expect(prepararGuia(db, 'c1')).resolves.toEqual({
      pacienteId: 'p1', paciente: 'Paciente p1', operadora: 'Operadora Um', procedimento: 'Urgência',
    })
    expect(acessos.filter((a) => a.gravou)).toHaveLength(1)
    expect(acessos.find((a) => a.gravou)).toMatchObject({
      tabela: 'treatments',
      gravou: {
        clinic_id: 'c1', patient_id: 'p1', professional_id: 'd1', insurance_plan_id: 'op1', insurance_procedure_id: 'pr2',
        procedure: 'Urgência', value: 126, status: 'planned',
      },
    })
  })
  test('todo acesso filtra ou grava a clínica', async () => {
    const { db, acessos } = bancoEmMemoria(base([paciente('p1')]))
    await prepararGuia(db, 'c1')
    expect(acessos.length).toBeGreaterThan(0)
    for (const a of acessos) expect((a.gravou ?? a.filtros).clinic_id, a.tabela).toBe('c1')
  })
  test('para, sem gravar, quando ninguém tem convênio e carteirinha válida', async () => {
    const { db, acessos } = bancoEmMemoria(base([paciente('vencida', { insurance_card_valid_until: '2020-01-01' })]))
    await expect(prepararGuia(db, 'c1')).rejects.toThrow('nenhum paciente com convênio e carteirinha válida na demo')
    expect(acessos.filter((a) => a.gravou)).toEqual([])
  })
})

/** Banco falso da tabela clinics: anota cada leitura e gravação com o filtro usado. */
function bancoDaClinica(clinica: Linha, erro: { message: string } | null = null) {
  const acessos: { tabela: string; eq?: [string, unknown]; gravou?: Linha }[] = []
  const from = (tabela: string) => {
    const acesso: (typeof acessos)[number] = { tabela }
    acessos.push(acesso)
    const resposta = () => ({ data: acesso.gravou ? null : clinica, error: erro })
    const consulta = {
      select: () => consulta,
      update: (campos: Linha) => { acesso.gravou = campos; return consulta },
      eq: (coluna: string, valor: unknown) => { acesso.eq = [coluna, valor]; return consulta },
      single: async () => resposta(),
      then: (ok: (r: ReturnType<typeof resposta>) => unknown) => Promise.resolve(resposta()).then(ok),
    }
    return consulta
  }
  return { db: { from }, acessos }
}

describe('prepararPrimeirosPassos', () => {
  test('faz o cartão voltar, só na clínica demo', async () => {
    const { db, acessos } = bancoDaClinica({})
    await prepararPrimeirosPassos(db, 'c1')
    expect(acessos).toEqual([
      { tabela: 'clinics', eq: ['id', 'c1'], gravou: { onboarding_dismissed_at: null, onboarding_completed_at: null } },
    ])
  })
  test('para quando não consegue gravar', async () => {
    const { db } = bancoDaClinica({}, { message: 'sem rede' })
    await expect(prepararPrimeirosPassos(db, 'c1')).rejects.toThrow('sem rede')
  })
})

describe('prepararClinicaIncompleta', () => {
  test('devolve o telefone e o endereço e os esvazia, só na clínica demo', async () => {
    const { db, acessos } = bancoDaClinica({ phone: '(11) 3456-7890', address: 'Av. Paulista, 1000' })
    await expect(prepararClinicaIncompleta(db, 'c1')).resolves.toEqual({ telefone: '(11) 3456-7890', endereco: 'Av. Paulista, 1000' })
    expect(acessos).toEqual([
      { tabela: 'clinics', eq: ['id', 'c1'] },
      { tabela: 'clinics', eq: ['id', 'c1'], gravou: { phone: null, address: null } },
    ])
  })
  test('para, sem esvaziar, quando os dados já estão vazios', async () => {
    const { db, acessos } = bancoDaClinica({ phone: null, address: null })
    await expect(prepararClinicaIncompleta(db, 'c1')).rejects.toThrow('a clínica demo está sem telefone ou endereço')
    expect(acessos.filter((a) => a.gravou)).toEqual([])
  })
})
