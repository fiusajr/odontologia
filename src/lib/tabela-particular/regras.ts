import type { ProcedimentoParticular } from './tipos'

export const MSG_VALOR_TABELA = 'Informe o valor (o procedimento não tem valor na tabela).'

export function valorFaltandoDaTabela(
  escolhido: ProcedimentoParticular | null,
  valorTexto: string,
): boolean {
  return !!escolhido && escolhido.value === null && valorTexto.trim() === ''
}

export type ValidacaoItensOrcamento =
  | { ok: true; indicesValidos: number[] }
  | { ok: false; erro: string }

export function validarItensOrcamento(
  itens: { procedure: string; unit_price: string }[],
): ValidacaoItensOrcamento {
  const indicesValidos: number[] = []
  for (let i = 0; i < itens.length; i++) {
    const nome = itens[i].procedure.trim()
    const preco = itens[i].unit_price.trim()
    if (!nome && !preco) continue
    if (!nome) return { ok: false, erro: `Informe o nome do procedimento ${i + 1}.` }
    if (!(parseFloat(preco) > 0)) return { ok: false, erro: `Informe o valor do procedimento ${i + 1}.` }
    indicesValidos.push(i)
  }
  if (indicesValidos.length === 0) return { ok: false, erro: 'Adicione ao menos um procedimento com valor.' }
  return { ok: true, indicesValidos }
}
