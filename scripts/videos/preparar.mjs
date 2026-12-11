// Acesso à Clínica Demonstração (service key) e preparos de dados usados pelos roteiros.
// Só lê/escreve dados da clínica demo.

import { randomBytes } from 'node:crypto'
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

/** Dentista da clínica demo pelo nome (id, nome e working_hours). */
export async function dentistaPorNome(db, clinicId, nome) {
  const { data, error } = await db.from('professionals').select('id, name, working_hours').eq('clinic_id', clinicId).eq('name', nome).single()
  if (error) throw new Error(`ler dentista "${nome}": ${error.message}`)
  return data
}

/** Consultas não canceladas do dentista num dia (YYYY-MM-DD, horário de São Paulo). */
export async function consultasDoDia(db, clinicId, professionalId, dia) {
  const { data, error } = await db.from('appointments').select('start_time, end_time')
    .eq('clinic_id', clinicId).eq('professional_id', professionalId).neq('status', 'cancelled')
    .gte('start_time', `${dia}T00:00:00-03:00`).lt('start_time', `${dia}T23:59:59-03:00`)
  if (error) throw new Error(`ler consultas: ${error.message}`)
  return data.map((a) => ({ start: a.start_time, end: a.end_time }))
}

/** Marca a consulta como o agente faz (mesma função do banco, origem 'whatsapp'). */
export async function marcarComoAgente(db, { clinicId, patientId, professionalId, start, end, procedure }) {
  const { data, error } = await db.rpc('book_whatsapp_appointment', {
    p_clinic_id: clinicId, p_patient_id: patientId, p_professional_id: professionalId,
    p_start: start, p_end: end, p_procedure: procedure, p_replace_id: null, p_source: 'whatsapp',
  })
  if (error) throw new Error(`marcar consulta: ${error.message}`)
  return data
}

export const hojeSaoPaulo = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())

const ddmmaaaa = (ymd) => ymd.split('-').reverse().join('/')

/**
 * Deixa o portal pronto para o paciente demo: liga o portal (com marcação pelo portal e ficha de
 * saúde, mantendo o resto da configuração), garante o link, manda a orientação de Extração e
 * antedata a última ficha de saúde em 8 meses (o portal pede revisão depois de 6).
 * Não mexe no plano: o portal já precisa estar no plano da clínica demo.
 */
export async function prepararPortal(db, clinicId, patientId) {
  const { data: plano, error: e0 } = await db.rpc('modulo_no_plano', { p_clinic: clinicId, p_modulo: 'portal_paciente' })
  if (e0) throw new Error(`conferir o plano: ${e0.message}`)
  if (!plano) throw new Error('o plano da clínica demo não inclui o Portal do paciente — inclua pelo Admin')

  const { data: cli, error: e1 } = await db.from('clinics').select('portal_config, agent_config').eq('id', clinicId).single()
  if (e1) throw new Error(`ler a clínica: ${e1.message}`)
  const tipos = (cli.agent_config?.tipos ?? []).filter((t) => t.ativo).map((t) => t.id)
  const portal_config = { ...(cli.portal_config ?? {}), enabled: true, booking_enabled: true, tipos_liberados: tipos, ficha_saude: true }
  const { error: e2 } = await db.from('clinics').update({ portal_config }).eq('id', clinicId)
  if (e2) throw new Error(`ligar o portal: ${e2.message}`)

  const { data: link, error: e3 } = await db.rpc('portal_garantir_link', {
    p_clinic: clinicId, p_patient: patientId, p_token: randomBytes(32).toString('base64url'),
  })
  if (e3) throw new Error(`gerar o link do portal: ${e3.message}`)
  const token = (Array.isArray(link) ? link[0] : link)?.token
  if (!token) throw new Error('o banco não devolveu o link do portal')

  const { data: guia, error: e4 } = await db.from('care_guides').select('id, titulo, corpo')
    .eq('clinic_id', clinicId).eq('titulo', 'Extração').single()
  if (e4) throw new Error(`ler a orientação de Extração: ${e4.message}`)
  const { error: e5 } = await db.from('patient_care_guides').insert({
    clinic_id: clinicId, patient_id: patientId, guide_id: guia.id, titulo: guia.titulo, corpo: guia.corpo, via: 'manual',
  })
  if (e5) throw new Error(`enviar a orientação: ${e5.message}`)

  const antiga = new Date(Date.now() - 240 * 24 * 3600 * 1000).toISOString()
  const { data: fichas, error: e6 } = await db.from('anamneses').update({ created_at: antiga })
    .eq('clinic_id', clinicId).eq('patient_id', patientId).select('id')
  if (e6) throw new Error(`antedatar a ficha de saúde: ${e6.message}`)
  if (!fichas.length) throw new Error('o paciente demo não tem ficha de saúde — rode npm run demo')

  const { data: pac, error: e7 } = await db.from('patients').select('name, birthdate').eq('id', patientId).single()
  if (e7) throw new Error(`ler o paciente: ${e7.message}`)
  if (!pac.birthdate) throw new Error('o paciente demo está sem data de nascimento')
  return { token, nome: pac.name, nascimento: ddmmaaaa(pac.birthdate) }
}

/**
 * Deixa "A receber" com cara de cobrança automática, sem tocar no Asaas: marca parcelas em aberto
 * do seed como carnê/cobrança avulsa e grava lembretes como já enviados (status 'sent': a fila do
 * WhatsApp só pega 'queued', nada sai). Idempotente (lembretes com dedupe_key própria).
 * Para se a clínica demo tiver conexão de pagamento (aí as linhas falariam com o Asaas de verdade).
 */
export async function prepararCobranca(db, clinicId) {
  const { data: con, error: e0 } = await db.from('payment_connections').select('clinic_id').eq('clinic_id', clinicId)
  if (e0) throw new Error(`conferir conexão de pagamento: ${e0.message}`)
  if (con.length) throw new Error('a clínica demo tem conexão de pagamento — o vídeo de cobrança não marca parcelas como do Asaas nesse caso')

  const { data: abertas, error: e1 } = await db.from('payments')
    .select('id, due_date, payment_method, patient_id, patients(name, phone)')
    .eq('clinic_id', clinicId).in('status', ['pending', 'overdue']).order('due_date')
  if (e1) throw new Error(`ler parcelas: ${e1.message}`)
  const de = (nome, metodo) => abertas.filter((p) => p.patients?.name === nome && p.payment_method === metodo)
  const carne = de('Maria Silva Santos', 'boleto')
  const pix = de('Lucas Ferreira Gomes', 'pix')[0]
  const boleto = de('Camila Rodrigues Dias', 'boleto')[0]
  if (carne.length < 2 || !pix || !boleto) throw new Error('parcelas do seed não encontradas — rode npm run demo')

  const marcar = async (ids, campos) => {
    const { error } = await db.from('payments').update(campos).in('id', ids)
    if (error) throw new Error(`marcar parcelas: ${error.message}`)
  }
  await marcar(carne.map((p) => p.id), { charge_kind: 'carne' })
  await marcar([pix.id, boleto.id], { charge_kind: 'avulsa' })

  const dia = 86400_000
  const lembretes = [
    { p: pix, tipo: 'payment_due', ha: 2, texto: 'Olá, Lucas! Sua parcela venceu. Segue o link para pagar pelo Pix.' },
    { p: boleto, tipo: 'payment_due', ha: 1, texto: 'Olá, Camila! Seu boleto venceu. Segue o link para pagar.' },
    { p: carne[0], tipo: 'charge', ha: 3, texto: 'Olá, Maria! Seu carnê foi gerado. Segue o link das parcelas.' },
  ].map(({ p, tipo, ha, texto }) => ({
    clinic_id: clinicId, patient_id: p.patient_id, payment_id: p.id, type: tipo, direction: 'out',
    phone: p.patients.phone, body: texto, status: 'sent', sent_at: new Date(Date.now() - ha * dia).toISOString(),
    scheduled_for: new Date(Date.now() - ha * dia).toISOString(), dedupe_key: `video-a7-${p.id}`,
  }))
  const { error: e2 } = await db.from('messages').upsert(lembretes, { onConflict: 'clinic_id,dedupe_key', ignoreDuplicates: true })
  if (e2) throw new Error(`gravar lembretes: ${e2.message}`)
}
