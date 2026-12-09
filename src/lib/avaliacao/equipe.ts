import type { SupabaseClient } from '@supabase/supabase-js'
import { pode } from '@/lib/acesso/permissoes'
import type { Permissoes } from '@/lib/acesso/modulos'
import { mesDe, primeiroDia, ultimoDia } from '@/lib/comissoes/periodo'
import { isUuid } from '@/lib/ia/uuid'
import { normalizeMessagingConfig } from '@/lib/messaging/config'
import { fetchAll } from '@/lib/messaging/cycleData'
import { todayYmd } from '@/lib/messaging/time'
import { NOTA_BAIXA_MAX, notaBaixa, resumo } from './regras'
import { statusDasMensagens } from './repo'

/**
 * Lado da clínica: lista e resumo das avaliações (/relatorios/avaliacoes) e
 * "Marcar como resolvida". Toda consulta é pela clínica da sessão (withClinic);
 * nada da requisição escolhe a clínica.
 *
 * Período: pela data da consulta (appointment_date, já no dia local da clínica).
 * "Para retornar" (lista e contagem) não depende do período: são todas as notas
 * de 1 a 3 da clínica ainda sem resolução, para que uma queixa da virada do mês
 * não suma da tela.
 */

export type LinhaEquipe = {
  id: string
  appointment_date: string
  dedupe_key: string
  patient_id: string
  paciente_nome: string
  paciente_whatsapp: string | null
  dentista: string | null
  rating: number | null
  comment: string | null
  answered_at: string | null
  google_clicked_at: string | null
  resolved_at: string | null
}

export interface EquipeDeps {
  /** Fuso da clínica (messaging_config.timezone). */
  fuso(clinicId: string): Promise<string>
  /** Todos os pedidos da clínica com appointment_date em [de, ate]. */
  pedidosDoPeriodo(clinicId: string, de: string, ate: string): Promise<LinhaEquipe[]>
  /** Todos os pedidos da clínica com nota de 1 a 3 e resolved_at null, de qualquer período. */
  pendentesDeRetorno(clinicId: string): Promise<LinhaEquipe[]>
  /** dedupe_key -> status da mensagem. */
  statusDasMensagens(clinicId: string, keys: string[]): Promise<Map<string, string>>
  /** update … where id, clinic_id, rating <= 3 e resolved_at null; false se nada mudou. */
  marcarResolvida(clinicId: string, id: string, userId: string, agora: Date): Promise<boolean>
  /** Nota e resolução do pedido da clínica, ou null se não existe nela. */
  situacao(clinicId: string, id: string): Promise<{ rating: number | null; resolved_at: string | null } | null>
}

export type Filtro = 'retornar' | 'todas'

export type ItemAvaliacao = {
  id: string
  appointment_date: string
  paciente: { id: string; nome: string; whatsapp: string | null }
  dentista: string | null
  rating: number
  comment: string | null
  answered_at: string | null
  google_clicked_at: string | null
  resolved_at: string | null
  paraRetornar: boolean
}

export type RespostaAvaliacoes = {
  resumo: ReturnType<typeof resumo>
  itens: ItemAvaliacao[]
  podeResolver: boolean
  filtro: Filtro
  de: string
  ate: string
}

type Resultado = { status: number; body: unknown }

const DIA_RE = /^\d{4}-\d{2}-\d{2}$/
/** Um ano e pouco: o bastante para qualquer filtro da tela, sem varrer a tabela toda. */
const PERIODO_MAX_DIAS = 366

function diaValido(s: string | null): s is string {
  if (!s || !DIA_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

function paraRetornar(l: { rating: number | null; resolved_at: string | null }): boolean {
  return l.rating !== null && notaBaixa(l.rating) && l.resolved_at === null
}

export async function listarAvaliacoes(
  input: { clinicId: string; params: URLSearchParams; agora: Date; permissoes: Permissoes },
  deps: EquipeDeps,
): Promise<Resultado> {
  const { clinicId, params, agora, permissoes } = input
  const deParam = params.get('de')
  const ateParam = params.get('ate')
  const filtroParam = params.get('filtro')

  let de: string
  let ate: string
  if (deParam === null && ateParam === null) {
    const mes = mesDe(todayYmd(agora, await deps.fuso(clinicId)))
    de = primeiroDia(mes)
    ate = ultimoDia(mes)
  } else {
    if (!diaValido(deParam) || !diaValido(ateParam) || deParam > ateParam) {
      return { status: 422, body: { error: 'Período inválido' } }
    }
    const dias = (Date.parse(`${ateParam}T00:00:00Z`) - Date.parse(`${deParam}T00:00:00Z`)) / 86_400_000
    if (dias > PERIODO_MAX_DIAS) return { status: 422, body: { error: 'Período inválido' } }
    de = deParam
    ate = ateParam
  }
  if (filtroParam !== null && filtroParam !== 'retornar' && filtroParam !== 'todas') {
    return { status: 422, body: { error: 'Filtro inválido' } }
  }

  const [linhas, pendentes] = await Promise.all([
    deps.pedidosDoPeriodo(clinicId, de, ate),
    deps.pendentesDeRetorno(clinicId),
  ])
  // Só os não respondidos precisam do status (respondidos já contam na taxa).
  const semResposta = linhas.filter((l) => l.rating === null).map((l) => l.dedupe_key)
  const status = semResposta.length ? await deps.statusDasMensagens(clinicId, semResposta) : new Map<string, string>()

  const retornar = pendentes.filter(paraRetornar)
  const r = {
    ...resumo(
      linhas.map((l) => ({
        rating: l.rating,
        // Taxa de resposta: só conta pedido cuja mensagem saiu (R2: 'sent'; fila não conta).
        enviada: status.get(l.dedupe_key) === 'sent',
        google_clicked_at: l.google_clicked_at,
        resolved_at: l.resolved_at,
      })),
    ),
    // Sem período: o cartão bate com a lista "Para retornar".
    paraRetornar: retornar.length,
  }

  const filtro: Filtro = filtroParam ?? (retornar.length > 0 ? 'retornar' : 'todas')
  const verContato = pode(permissoes, 'pacientes', 'read')

  const itens: ItemAvaliacao[] = (filtro === 'retornar' ? retornar : linhas.filter((l) => l.rating !== null))
    .sort((a, b) => (b.answered_at ?? '').localeCompare(a.answered_at ?? '') || a.id.localeCompare(b.id))
    .map((l) => ({
      id: l.id,
      appointment_date: l.appointment_date,
      paciente: { id: l.patient_id, nome: l.paciente_nome, whatsapp: verContato ? l.paciente_whatsapp : null },
      dentista: l.dentista,
      rating: l.rating as number,
      comment: l.comment,
      answered_at: l.answered_at,
      google_clicked_at: l.google_clicked_at,
      resolved_at: l.resolved_at,
      paraRetornar: paraRetornar(l),
    }))

  const body: RespostaAvaliacoes = { resumo: r, itens, podeResolver: pode(permissoes, 'pacientes', 'write'), filtro, de, ate }
  return { status: 200, body }
}

const NAO_ENCONTRADA = { status: 404, body: { error: 'Avaliação não encontrada' } }

/**
 * PATCH { resolvida: true }. Update atômico condicionado; quando nada muda, a
 * situação diz por quê: não existe na clínica (404), nota não é baixa (409) ou
 * já estava resolvida (200 idempotente, sem trocar quem resolveu).
 */
export async function resolverAvaliacao(
  input: { clinicId: string; userId: string; id: string; body: unknown; agora: Date },
  deps: EquipeDeps,
): Promise<Resultado> {
  const { clinicId, userId, id, body, agora } = input
  if (!isUuid(id)) return NAO_ENCONTRADA
  if (!body || typeof body !== 'object' || (body as { resolvida?: unknown }).resolvida !== true) {
    return { status: 422, body: { error: 'Pedido inválido' } }
  }
  if (await deps.marcarResolvida(clinicId, id, userId, agora)) return { status: 200, body: { ok: true } }

  const s = await deps.situacao(clinicId, id)
  if (!s) return NAO_ENCONTRADA
  if (s.rating === null || !notaBaixa(s.rating)) {
    return { status: 409, body: { error: 'Só avaliações com nota de 1 a 3 podem ser marcadas como resolvidas' } }
  }
  return { status: 200, body: { ok: true } }
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

type Nome = { name: string | null }
type Um<T> = T | T[] | null
const primeiro = <T>(v: Um<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v)

type LinhaBanco = Omit<LinhaEquipe, 'paciente_nome' | 'paciente_whatsapp' | 'dentista'> & {
  patients: Um<Nome & { whatsapp: string | null; phone: string | null }>
  professionals: Um<Nome>
}

const COLUNAS =
  'id, appointment_date, dedupe_key, patient_id, rating, comment, answered_at, google_clicked_at, resolved_at, patients(name, whatsapp, phone), professionals(name)'

function paraLinha({ patients, professionals, ...l }: LinhaBanco): LinhaEquipe {
  const p = primeiro(patients)
  return {
    ...l,
    paciente_nome: p?.name ?? '',
    paciente_whatsapp: p?.whatsapp || p?.phone || null,
    dentista: primeiro(professionals)?.name ?? null,
  }
}

export function createEquipeDeps(admin: SupabaseClient): EquipeDeps {
  return {
    async fuso(clinicId) {
      const { data, error } = await admin.from('clinics').select('messaging_config').eq('id', clinicId).maybeSingle()
      check(error)
      return normalizeMessagingConfig((data as { messaging_config: unknown } | null)?.messaging_config).timezone
    },

    async pedidosDoPeriodo(clinicId, de, ate) {
      const rows = await fetchAll<LinhaBanco>((a, b) =>
        admin
          .from('appointment_reviews')
          .select(COLUNAS)
          .eq('clinic_id', clinicId)
          .gte('appointment_date', de)
          .lte('appointment_date', ate)
          .order('id')
          .range(a, b),
      )
      return rows.map(paraLinha)
    },

    async pendentesDeRetorno(clinicId) {
      const rows = await fetchAll<LinhaBanco>((a, b) =>
        admin
          .from('appointment_reviews')
          .select(COLUNAS)
          .eq('clinic_id', clinicId)
          .lte('rating', NOTA_BAIXA_MAX)
          .is('resolved_at', null)
          .order('id')
          .range(a, b),
      )
      return rows.map(paraLinha)
    },

    statusDasMensagens: (clinicId, keys) => statusDasMensagens(admin, clinicId, keys),

    async marcarResolvida(clinicId, id, userId, agora) {
      const { data, error } = await admin
        .from('appointment_reviews')
        .update({ resolved_at: agora.toISOString(), resolved_by: userId })
        .eq('id', id)
        .eq('clinic_id', clinicId)
        .lte('rating', NOTA_BAIXA_MAX)
        .is('resolved_at', null)
        .select('id')
      check(error)
      return (data ?? []).length > 0
    },

    async situacao(clinicId, id) {
      const { data, error } = await admin
        .from('appointment_reviews')
        .select('rating, resolved_at')
        .eq('id', id)
        .eq('clinic_id', clinicId)
        .maybeSingle()
      check(error)
      return (data as { rating: number | null; resolved_at: string | null } | null) ?? null
    },
  }
}
