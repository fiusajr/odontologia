import { describe, it, expect } from 'vitest'
import { dadosIniciais, escolherEnvio, montarCorpoEnvio, telefoneDigitado } from '@/lib/portal/ficha/cliente'
import { errosCadastro, lerEnvioFicha, normalizarEndereco } from '@/lib/portal/ficha/validar'
import type { AnamnesisQuestion } from '@/types'

const T = '11111111-1111-4111-8111-111111111111'
const P = '22222222-2222-4222-8222-222222222222'
const R = '33333333-3333-4333-8333-333333333333'

const base = {
  dados: {
    phone: '(11) 91234-5678', email: 'a@b.co',
    address: { street: 'Rua A', number: '1', complement: '', neighborhood: '', city: 'SP', state: 'SP', zip: '01000-000' },
    insurance_plan_id: P, insurance_card: '123', insurance_card_valid_until: '2027-01-01',
  },
  templateId: T,
  respostas: { q1: 'Sim' },
  nadaMudou: false,
  revisadaId: null as string | null,
}

describe('montarCorpoEnvio', () => {
  it('Particular zera convênio, carteirinha e validade', () => {
    const c = montarCorpoEnvio({ ...base, dados: { ...base.dados, insurance_plan_id: null } })
    expect(c.dados.insurance_plan_id).toBeNull()
    expect(c.dados.insurance_card).toBeNull()
    expect(c.dados.insurance_card_valid_until).toBeNull()
  })
  it('nadaMudou mantém as respostas recebidas', () => {
    const c = montarCorpoEnvio({ ...base, nadaMudou: true, revisadaId: R })
    expect(c.ficha).toEqual({ template_id: T, answers: { q1: 'Sim' }, nada_mudou: true, revisada_id: R })
  })
  it('campos vazios viram null', () => {
    const c = montarCorpoEnvio({ ...base, dados: { ...base.dados, phone: ' ', email: '', insurance_card: '', insurance_card_valid_until: '' } })
    expect(c.dados.phone).toBeNull()
    expect(c.dados.email).toBeNull()
    expect(c.dados.insurance_card).toBeNull()
    expect(c.dados.insurance_card_valid_until).toBeNull()
  })
  it('endereço todo vazio vira null', () => {
    const vazio = { street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zip: '' }
    const c = montarCorpoEnvio({ ...base, dados: { ...base.dados, address: vazio } })
    expect(c.dados.address).toBeNull()
  })
})

describe('dadosIniciais e telefoneDigitado', () => {
  const doBanco = {
    phone: '5511988887777', email: null, address: null, insurance_plan_id: null,
    insurance_card: null, insurance_card_valid_until: null,
  }
  it('telefone do banco com 55 aparece mascarado e sem o 55', () => {
    expect(dadosIniciais(doBanco).phone).toBe('(11) 98888-7777')
  })
  it('telefone com texto ou incompleto aparece como foi gravado (o passo 1 aponta o erro)', () => {
    expect(dadosIniciais({ ...doBanco, phone: '11 3333-4444 ramal 2' }).phone).toBe('11 3333-4444 ramal 2')
    expect(dadosIniciais({ ...doBanco, phone: '33334444' }).phone).toBe('33334444')
    expect(dadosIniciais({ ...doBanco, phone: null }).phone).toBe('')
  })
  it('endereço ausente vira as 7 chaves vazias (inputs sempre controlados)', () => {
    expect(dadosIniciais(doBanco).address).toEqual({ street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zip: '' })
  })
  it('ao digitar: número ganha a máscara; com texto junto, fica como digitado', () => {
    expect(telefoneDigitado('11988887777')).toBe('(11) 98888-7777')
    expect(telefoneDigitado('11 3333-4444 ramal')).toBe('11 3333-4444 ramal')
  })
})

describe('ida e volta do cadastro antigo (banco → tela → envio → servidor)', () => {
  const qs: AnamnesisQuestion[] = [{ id: 'q1', text: 'Alergia?', type: 'yesno' }]
  const busca = (id: string) => (id === T ? qs : null)
  const linha = {
    phone: '5511988887777', email: 'a@b.com',
    address: normalizarEndereco({ street: 'Rua A', number: 12, zip: '1310100', state: 'sp' }),
    insurance_plan_id: null, insurance_card: null, insurance_card_valid_until: null,
  }
  const enviar = (dados: ReturnType<typeof dadosIniciais>) =>
    lerEnvioFicha(montarCorpoEnvio({ dados, templateId: T, respostas: { q1: 'Sim' }, nadaMudou: false, revisadaId: null }), busca)

  it('o passo 1 aponta só o CEP, e o servidor concorda', () => {
    const tela = dadosIniciais(linha)
    expect(errosCadastro(tela)).toEqual({ zip: 'CEP deve ter 8 números.' })
    expect(enviar(tela)).toBeNull()
  })
  it('com o CEP corrigido, o envio passa com telefone sem 55 e número como texto', () => {
    const tela = dadosIniciais(linha)
    const corrigido = { ...tela, address: { ...tela.address, zip: '01310-100' } }
    expect(errosCadastro(corrigido)).toEqual({})
    const r = enviar(corrigido)
    expect(r?.dados).toEqual({
      phone: '11988887777', email: 'a@b.com',
      address: { street: 'Rua A', number: '12', complement: '', neighborhood: '', city: '', state: 'SP', zip: '01310100' },
      insurance_plan_id: null, insurance_card: null, insurance_card_valid_until: null,
    })
  })
  it('com o CEP apagado, também passa', () => {
    const tela = dadosIniciais(linha)
    expect(enviar({ ...tela, address: { ...tela.address, zip: '' } })?.dados.address?.zip).toBe('')
  })
})

describe('escolherEnvio', () => {
  const antes = { q1: 'Sim', q2: 'Losartana' }
  it('revisão sem mudança no "Enviar": vai como Nada mudou com as respostas levadas', () => {
    expect(escolherEnvio(false, R, { q1: 'Sim', q2: ' Losartana ', q3: '' }, antes)).toEqual({ nadaMudou: true, respostas: antes })
  })
  it('revisão com alguma resposta mexida: ficha normal', () => {
    const novas = { q1: 'Não', q2: 'Losartana' }
    expect(escolherEnvio(false, R, novas, antes)).toEqual({ nadaMudou: false, respostas: novas })
  })
  it('botão Nada mudou: sempre as respostas levadas', () => {
    expect(escolherEnvio(true, R, { q1: 'Não' }, antes)).toEqual({ nadaMudou: true, respostas: antes })
  })
  it('ficha nova (sem revisão): nunca é Nada mudou', () => {
    expect(escolherEnvio(false, null, {}, {})).toEqual({ nadaMudou: false, respostas: {} })
  })
})
