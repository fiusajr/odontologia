import type { SupabaseClient } from '@supabase/supabase-js'
import type { AnamnesisTemplate } from '@/types'
import { createPortalDeps } from '../repo'
import type { CadastroPortal, FichaDeps, UltimaAnamnese } from './envio'
import { normalizarEndereco } from './validar'

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message)
}

export function createFichaDeps(admin: SupabaseClient): FichaDeps {
  return {
    async modelos(clinicId) {
      const { data, error } = await admin
        .from('anamnesis_templates')
        .select('id, clinic_id, name, questions, is_default, created_at')
        .eq('clinic_id', clinicId)
      check(error)
      return ((data ?? []) as unknown as AnamnesisTemplate[]).map((m) => ({
        ...m, questions: Array.isArray(m.questions) ? m.questions : [],
      }))
    },
    async ultimaAnamnese(clinicId, patientId) {
      const { data, error } = await admin
        .from('anamneses')
        .select('id, template_id, answers, notes, created_at, source, unchanged_from')
        .eq('clinic_id', clinicId)
        .eq('patient_id', patientId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(1)
      check(error)
      const a = ((data ?? []) as unknown as UltimaAnamnese[])[0]
      if (!a) return null
      const answers = a.answers && typeof a.answers === 'object' && !Array.isArray(a.answers) ? a.answers : {}
      return { ...a, answers }
    },
    async cadastro(clinicId, patientId) {
      const { data, error } = await admin
        .from('patients')
        .select('name, cpf, birthdate, whatsapp, phone, email, address, insurance_plan_id, insurance_card, insurance_card_valid_until')
        .eq('id', patientId)
        .eq('clinic_id', clinicId)
        .single()
      check(error)
      // Cadastro antigo ou importado: endereço sempre com as 7 chaves em texto (o formulário e o envio contam com isso).
      const c = data as unknown as CadastroPortal
      return { ...c, address: normalizarEndereco(c.address) }
    },
    async convenios(clinicId) {
      const { data, error } = await admin
        .from('insurance_plans')
        .select('id, name')
        .eq('clinic_id', clinicId)
        .order('name', { ascending: true })
      check(error)
      return (data ?? []) as { id: string; name: string }[]
    },
    async salvar(p) {
      const { data, error } = await admin.rpc('portal_salvar_ficha', {
        p_clinic: p.clinicId,
        p_patient: p.patientId,
        p_dados: p.dados,
        p_template: p.templateId,
        p_answers: p.answers,
        p_notes: p.notes,
        p_unchanged_from: p.unchangedFrom,
      })
      check(error)
      return data as string
    },
    registrarEvento: createPortalDeps(admin).registrarEvento,
  }
}
