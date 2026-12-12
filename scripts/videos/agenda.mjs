// Datas e horários da agenda para os roteiros (puras; testadas em tests/videos/agenda.test.ts).
// Fuso fixo de São Paulo (-03:00, sem horário de verão).

const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']

const utc = (ymd) => new Date(`${ymd}T12:00:00Z`)
const somarDias = (ymd, n) => { const d = utc(ymd); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const diaSemana = (ymd) => utc(ymd).getUTCDay()
const minutos = (hm) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m }
const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
const iso = (ymd, min) => `${ymd}T${hm(min)}:00-03:00`

/** Primeiro dia depois de `hoje` em que `horarios` (working_hours: { '1': [['08:00','12:00']] }) tem faixa. */
export function proximoDiaDeAtendimento(hoje, horarios) {
  for (let n = 1; n <= 14; n++) {
    const dia = somarDias(hoje, n)
    if (horarios?.[diaSemana(dia)]?.length) return dia
  }
  throw new Error('nenhum dia de atendimento nas próximas duas semanas')
}

/** Até `quantos` horários de `duracao` min, de hora em hora, dentro das faixas, sem conflito com `ocupados`. */
export function horariosLivres({ dia, faixas, duracao, quantos, ocupados }) {
  const ocup = ocupados.map((o) => [new Date(o.start).getTime(), new Date(o.end).getTime()])
  const livres = []
  for (const [ini, fim] of faixas) {
    for (let m = minutos(ini); m + duracao <= minutos(fim) && livres.length < quantos; m += 60) {
      const s = new Date(iso(dia, m)).getTime(), e = s + duracao * 60_000
      if (ocup.some(([a, b]) => s < b && a < e)) continue
      livres.push({ start: iso(dia, m), end: iso(dia, m + duracao) })
    }
  }
  return livres
}

function partes(isoTexto) {
  const [ymd, resto] = isoTexto.split('T')
  const [h, m] = resto.split(':').map(Number)
  const [, mes, dia] = ymd.split('-')
  return { ymd, h, m, dm: `${dia}/${mes}` }
}
const hora = ({ h, m }) => (m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`)

/** "1) sáb 12/12 às 8h com Dra. Fulana" — o formato das ofertas do agente (src/lib/agente/agendamento/ofertas.ts). */
export function linhaOferta(n, start, profissional) {
  const p = partes(start)
  return `${n}) ${DIAS_CURTOS[diaSemana(p.ymd)]} ${p.dm} às ${hora(p)} com ${profissional}`
}

/** "sábado, 12/12, às 8h com Dra. Fulana". */
export function quandoLongo(start, profissional) {
  const p = partes(start)
  return `${DIAS_LONGOS[diaSemana(p.ymd)]}, ${p.dm}, às ${hora(p)} com ${profissional}`
}

/** As duas datas caem na mesma semana da agenda (de segunda a domingo)? */
export function mesmaSemana(a, b) {
  const seg = (ymd) => somarDias(ymd, -((diaSemana(ymd) + 6) % 7))
  return seg(a) === seg(b)
}

/** De segunda a sexta da semana depois da de `hoje` (férias do vídeo de bloqueio). */
export function proximaSemanaUtil(hoje) {
  const segunda = somarDias(hoje, 7 - ((diaSemana(hoje) + 6) % 7))
  return { de: segunda, ate: somarDias(segunda, 4) }
}

const diaSaoPaulo = (isoTexto) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(isoTexto))

/**
 * Consultas do vídeo de remarcar, todas na mesma semana (nesta ou na próxima) e depois de `hoje`: duas ainda
 * agendadas (a primeira muda de dia, a segunda é cancelada) e um horário de 1 h vazio para todos, num dia útil
 * depois do da primeira. `consultas`: [{ paciente, status, start, end }], em ordem de horário.
 */
export function escolherRemarcacao(hoje, consultas) {
  const todas = consultas.map((c) => ({ ...c, dia: diaSaoPaulo(c.start) }))
  for (const base of [hoje, somarDias(hoje, 7)]) {
    const [a, b] = todas.filter((c) => c.status === 'scheduled' && c.dia > hoje && mesmaSemana(c.dia, base))
    if (!b) continue
    for (let dia = somarDias(a.dia, 1); mesmaSemana(dia, a.dia) && diaSemana(dia) >= 1 && diaSemana(dia) <= 5; dia = somarDias(dia, 1)) {
      const [livre] = horariosLivres({
        dia, faixas: [['14:00', '18:00'], ['08:00', '12:00']], duracao: 60, quantos: 1, ocupados: todas.filter((c) => c.dia === dia),
      })
      if (!livre) continue
      const so = (c) => ({ paciente: c.paciente, dia: c.dia })
      return { remarcar: so(a), cancelar: so(b), destino: { dia, hora: livre.start.slice(11, 16) } }
    }
  }
  throw new Error('faltam consultas agendadas na mesma semana — rode npm run demo')
}

/** Consulta mais recente já atendida (ou em atendimento) que aparece na agenda, fora os pacientes de `exceto`. */
export function ultimaAtendida(hoje, consultas, exceto) {
  const c = consultas
    .map((x) => ({ paciente: x.paciente, status: x.status, start: x.start, dia: diaSaoPaulo(x.start) }))
    .filter((x) => ['completed', 'in_progress'].includes(x.status) && x.dia <= hoje && diaSemana(x.dia) !== 0 && !exceto.includes(x.paciente))
    .sort((a, b) => (a.start < b.start ? -1 : 1)).at(-1)
  if (!c) throw new Error('nenhuma consulta já atendida — rode npm run demo')
  return { paciente: c.paciente, dia: c.dia }
}
