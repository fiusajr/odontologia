// Pedaços da tela da Agenda usados pelos roteiros B4 e B5.
import { hojeSaoPaulo } from '../preparar.mjs'
import { mesmaSemana } from '../agenda.mjs'

const doisNomes = (t) => t.split(' ').slice(0, 2).join(' ')

export const coluna = (c, dia) => c.pc.locator(`td.fc-timegrid-col[data-date="${dia}"]`)
export const consulta = (c, dia, paciente) => coluna(c, dia).locator('.fc-event').filter({ hasText: doisNomes(paciente) }).first()

/** Abre a agenda na semana de `dia` antes de gravar (o cartão de abertura cobre a tela: clique direto no botão). */
export async function abrirNaSemana(c, dia) {
  await c.pc.locator('.fc-event').first().waitFor()
  const hoje = hojeSaoPaulo()
  if (!mesmaSemana(hoje, dia)) await c.pc.getByRole('button', { name: dia > hoje ? 'Próximo' : 'Anterior' }).dispatchEvent('click')
  await coluna(c, dia).locator('.fc-event').first().waitFor()
}

/** Ponto no meio da coluna do dia, na linha de meia hora que começa em `hora` (HH:MM). */
export async function pontoDoHorario(c, dia, hora) {
  const linha = await c.pc.locator(`td.fc-timegrid-slot-lane[data-time="${hora}:00"]`).boundingBox()
  const col = await coluna(c, dia).boundingBox()
  return { x: col.x + col.width / 2, y: linha.y + linha.height / 4 }
}
