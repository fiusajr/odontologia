export type Parte = { texto: string; negrito: boolean }
export type Bloco = { tipo: 'paragrafo'; partes: Parte[] } | { tipo: 'lista'; itens: Parte[][] }

/** `**x**` vira negrito; um `**` sem par fica literal. Tudo mais é texto (nunca HTML). */
function partesDaLinha(linha: string): Parte[] {
  const partes: Parte[] = []
  let resto = linha
  let literal = ''
  while (resto.length > 0) {
    const abre = resto.indexOf('**')
    const fecha = abre === -1 ? -1 : resto.indexOf('**', abre + 2)
    if (abre === -1 || fecha === -1 || fecha === abre + 2) {
      literal += resto
      break
    }
    literal += resto.slice(0, abre)
    if (literal) partes.push({ texto: literal, negrito: false })
    literal = ''
    partes.push({ texto: resto.slice(abre + 2, fecha), negrito: true })
    resto = resto.slice(fecha + 2)
  }
  if (literal) partes.push({ texto: literal, negrito: false })
  return partes
}

export function blocosDoTexto(corpo: string): Bloco[] {
  const blocos: Bloco[] = []
  for (const bruto of corpo.replace(/\r\n/g, '\n').split(/\n[ \t]*\n/)) {
    const linhas = bruto.split('\n').filter((l) => l.trim() !== '')
    let paragrafo: string[] = []
    let lista: Parte[][] = []
    const fechaParagrafo = () => {
      if (paragrafo.length) blocos.push({ tipo: 'paragrafo', partes: partesDaLinha(paragrafo.join('\n')) })
      paragrafo = []
    }
    const fechaLista = () => {
      if (lista.length) blocos.push({ tipo: 'lista', itens: lista })
      lista = []
    }
    for (const l of linhas) {
      if (l.startsWith('- ')) {
        fechaParagrafo()
        lista.push(partesDaLinha(l.slice(2)))
      } else {
        fechaLista()
        paragrafo.push(l)
      }
    }
    fechaParagrafo()
    fechaLista()
  }
  return blocos
}
