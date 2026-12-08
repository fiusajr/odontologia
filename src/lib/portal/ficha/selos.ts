import type { AnamnesisQuestion } from '@/types'

/** Selo da anamnese vinda do portal; `null` para as fichas feitas pela clínica. */
export function seloAnamnese(
  a: { source: 'clinica' | 'paciente'; unchanged_from: string | null; created_at: string },
  tz: string,
): string | null {
  if (a.source !== 'paciente') return null
  const data = new Intl.DateTimeFormat('pt-BR', {
    timeZone: tz, day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date(a.created_at))
  return a.unchanged_from
    ? `Confirmada pelo paciente sem mudanças em ${data}`
    : `Preenchida pelo paciente em ${data}`
}

/** Destaca só o "Sim" das perguntas de sim ou não. */
export function destacarResposta(q: AnamnesisQuestion, valor: string | undefined): boolean {
  return q.type === 'yesno' && valor === 'Sim'
}
