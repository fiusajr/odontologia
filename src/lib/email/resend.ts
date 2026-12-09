const URL_RESEND = 'https://api.resend.com/emails'
const REMETENTE_PADRAO = 'Sistema Dental <avisos@sistemadental.com.br>'

export type MensagemEmail = { para: string[]; assunto: string; texto: string }

/** Envia e-mail de texto pelo Resend. Nunca lança: devolve false sem chave, sem destinatário ou em falha. */
export async function enviarEmail(
  msg: MensagemEmail,
  opts: { fetch?: typeof fetch; env?: Record<string, string | undefined> } = {},
): Promise<boolean> {
  const env = opts.env ?? process.env
  const doFetch = opts.fetch ?? fetch
  const chave = env.RESEND_API_KEY
  if (!chave || msg.para.length === 0) return false
  try {
    const res = await doFetch(URL_RESEND, {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_REMETENTE || REMETENTE_PADRAO,
        to: msg.para,
        subject: msg.assunto,
        text: msg.texto,
      }),
    })
    if (!res.ok) {
      console.error('[email] Resend recusou o envio, status', res.status)
      return false
    }
    return true
  } catch (e) {
    console.error('[email] falha ao enviar:', (e as Error).message)
    return false
  }
}
