'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { AnamnesisQuestion } from '@/types'
import { mascaraTelefone } from '@/lib/mascaras'
import type { DadosCadastro } from '@/lib/portal/ficha/validar'
import { montarCorpoEnvio } from '@/lib/portal/ficha/cliente'

type Props = {
  token: string
  kind: 'em_dia' | 'nova' | 'revisar'
  somenteLeitura: { nome: string; cpf: string; nascimento: string; whatsapp: string }
  dados: DadosCadastro
  convenios: { id: string; name: string }[]
  templateId: string
  perguntas: AnamnesisQuestion[]
  respostas: Record<string, string>
  revisadaId: string | null
}

const ENDERECO_VAZIO = { street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zip: '' }
const CAMPO = 'w-full rounded-lg border border-linha bg-white px-3 py-2 text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-petroleo'
const BOTAO = 'rounded-lg bg-petroleo px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50'

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold text-tinta-3">{rotulo}</span>
      {children}
    </label>
  )
}

function Fixo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <span className="block text-[11px] font-semibold text-tinta-3">{rotulo}</span>
      <p className="rounded-lg bg-porcelana px-3 py-2 text-sm text-tinta-2">{valor}</p>
    </div>
  )
}

export default function FormFicha(p: Props) {
  const [aberta, setAberta] = useState(p.kind !== 'em_dia')
  const [passo, setPasso] = useState<1 | 2>(1)
  const [dados, setDados] = useState<DadosCadastro>({ ...p.dados, address: p.dados.address ?? ENDERECO_VAZIO })
  const [respostas, setRespostas] = useState<Record<string, string>>(p.respostas)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [feito, setFeito] = useState(false)
  const revisao = p.revisadaId !== null
  const end = dados.address ?? ENDERECO_VAZIO

  const setDado = (patch: Partial<DadosCadastro>) => setDados((d) => ({ ...d, ...patch }))
  const setEnd = (patch: Partial<typeof ENDERECO_VAZIO>) => setDados((d) => ({ ...d, address: { ...(d.address ?? ENDERECO_VAZIO), ...patch } }))
  const setResposta = (id: string, v: string) => setRespostas((r) => ({ ...r, [id]: v }))

  async function enviar(nadaMudou: boolean) {
    if (enviando) return
    setEnviando(true)
    setErro(null)
    try {
      const corpo = montarCorpoEnvio({
        dados,
        templateId: p.templateId,
        respostas: nadaMudou ? p.respostas : respostas,
        nadaMudou,
        revisadaId: p.revisadaId,
      })
      const res = await fetch(`/p/${p.token}/api/ficha`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
      })
      if (res.ok) {
        setFeito(true)
        return
      }
      const j = (await res.json().catch(() => null)) as { error?: string } | null
      setErro(j?.error || 'Não foi possível enviar. Tente novamente.')
    } catch {
      setErro('Não foi possível enviar. Tente novamente.')
    }
    setEnviando(false)
  }

  const voltar = (
    <Link href={`/p/${p.token}`} className={`${BOTAO} block text-center`}>Voltar ao início</Link>
  )

  if (feito) {
    return (
      <section className="space-y-3 rounded-xl border border-linha bg-white p-4 text-center">
        <p role="status" className="text-sm font-semibold text-tinta">Obrigado! A clínica já recebeu.</p>
        {voltar}
      </section>
    )
  }

  if (!aberta) {
    return (
      <section className="space-y-3 rounded-xl border border-linha bg-white p-4 text-center">
        <p className="text-sm font-semibold text-tinta">Sua ficha de saúde está em dia</p>
        <button type="button" onClick={() => setAberta(true)} className={BOTAO}>Atualizar mesmo assim</button>
      </section>
    )
  }

  const erroBox = erro && <p role="alert" className="text-sm text-red-600">{erro}</p>

  if (passo === 1) {
    return (
      <section className="space-y-3 rounded-xl border border-linha bg-white p-4">
        <h1 className="text-base font-semibold text-tinta">Seus dados</h1>
        <div className="space-y-2">
          <Fixo rotulo="Nome" valor={p.somenteLeitura.nome} />
          <Fixo rotulo="CPF" valor={p.somenteLeitura.cpf} />
          <Fixo rotulo="Data de nascimento" valor={p.somenteLeitura.nascimento} />
          <Fixo rotulo="WhatsApp" valor={p.somenteLeitura.whatsapp} />
          <p className="text-[11px] text-tinta-3">Para mudar, fale com a clínica</p>
        </div>
        <Linha rotulo="Telefone">
          <input type="tel" inputMode="tel" value={mascaraTelefone(dados.phone)} onChange={(e) => setDado({ phone: mascaraTelefone(e.target.value) })} className={CAMPO} />
        </Linha>
        <Linha rotulo="E-mail">
          <input type="email" maxLength={254} value={dados.email ?? ''} onChange={(e) => setDado({ email: e.target.value })} className={CAMPO} />
        </Linha>
        <Linha rotulo="CEP">
          <input inputMode="numeric" maxLength={9} value={end.zip} onChange={(e) => setEnd({ zip: e.target.value })} className={CAMPO} />
        </Linha>
        <Linha rotulo="Rua">
          <input maxLength={120} value={end.street} onChange={(e) => setEnd({ street: e.target.value })} className={CAMPO} />
        </Linha>
        <div className="grid grid-cols-2 gap-2">
          <Linha rotulo="Número">
            <input maxLength={120} value={end.number} onChange={(e) => setEnd({ number: e.target.value })} className={CAMPO} />
          </Linha>
          <Linha rotulo="Complemento">
            <input maxLength={120} value={end.complement} onChange={(e) => setEnd({ complement: e.target.value })} className={CAMPO} />
          </Linha>
        </div>
        <Linha rotulo="Bairro">
          <input maxLength={120} value={end.neighborhood} onChange={(e) => setEnd({ neighborhood: e.target.value })} className={CAMPO} />
        </Linha>
        <div className="grid grid-cols-[1fr_5rem] gap-2">
          <Linha rotulo="Cidade">
            <input maxLength={120} value={end.city} onChange={(e) => setEnd({ city: e.target.value })} className={CAMPO} />
          </Linha>
          <Linha rotulo="UF">
            <input maxLength={2} value={end.state} onChange={(e) => setEnd({ state: e.target.value.toUpperCase() })} className={CAMPO} />
          </Linha>
        </div>
        <Linha rotulo="Convênio">
          <select value={dados.insurance_plan_id ?? ''} onChange={(e) => setDado({ insurance_plan_id: e.target.value || null })} className={CAMPO}>
            <option value="">Particular</option>
            {p.convenios.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Linha>
        {dados.insurance_plan_id && (
          <>
            <Linha rotulo="Carteirinha">
              <input maxLength={30} value={dados.insurance_card ?? ''} onChange={(e) => setDado({ insurance_card: e.target.value })} className={CAMPO} />
            </Linha>
            <Linha rotulo="Validade da carteirinha">
              <input type="date" value={dados.insurance_card_valid_until ?? ''} onChange={(e) => setDado({ insurance_card_valid_until: e.target.value })} className={CAMPO} />
            </Linha>
          </>
        )}
        <button type="button" onClick={() => setPasso(2)} className={`${BOTAO} w-full`}>Continuar</button>
      </section>
    )
  }

  return (
    <section className="space-y-3 rounded-xl border border-linha bg-white p-4">
      <h1 className="text-base font-semibold text-tinta">Sua saúde</h1>
      {revisao && (
        <button type="button" disabled={enviando} onClick={() => enviar(true)} className={`${BOTAO} w-full`}>Nada mudou</button>
      )}
      {p.perguntas.map((q) => (
        <div key={q.id}>
          <p className="mb-1 text-sm font-medium text-tinta">{q.text}</p>
          {q.type === 'yesno' || q.type === 'options' ? (
            <div className="flex flex-wrap gap-2">
              {(q.type === 'yesno' ? ['Sim', 'Não'] : q.options || []).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={respostas[q.id] === opt}
                  onClick={() => setResposta(q.id, opt)}
                  className={`h-9 rounded-lg border px-4 text-sm font-medium transition-colors ${
                    respostas[q.id] === opt
                      ? opt === 'Sim' && q.type === 'yesno'
                        ? 'border-gengiva-escuro bg-gengiva-50 text-gengiva-escuro'
                        : 'border-petroleo bg-petroleo text-white'
                      : 'border-linha text-tinta-2'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          ) : (
            <textarea
              value={respostas[q.id] || ''}
              maxLength={1000}
              rows={2}
              onChange={(e) => setResposta(q.id, e.target.value)}
              className={`${CAMPO} resize-none`}
            />
          )}
        </div>
      ))}
      {erroBox}
      <div className="flex gap-2">
        <button type="button" disabled={enviando} onClick={() => setPasso(1)} className="rounded-lg border border-linha px-4 py-2.5 text-sm font-semibold text-tinta-3 disabled:opacity-50">Voltar</button>
        <button type="button" disabled={enviando} onClick={() => enviar(false)} className={`${BOTAO} flex-1`}>Enviar</button>
      </div>
    </section>
  )
}
