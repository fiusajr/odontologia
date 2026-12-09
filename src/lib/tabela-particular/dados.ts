import type { SupabaseClient } from '@supabase/supabase-js'
import { padraoSemAcento } from '@/lib/busca/texto'
import type { ProcedimentoParticular } from './tipos'

const COLUNAS = 'id, clinic_id, name, category, value, active'
const ERRO_DUPLICADO = 'Já existe um procedimento com esse nome.'
const ERRO_NOME = 'Informe o nome do procedimento.'
const ERRO_VALOR = 'O valor não pode ser negativo.'
const ERRO_SALVAR = 'Não foi possível salvar o procedimento. Tente de novo.'

export async function carregarTabela(sb: SupabaseClient, clinicId: string): Promise<ProcedimentoParticular[]> {
  const { data, error } = await sb.from('private_procedures').select(COLUNAS).eq('clinic_id', clinicId).order('name')
  if (error) throw error
  return (data ?? []) as ProcedimentoParticular[]
}

export async function buscarProcedimentosParticulares(
  sb: SupabaseClient,
  clinicId: string,
  termo: string,
): Promise<ProcedimentoParticular[]> {
  const limpo = termo.replace(/[,()%*_\\]/g, '').trim()
  const { data, error } = await sb
    .from('private_procedures')
    .select(COLUNAS)
    .eq('clinic_id', clinicId)
    .eq('active', true)
    .filter('name', 'imatch', padraoSemAcento(limpo))
    .order('name')
    .limit(20)
  if (error) throw error
  return (data ?? []) as ProcedimentoParticular[]
}

export async function criarProcedimento(
  sb: SupabaseClient,
  clinicId: string,
  dados: { name: string; category: string | null; value: number | null },
): Promise<{ ok: true; item: ProcedimentoParticular } | { ok: false; erro: string }> {
  const name = dados.name.trim()
  if (!name) return { ok: false, erro: ERRO_NOME }
  if (dados.value !== null && dados.value < 0) return { ok: false, erro: ERRO_VALOR }
  const { data, error } = await sb
    .from('private_procedures')
    .insert({ clinic_id: clinicId, name, category: dados.category, value: dados.value })
    .select(COLUNAS)
    .single()
  if (error) {
    if (error.code === '23505') return { ok: false, erro: ERRO_DUPLICADO }
    console.error('[tabela-particular] criar procedimento', error)
    return { ok: false, erro: ERRO_SALVAR }
  }
  return { ok: true, item: data as ProcedimentoParticular }
}

export async function atualizarProcedimento(
  sb: SupabaseClient,
  id: string,
  patch: Partial<Pick<ProcedimentoParticular, 'name' | 'category' | 'value' | 'active'>>,
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const campos = { ...patch }
  if (campos.name !== undefined) {
    campos.name = campos.name.trim()
    if (!campos.name) return { ok: false, erro: ERRO_NOME }
  }
  if (campos.value != null && campos.value < 0) return { ok: false, erro: ERRO_VALOR }
  const { error } = await sb.from('private_procedures').update(campos).eq('id', id)
  if (error) {
    if (error.code === '23505') return { ok: false, erro: ERRO_DUPLICADO }
    console.error('[tabela-particular] atualizar procedimento', error)
    return { ok: false, erro: ERRO_SALVAR }
  }
  return { ok: true }
}
