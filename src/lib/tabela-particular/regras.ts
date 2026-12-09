import type { ProcedimentoParticular } from './tipos'

export const MSG_VALOR_TABELA = 'Informe o valor (o procedimento não tem valor na tabela).'

export function valorFaltandoDaTabela(
  escolhido: ProcedimentoParticular | null,
  valorTexto: string,
): boolean {
  return !!escolhido && escolhido.value === null && valorTexto.trim() === ''
}
