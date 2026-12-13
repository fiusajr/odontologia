// Localizadores comuns às telas do sistema, usados pelos roteiros da Série B.

/** Campo de formulário pelo texto do rótulo (os rótulos do sistema ficam logo acima do campo). */
export const campo = (c, rotulo, tipo = 'input') =>
  c.pc.locator('label').filter({ hasText: new RegExp(`^\\s*${rotulo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) })
    .first().locator('xpath=..').locator(tipo).first()

export const botao = (c, nome) => c.pc.getByRole('button', { name: nome, exact: true })

/** Contorna e aponta um elemento por um tempo, sem clicar. */
export async function mostrar(c, loc, ms = 1500) {
  const apagar = await c.destacar(loc)
  await c.apontar(loc)
  await c.pausa(ms)
  await apagar()
}

/** Nome do paciente no alto da ficha. */
export const fichaDe = (c, nome) => c.pc.getByRole('heading', { name: nome, level: 1 })
