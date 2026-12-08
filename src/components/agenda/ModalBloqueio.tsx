'use client'

import { useEffect, useState } from 'react'
import { TriangleAlert, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { lerTudo } from '@/lib/supabase/lerTudo'
import { SELECT_CONSULTA } from '@/lib/agenda/consulta-select'
import {
  MOTIVOS_BLOQUEIO, consultasAfetadas, formDoBloqueio, periodoDoBloqueio, textoPeriodoBloqueio,
  type Bloqueio, type FormBloqueio, type MotivoBloqueio,
} from '@/lib/agenda/bloqueios'
import { TEXTO_AVISO_BLOQUEIO, type ResultadoAviso } from '@/lib/agenda/aviso-bloqueio'
import {
  AVISO_WHATSAPP_DESCONECTADO, avisar, idsComFalha, jaAvisado, linkTelefone, mesclarResultados, podeReceber, quandoConsulta, resumoAviso,
  type ProgressoAviso,
} from '@/lib/agenda/avisoCliente'
import { waMe } from '@/lib/portal/whatsapp'
import { formatPhone } from '@/lib/utils'
import type { Appointment, Professional } from '@/types'

interface ModalBloqueioProps {
  clinicId: string
  /** Fuso da clínica: o dia todo vai de 00:00 a 00:00 nele. */
  timezone: string
  profissionais: Professional[]
  /** Bloqueio a editar; sem ele, cria um novo. */
  inicial?: Bloqueio
  /** Valores do novo bloqueio: profissional do filtro (null = todos) e o dia (yyyy-MM-dd). */
  padrao?: { professionalId: string | null; data: string }
  /** Aberto por "Avisar pacientes pendentes" (só muda o título). */
  pendentes?: boolean
  /** WhatsApp da clínica: false = desconectado (salva sem avisar); null = não se sabe (tenta avisar). */
  whatsappConectado?: boolean | null
  /** Bloqueio gravado (e avisos enviados, se houve): a página fecha e recarrega. */
  onSalvo: (b: Bloqueio) => void
  onFechar: () => void
}

const campo = 'w-full h-10 px-3 rounded-lg border border-linha text-sm text-tinta bg-white focus:outline-none focus:ring-2 focus:ring-petroleo'
const rotuloCampo = 'block text-sm font-medium text-tinta mb-1'

function formInicial(inicial: Bloqueio | undefined, padrao: ModalBloqueioProps['padrao'], tz: string): FormBloqueio {
  if (inicial) return formDoBloqueio(inicial, tz)
  const data = padrao?.data ?? ''
  return { professionalId: padrao?.professionalId ?? null, de: data, ate: data, diaTodo: true, horaInicio: '08:00', horaFim: '18:00' }
}

/** Consulta afetada, já com o que a lista precisa mostrar. */
type Afetado = {
  apt: Appointment
  /** Já avisada (por este ou por outro bloqueio): aparece sem caixa. */
  jaAvisado: boolean
  /** Motivo de não poder receber; null = pode. */
  impedimento: 'sem WhatsApp' | 'recusou mensagens' | null
}

const MOTIVO_FALHA: Record<string, string> = {
  nao_encontrada: 'consulta não encontrada',
  fora_do_bloqueio: 'fora do período',
  ja_avisado: 'já avisado',
}

/** Consultas da clínica que cruzam o período e serão afetadas (ativas, futuras, do profissional ou de todos). */
async function buscarAfetados(
  clinicId: string,
  alvo: Pick<Bloqueio, 'professional_id' | 'start_time' | 'end_time'>,
): Promise<Afetado[]> {
  const supabase = createClient()
  const apts = await lerTudo<Appointment>((de, ate) =>
    supabase
      .from('appointments')
      .select(SELECT_CONSULTA)
      .eq('clinic_id', clinicId)
      .lt('start_time', alvo.end_time)
      .gt('end_time', alvo.start_time)
      .order('start_time')
      .order('id')
      .range(de, ate),
  )
  return consultasAfetadas(apts, alvo, new Date()).map((apt) => {
    const r = apt.patient ? podeReceber(apt.patient) : ({ ok: false, motivo: 'sem WhatsApp' } as const)
    return { apt, jaAvisado: jaAvisado(apt), impedimento: r.ok ? null : r.motivo }
  })
}

/** Contato manual de quem não recebe o aviso: wa.me para quem recusou mensagens, "ligar" para quem não tem WhatsApp. */
function Contato({ a }: { a: Afetado }) {
  const tel = a.apt.patient?.whatsapp || a.apt.patient?.phone
  if (!tel) return <span className="text-tinta-4">sem telefone</span>
  const link = a.impedimento === 'recusou mensagens' ? waMe(tel) : null
  if (link) {
    return <a href={link} target="_blank" rel="noopener noreferrer" className="text-petroleo hover:underline">{formatPhone(tel)}</a>
  }
  const ligar = linkTelefone(tel)
  return ligar
    ? <a href={ligar} className="text-petroleo hover:underline">{formatPhone(tel)}</a>
    : <span className="text-tinta-2">{formatPhone(tel)}</span>
}

export function ModalBloqueio({
  clinicId, timezone, profissionais, inicial, padrao, pendentes, whatsappConectado, onSalvo, onFechar,
}: ModalBloqueioProps) {
  // Montado só quando abre (a página desmonta ao fechar): o estado inicial vem das props.
  const [form, setForm] = useState<FormBloqueio>(() => formInicial(inicial, padrao, timezone))
  const [motivo, setMotivo] = useState<MotivoBloqueio>(inicial?.reason ?? 'ferias')
  const [obs, setObs] = useState(inicial?.notes ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  // Depois de gravar, o modal passa a trabalhar sobre o bloqueio salvo (reenvio não cria outro).
  const [salvo, setSalvo] = useState<Bloqueio | null>(null)
  const bloqueioId = salvo?.id ?? inicial?.id
  const [modelo, setModelo] = useState(TEXTO_AVISO_BLOQUEIO)
  // Desmarcados à mão: valem mesmo quando a lista é recarregada.
  const [desmarcados, setDesmarcados] = useState<Set<string>>(() => new Set())
  // Pedido de recarga da lista (depois de uma falha no envio).
  const [versao, setVersao] = useState(0)
  const [carga, setCarga] = useState<{ chave: string; lista: Afetado[] | null } | null>(null)
  // Resultado do envio; com ele, o modal mostra o resumo no lugar do formulário.
  const [envio, setEnvio] = useState<Envio | null>(null)
  // Andamento do envio em lotes ("Enviando avisos… 5 de 12").
  const [progresso, setProgresso] = useState<ProgressoAviso | null>(null)
  const desconectado = whatsappConectado === false

  const mudar = (patch: Partial<FormBloqueio>) => { setErro(''); setForm((f) => ({ ...f, ...patch })) }
  const editando = !!inicial || !!salvo

  // A lista acompanha profissional e período; só existe com período válido.
  const periodoAtual = periodoDoBloqueio(form, timezone)
  const alvo = 'erro' in periodoAtual
    ? null
    : { professional_id: form.professionalId, start_time: periodoAtual.start, end_time: periodoAtual.end }
  const chave = alvo ? `${alvo.professional_id ?? ''}|${alvo.start_time}|${alvo.end_time}|${bloqueioId ?? ''}|${versao}` : null

  useEffect(() => {
    if (!alvo || !chave) return
    let cancelado = false
    const timer = setTimeout(() => {
      buscarAfetados(clinicId, alvo).then(
        (lista) => { if (!cancelado) setCarga({ chave, lista }) },
        (e) => {
          console.error('[agenda] erro ao buscar consultas afetadas:', e)
          if (!cancelado) setCarga({ chave, lista: null })
        },
      )
    }, 300)
    return () => { cancelado = true; clearTimeout(timer) }
  }, [chave]) // eslint-disable-line react-hooks/exhaustive-deps -- `chave` resume alvo e versao (e o bloqueio salvo)

  const carregando = !!chave && carga?.chave !== chave
  // Em "Avisar pacientes pendentes", só quem ainda não foi avisado.
  const afetados = !carregando && carga?.lista
    ? (pendentes ? carga.lista.filter((a) => !a.jaAvisado) : carga.lista)
    : null
  const falhouLista = !carregando && !!chave && carga?.lista === null
  const avisaveis = (afetados ?? []).filter((a) => !a.jaAvisado && !a.impedimento)
  // WhatsApp desconectado: salva sem avisar (dá para avisar depois pelos pendentes).
  const marcados = desconectado ? [] : avisaveis.filter((a) => !desmarcados.has(a.apt.id))
  const textoPeriodo = alvo
    ? textoPeriodoBloqueio({ start_time: alvo.start_time, end_time: alvo.end_time, all_day: form.diaTodo }, timezone)
    : null
  // Com horário e mais de um dia, o período é contínuo (do início no primeiro dia ao fim no último).
  const variosDiasComHora = !form.diaTodo && !!form.de && !!form.ate && form.de !== form.ate

  function alternar(id: string, marcar: boolean) {
    setDesmarcados((s) => {
      const n = new Set(s)
      if (marcar) n.delete(id)
      else n.add(id)
      return n
    })
  }

  const fechar = () => (salvo ? onSalvo(salvo) : onFechar())

  /**
   * Envia em lotes e mostra o resumo. Se o primeiro envio não avisou ninguém, volta ao formulário e recarrega a lista.
   * Falha no meio: o resumo mostra os já avisados e os interrompidos ficam para "Tentar de novo".
   */
  async function enviar(b: Bloqueio, lista: Afetado[], ids: string[], anteriores: ResultadoAviso[] | null) {
    try {
      const { resultados: rs, erro: falha } = await avisar(b.id, ids, modelo, { aoProgredir: setProgresso })
      if (falha) console.error('[agenda] erro ao avisar pacientes:', falha)
      if (falha && !anteriores && !rs.some((r) => r.ok)) {
        setEnvio(null)
        setErro(`O bloqueio foi salvo, mas o envio dos avisos falhou (${falha}). Confira a lista e tente de novo.`)
        setVersao((v) => v + 1)
        return
      }
      setEnvio({ bloqueio: b, afetados: lista, resultados: anteriores ? mesclarResultados(anteriores, rs) : rs, erro: falha })
    } finally {
      setProgresso(null)
    }
  }

  async function tentarDeNovo() {
    if (!envio) return
    setSalvando(true)
    try {
      await enviar(envio.bloqueio, envio.afetados, idsComFalha(envio.resultados), envio.resultados)
    } finally {
      setSalvando(false)
    }
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErro('')
    const periodo = periodoDoBloqueio(form, timezone)
    if ('erro' in periodo) { setErro(periodo.erro); return }
    if (marcados.length > 0 && !modelo.trim()) { setErro('Escreva a mensagem do aviso.'); return }
    const lista = afetados ?? []
    const ids = marcados.map((a) => a.apt.id)
    setSalvando(true)
    try {
      const supabase = createClient()
      const campos = {
        professional_id: form.professionalId,
        start_time: periodo.start,
        end_time: periodo.end,
        all_day: form.diaTodo,
        reason: motivo,
        notes: obs.trim() || null,
      }
      let res
      const existente = salvo ?? inicial
      if (existente) {
        res = await supabase.from('agenda_blocks').update(campos).eq('id', existente.id).select('*').single()
      } else {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { setErro('Sessão expirada. Entre de novo.'); return }
        res = await supabase.from('agenda_blocks').insert({ ...campos, clinic_id: clinicId, created_by: user.id }).select('*').single()
      }
      if (res.error || !res.data) {
        console.error('[agenda] erro ao salvar bloqueio:', res.error)
        setErro('Não foi possível salvar o bloqueio. Tente de novo.')
        return
      }
      const b = res.data as Bloqueio
      if (ids.length === 0) { onSalvo(b); return }
      setSalvo(b)
      await enviar(b, lista, ids, null)
    } catch (e) {
      console.error('[agenda] erro ao salvar bloqueio:', e)
      setErro('Não foi possível salvar o bloqueio. Tente novamente.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={salvando ? undefined : fechar} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-bloqueio"
        className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between p-5 border-b border-linha">
          <h2 id="titulo-bloqueio" className="text-base font-semibold text-tinta">
            {pendentes ? 'Avisar pacientes pendentes' : editando ? 'Editar bloqueio' : 'Bloquear agenda'}
          </h2>
          <button type="button" onClick={fechar} disabled={salvando} aria-label="Fechar" className="p-1 rounded text-tinta-3 hover:text-tinta">
            <X className="w-5 h-5" />
          </button>
        </div>

        {envio ? (
          <ResultadoEnvio
            envio={envio}
            timezone={timezone}
            enviando={salvando}
            progresso={progresso}
            onTentarDeNovo={() => void tentarDeNovo()}
            onFechar={fechar}
          />
        ) : (
        <form onSubmit={salvar} className="p-5 space-y-4">
          <div>
            <label htmlFor="bloqueio-profissional" className={rotuloCampo}>Profissional</label>
            <select
              id="bloqueio-profissional"
              value={form.professionalId ?? ''}
              onChange={(e) => mudar({ professionalId: e.target.value || null })}
              className={campo}
            >
              <option value="">Todos os profissionais</option>
              {profissionais.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bloqueio-de" className={rotuloCampo}>De</label>
              <input
                id="bloqueio-de"
                type="date"
                required
                value={form.de}
                onChange={(e) => mudar({ de: e.target.value, ...(form.ate < e.target.value ? { ate: e.target.value } : {}) })}
                className={campo}
              />
            </div>
            <div>
              <label htmlFor="bloqueio-ate" className={rotuloCampo}>Até</label>
              <input
                id="bloqueio-ate"
                type="date"
                required
                min={form.de || undefined}
                value={form.ate}
                onChange={(e) => mudar({ ate: e.target.value })}
                className={campo}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-tinta cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={form.diaTodo}
              onChange={(e) => mudar({ diaTodo: e.target.checked })}
              className="w-4 h-4 accent-petroleo"
            />
            Dia todo
          </label>

          {!form.diaTodo && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bloqueio-hora-inicio" className={rotuloCampo}>{variosDiasComHora ? 'Início (no dia De)' : 'Início'}</label>
                <input
                  id="bloqueio-hora-inicio"
                  type="time"
                  required
                  value={form.horaInicio}
                  onChange={(e) => mudar({ horaInicio: e.target.value })}
                  className={campo}
                />
              </div>
              <div>
                <label htmlFor="bloqueio-hora-fim" className={rotuloCampo}>{variosDiasComHora ? 'Fim (no dia Até)' : 'Fim'}</label>
                <input
                  id="bloqueio-hora-fim"
                  type="time"
                  required
                  value={form.horaFim}
                  onChange={(e) => mudar({ horaFim: e.target.value })}
                  className={campo}
                />
              </div>
            </div>
          )}

          {textoPeriodo && (
            <div className="text-xs text-tinta-3 space-y-0.5">
              <p className="tabular-nums">Bloqueio: {textoPeriodo}</p>
              {variosDiasComHora && <p>O período é contínuo: para bloquear só as manhãs, crie um bloqueio por dia.</p>}
            </div>
          )}

          <div>
            <label htmlFor="bloqueio-motivo" className={rotuloCampo}>Motivo</label>
            <select
              id="bloqueio-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoBloqueio)}
              className={campo}
            >
              {(Object.entries(MOTIVOS_BLOQUEIO) as [MotivoBloqueio, string][]).map(([valor, nome]) => (
                <option key={valor} value={valor}>{nome}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bloqueio-obs" className={rotuloCampo}>Observação</label>
            <textarea
              id="bloqueio-obs"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={2}
              placeholder="Opcional"
              className="w-full px-3 py-2 rounded-lg border border-linha text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-petroleo resize-none"
            />
          </div>

          {chave && (
            <section aria-label="Pacientes afetados" className="space-y-3 border-t border-linha pt-4">
              {carregando && <p className="text-sm text-tinta-3">Procurando consultas neste período...</p>}
              {falhouLista && (
                <p role="alert" className="text-sm text-gengiva-escuro">
                  Não foi possível conferir as consultas deste período.{' '}
                  <button type="button" onClick={() => setVersao((v) => v + 1)} className="font-semibold underline">
                    Tentar de novo
                  </button>
                </p>
              )}
              {afetados && afetados.length === 0 && (
                <p className="text-sm text-tinta-3">
                  {pendentes ? 'Nenhum paciente pendente de aviso.' : 'Nenhum paciente marcado neste período.'}
                </p>
              )}
              {afetados && afetados.length > 0 && (
                <>
                  <p className="flex items-center gap-2 text-sm font-semibold text-tinta">
                    <TriangleAlert className="w-4 h-4 text-gengiva-escuro shrink-0" aria-hidden="true" />
                    {afetados.length} {afetados.length === 1 ? 'paciente marcado' : 'pacientes marcados'} neste período
                  </p>
                  <ul className="max-h-56 overflow-y-auto rounded-lg border border-linha divide-y divide-linha">
                    {afetados.map((a) => (
                      <li key={a.apt.id} className="flex items-start gap-2 px-3 py-2 text-sm">
                        {a.jaAvisado || a.impedimento || desconectado ? (
                          <span className="w-4 h-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <input
                            type="checkbox"
                            aria-label={`Avisar ${a.apt.patient?.name ?? 'paciente'}`}
                            checked={!desmarcados.has(a.apt.id)}
                            onChange={(e) => alternar(a.apt.id, e.target.checked)}
                            className="w-4 h-4 mt-0.5 shrink-0 accent-petroleo"
                          />
                        )}
                        <span className="tabular-nums text-tinta-2 shrink-0">{quandoConsulta(a.apt.start_time, timezone)}</span>
                        <span className="min-w-0 flex-1">
                          <span className="text-tinta">{a.apt.patient?.name ?? 'Paciente'}</span>
                          {a.apt.professional?.name && <span className="text-tinta-3"> · {a.apt.professional.name}</span>}
                          {a.jaAvisado && <span className="block text-xs text-tinta-3">já avisado</span>}
                          {!a.jaAvisado && a.impedimento && (
                            <span className="block text-xs text-tinta-3">
                              ({a.impedimento}) <Contato a={a} />
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {avisaveis.length > 0 && desconectado && (
                    <p role="status" className="text-sm text-gengiva-escuro">{AVISO_WHATSAPP_DESCONECTADO}</p>
                  )}
                  {avisaveis.length > 0 && !desconectado && (
                    <div>
                      <label htmlFor="bloqueio-mensagem" className={rotuloCampo}>Mensagem</label>
                      <textarea
                        id="bloqueio-mensagem"
                        value={modelo}
                        onChange={(e) => { setErro(''); setModelo(e.target.value) }}
                        rows={4}
                        className="w-full px-3 py-2 rounded-lg border border-linha text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-petroleo resize-y"
                      />
                      <p className="mt-1 text-xs text-tinta-3">
                        Variáveis: {'{paciente} {data} {hora} {profissional} {portal}'}
                      </p>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {erro && <div role="alert" className="p-3 rounded-lg bg-gengiva-50 text-gengiva-escuro text-sm">{erro}</div>}

          {progresso && <Progresso p={progresso} />}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={fechar}
              disabled={salvando}
              className="flex-1 h-10 rounded-lg border border-linha text-sm font-medium text-tinta-3 hover:bg-porcelana transition-colors disabled:opacity-50"
            >
              {salvo ? 'Fechar' : 'Cancelar'}
            </button>
            <button
              type="submit"
              disabled={salvando || carregando}
              className="flex-1 h-10 rounded-lg bg-petroleo text-white text-sm font-medium hover:bg-petroleo-escuro transition-colors disabled:opacity-50"
            >
              {salvando
                ? (marcados.length > 0 ? 'Enviando...' : 'Salvando...')
                : marcados.length > 0
                  ? `${editando ? 'Salvar e avisar' : 'Bloquear e avisar'} ${marcados.length}`
                  : editando ? 'Salvar alterações' : 'Bloquear'}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  )
}

type Envio = { bloqueio: Bloqueio; afetados: Afetado[]; resultados: ResultadoAviso[]; erro: string | null }

/** "Enviando avisos… 5 de 12" e, se outro envio estiver em andamento, a mensagem da espera. */
function Progresso({ p }: { p: ProgressoAviso }) {
  return (
    <div role="status" className="p-3 rounded-lg bg-petroleo-50 text-petroleo text-sm space-y-1">
      <p className="font-semibold tabular-nums">Enviando avisos… {p.feitos} de {p.total}</p>
      <p className="text-xs">Há uma pausa de alguns segundos entre as mensagens. Mantenha esta janela aberta.</p>
      {p.aviso && <p className="text-xs text-gengiva-escuro">{p.aviso} Tentando de novo em instantes…</p>}
    </div>
  )
}

/** Resumo do envio ("6 avisados, 1 falhou"), as falhas com o motivo e "Tentar de novo" só para elas. */
function ResultadoEnvio({ envio, timezone, enviando, progresso, onTentarDeNovo, onFechar }: {
  envio: Envio
  timezone: string
  enviando: boolean
  progresso: ProgressoAviso | null
  onTentarDeNovo: () => void
  onFechar: () => void
}) {
  const porId = new Map(envio.afetados.map((a) => [a.apt.id, a.apt]))
  const falhas = envio.resultados.filter((r): r is Extract<ResultadoAviso, { ok: false }> => !r.ok && r.motivo !== 'ja_avisado')
  const repetir = idsComFalha(envio.resultados)
  return (
    <div className="p-5 space-y-4">
      <p role="status" className="p-3 rounded-lg bg-petroleo-50 text-petroleo text-sm font-semibold">
        Bloqueio salvo. {resumoAviso(envio.resultados)}.
      </p>
      {envio.erro && (
        <p role="alert" className="p-3 rounded-lg bg-gengiva-50 text-gengiva-escuro text-sm">
          O envio parou ({envio.erro}). Os que ficaram sem aviso podem ser enviados em &quot;Tentar de novo&quot;.
        </p>
      )}
      {falhas.length > 0 && (
        <ul className="max-h-56 overflow-y-auto rounded-lg border border-linha divide-y divide-linha">
          {falhas.map((r) => {
            const apt = porId.get(r.id)
            return (
              <li key={r.id} className="px-3 py-2 text-sm">
                {apt && <span className="tabular-nums text-tinta-2">{quandoConsulta(apt.start_time, timezone)} </span>}
                <span className="text-tinta">{apt?.patient?.name ?? 'Paciente'}</span>
                <span className="block text-xs text-gengiva-escuro">{MOTIVO_FALHA[r.motivo] ?? r.motivo}</span>
              </li>
            )
          })}
        </ul>
      )}
      {progresso && <Progresso p={progresso} />}
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={onFechar}
          disabled={enviando}
          className="flex-1 h-10 rounded-lg border border-linha text-sm font-medium text-tinta-3 hover:bg-porcelana transition-colors disabled:opacity-50"
        >
          Fechar
        </button>
        {repetir.length > 0 && (
          <button
            type="button"
            onClick={onTentarDeNovo}
            disabled={enviando}
            className="flex-1 h-10 rounded-lg bg-petroleo text-white text-sm font-medium hover:bg-petroleo-escuro transition-colors disabled:opacity-50"
          >
            {enviando ? 'Enviando...' : 'Tentar de novo'}
          </button>
        )}
      </div>
    </div>
  )
}
