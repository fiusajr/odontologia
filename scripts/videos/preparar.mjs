// Acesso à Clínica Demonstração (service key) e preparos de dados usados pelos roteiros.
// Só lê/escreve dados da clínica demo.

import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { horariosLivres, proximoDiaDeAtendimento } from './agenda.mjs'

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

/** Para a gravação se a clínica demo tiver WhatsApp cadastrado (em qualquer situação): aí uma mensagem poderia sair. */
export async function exigirSemWhatsApp(db, clinicId) {
  const { data, error } = await db.from('whatsapp_connections').select('status').eq('clinic_id', clinicId)
  if (error) throw new Error(`conferir a conexão do WhatsApp: ${error.message}`)
  if (data.length) throw new Error('a clínica demo tem um WhatsApp cadastrado; remova a conexão antes de gravar')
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

/**
 * Próximo dia com `duracao` min livres para a clínica toda (nenhum dentista ocupado, para a célula da agenda
 * aparecer vazia) e as iniciais dos horários. Devolve { dia, hora: 'HH:MM', pacientesDoDia: ids }.
 */
export async function horarioLivreDaClinica(db, clinicId, { duracao = 60 } = {}) {
  let dia = hojeSaoPaulo()
  for (let n = 0; n < 10; n++) {
    dia = proximoDiaDeAtendimento(dia, { 1: [['08:00', '18:00']], 2: [['08:00', '18:00']], 3: [['08:00', '18:00']], 4: [['08:00', '18:00']], 5: [['08:00', '18:00']] })
    const { data, error } = await db.from('appointments').select('patient_id, start_time, end_time').eq('clinic_id', clinicId)
      .gte('start_time', `${dia}T00:00:00-03:00`).lte('start_time', `${dia}T23:59:59-03:00`)
    if (error) throw new Error(`ler consultas: ${error.message}`)
    const [livre] = horariosLivres({
      dia, faixas: [['14:00', '18:00'], ['08:00', '12:00']], duracao, quantos: 1,
      ocupados: data.map((a) => ({ start: a.start_time, end: a.end_time })),
    })
    if (livre) return { dia, hora: livre.start.slice(11, 16), pacientesDoDia: data.map((a) => a.patient_id) }
  }
  throw new Error('nenhum horário livre nos próximos dias da demo')
}

/** Consultas de toda a clínica a partir de `de` (AAAA-MM-DD), em ordem: { paciente, telefone, dentista, status, start, end }. */
export async function consultasDaClinica(db, clinicId, de, ate = '2999-12-31') {
  const { data, error } = await db.from('appointments')
    .select('start_time, end_time, status, procedure, patients(name, phone), professionals(name)').eq('clinic_id', clinicId)
    .gte('start_time', `${de}T00:00:00-03:00`).lte('start_time', `${ate}T23:59:59-03:00`).order('start_time')
  if (error) throw new Error(`ler consultas: ${error.message}`)
  return data.map((a) => ({
    paciente: a.patients?.name, telefone: a.patients?.phone, dentista: a.professionals?.name,
    status: a.status, procedimento: a.procedure, start: a.start_time, end: a.end_time,
  }))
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

/**
 * Tratamento de convênio planejado e ainda sem guia, para o vídeo de guias: do primeiro paciente (por nome) com
 * carteirinha válida e sem tratamento de convênio, com um procedimento da tabela dele que exige autorização.
 */
export async function prepararGuia(db, clinicId) {
  const ler = async (tabela, campos) => {
    const { data, error } = await db.from(tabela).select(campos).eq('clinic_id', clinicId).order('name')
    if (error) throw new Error(`ler ${tabela}: ${error.message}`)
    return data
  }
  const hoje = hojeSaoPaulo()
  const pacientes = await ler('patients', 'id, name, insurance_plan_id, insurance_card, insurance_card_valid_until')
  const { data: tratamentos, error: e1 } = await db.from('treatments').select('patient_id, insurance_plan_id').eq('clinic_id', clinicId)
  if (e1) throw new Error(`ler treatments: ${e1.message}`)
  const ocupados = new Set(tratamentos.filter((t) => t.insurance_plan_id).map((t) => t.patient_id))
  const paciente = pacientes.find((p) => p.insurance_plan_id && p.insurance_card && p.insurance_card_valid_until >= hoje && !ocupados.has(p.id))
  if (!paciente) throw new Error('nenhum paciente com convênio e carteirinha válida na demo')

  const operadora = (await ler('insurance_plans', 'id, name')).find((p) => p.id === paciente.insurance_plan_id)
  const procedimento = (await ler('insurance_plan_procedures', 'id, insurance_plan_id, name, value, requires_authorization'))
    .find((p) => p.insurance_plan_id === paciente.insurance_plan_id && p.requires_authorization)
  if (!operadora || !procedimento) throw new Error('a operadora do paciente não tem procedimento que exija autorização — rode npm run demo')
  const dentista = (await ler('professionals', 'id, name')).find((p) => p.name === 'Dra. Ana Beatriz Costa')
  if (!dentista) throw new Error('dentista da demo não encontrada — rode npm run demo')

  const { error: e2 } = await db.from('treatments').insert({
    clinic_id: clinicId, patient_id: paciente.id, professional_id: dentista.id, procedure: procedimento.name,
    value: procedimento.value, status: 'planned', date: hoje,
    insurance_plan_id: operadora.id, insurance_procedure_id: procedimento.id,
  })
  if (e2) throw new Error(`criar o tratamento de convênio: ${e2.message}`)
  return { pacienteId: paciente.id, paciente: paciente.name, operadora: operadora.name, procedimento: procedimento.name }
}

/** Faz o cartão "Primeiros passos" voltar à Agenda da clínica demo (o npm run demo esconde de novo). */
export async function prepararPrimeirosPassos(db, clinicId) {
  const { error } = await db.from('clinics').update({ onboarding_dismissed_at: null, onboarding_completed_at: null }).eq('id', clinicId)
  if (error) throw new Error(`mostrar os primeiros passos: ${error.message}`)
}

/** Esvazia telefone e endereço da clínica demo e devolve os valores, para o vídeo preencher de novo. */
export async function prepararClinicaIncompleta(db, clinicId) {
  const { data, error: e1 } = await db.from('clinics').select('phone, address').eq('id', clinicId).single()
  if (e1) throw new Error(`ler a clínica: ${e1.message}`)
  if (!data.phone || !data.address) throw new Error('a clínica demo está sem telefone ou endereço — rode npm run demo')
  const { error: e2 } = await db.from('clinics').update({ phone: null, address: null }).eq('id', clinicId)
  if (e2) throw new Error(`esvaziar os dados da clínica: ${e2.message}`)
  return { telefone: data.phone, endereco: data.address }
}

// Avaliações fictícias da clínica demo (pedidas pelo dono para o vídeo de indicadores).
const NOTAS_DEMO = [
  { nota: 5, google: true, comentario: 'Atendimento excelente, a doutora explicou tudo com calma.' },
  { nota: 5, google: true, comentario: null },
  { nota: 4, google: false, comentario: 'Gostei muito, só esperei um pouco na recepção.' },
  { nota: 5, google: true, comentario: 'Equipe atenciosa e consultório muito limpo.' },
  { nota: 5, google: false, comentario: null },
  { nota: 3, google: false, comentario: 'O atendimento foi bom, mas atrasou quase 40 minutos.' },
  { nota: 5, google: true, comentario: 'Não senti dor nenhuma. Recomendo!' },
  { nota: 4, google: false, comentario: null },
  { nota: 5, google: true, comentario: 'Lembrete pelo WhatsApp ajudou muito.' },
  { nota: 5, google: false, comentario: null },
  { nota: 4, google: true, comentario: 'Muito bom, voltarei para a limpeza.' },
  null, null, null, // pedidos enviados ainda sem resposta (entram na taxa de resposta)
]

/**
 * Pedidos de avaliação para as consultas concluídas mais recentes do mês, com as notas de NOTAS_DEMO.
 * Os sem resposta ganham a mensagem 'review' como já enviada (status 'sent': nada sai). Idempotente.
 */
export async function prepararAvaliacoes(db, clinicId) {
  const hoje = hojeSaoPaulo()
  const { data: consultas, error: e1 } = await db.from('appointments')
    .select('id, start_time, patient_id, professional_id, patients(phone)')
    .eq('clinic_id', clinicId).eq('status', 'completed')
    .gte('start_time', `${hoje.slice(0, 8)}01T00:00:00-03:00`).lte('start_time', new Date().toISOString())
    .order('start_time', { ascending: false }).limit(NOTAS_DEMO.length)
  if (e1) throw new Error(`ler consultas concluídas: ${e1.message}`)
  if (consultas.length < NOTAS_DEMO.length) throw new Error(`poucas consultas concluídas no mês (${consultas.length}) — rode npm run demo`)

  const agora = Date.now(), hora = 3600_000
  const pedidos = consultas.map((a, i) => {
    const n = NOTAS_DEMO[i]
    const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(a.start_time))
    const respondida = n ? new Date(new Date(a.start_time).getTime() + 4 * hora).toISOString() : null
    return {
      clinic_id: clinicId, patient_id: a.patient_id, appointment_id: a.id, appointment_date: dia,
      professional_id: a.professional_id, dedupe_key: `video-a8-${a.id}`,
      token: randomBytes(32).toString('base64url'), expires_at: new Date(agora + 14 * 24 * hora).toISOString(),
      rating: n?.nota ?? null, comment: n?.comentario ?? null, answered_at: respondida,
      google_clicked_at: n?.google ? respondida : null,
    }
  })
  const { error: e2 } = await db.from('appointment_reviews').upsert(pedidos, { onConflict: 'clinic_id,dedupe_key', ignoreDuplicates: true })
  if (e2) throw new Error(`gravar avaliações: ${e2.message}`)

  const mensagens = consultas.filter((_, i) => !NOTAS_DEMO[i]).map((a) => ({
    clinic_id: clinicId, patient_id: a.patient_id, appointment_id: a.id, type: 'review', direction: 'out',
    phone: a.patients?.phone ?? '', body: 'Como foi sua consulta? Sua opinião ajuda a clínica.', status: 'sent',
    sent_at: new Date(new Date(a.start_time).getTime() + 2 * hora).toISOString(), dedupe_key: `video-a8-${a.id}`,
  }))
  const { error: e3 } = await db.from('messages').upsert(mensagens, { onConflict: 'clinic_id,dedupe_key', ignoreDuplicates: true })
  if (e3) throw new Error(`gravar pedidos enviados: ${e3.message}`)
}
