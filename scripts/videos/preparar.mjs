// Acesso à Clínica Demonstração (service key) e preparos de dados usados pelos roteiros.
// Só lê/escreve dados da clínica demo.

import { createClient } from '@supabase/supabase-js'

export const CLINICA_DEMO = 'Clínica Demonstração'

export async function clienteDemo(env) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: chave } = env
  if (!url || !chave) throw new Error('Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local')
  const db = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await db.from('clinics').select('id').eq('name', CLINICA_DEMO)
  if (error) throw new Error(`ler a clínica demo: ${error.message}`)
  if (data.length !== 1) throw new Error(`esperava 1 "${CLINICA_DEMO}", achei ${data.length} — rode npm run demo`)
  return { db, clinicId: data[0].id }
}

/** Nome e CPF do paciente do orçamento enviado pelo npm run demo (link MANUAL_ORCAMENTO_TOKEN). */
export async function pacienteDoOrcamento(db, clinicId, token) {
  if (!token) throw new Error('MANUAL_ORCAMENTO_TOKEN vazio — rode npm run demo')
  const { data, error } = await db.from('budget_links')
    .select('budgets(patients(name, cpf))').eq('token', token).eq('clinic_id', clinicId).single()
  if (error) throw new Error(`ler o orçamento do link: ${error.message}`)
  return { token, nome: data.budgets.patients.name, cpf: data.budgets.patients.cpf }
}

/** Id do usuário da conta demo (para a chave "Ok Dental neste computador"). */
export async function usuarioDemo(db, email) {
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 })
  if (error) throw new Error(`ler usuários: ${error.message}`)
  const u = data.users.find((x) => x.email === email)
  if (!u) throw new Error(`usuário ${email} não encontrado — rode npm run demo`)
  return u.id
}

/** Id do paciente da clínica demo pelo nome exato. */
export async function pacientePorNome(db, clinicId, nome) {
  const { data, error } = await db.from('patients').select('id').eq('clinic_id', clinicId).eq('name', nome)
  if (error) throw new Error(`ler paciente: ${error.message}`)
  if (data.length !== 1) throw new Error(`esperava 1 paciente "${nome}" na demo, achei ${data.length}`)
  return data[0].id
}
