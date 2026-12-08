/**
 * Rotas que passam pelo proxy sem login e sem redirecionar quem já tem sessão:
 * link do orçamento, portal do paciente (/p/), avaliação pós-consulta (/a/), cron/webhooks (se autenticam sozinhos) e a página
 * de definir senha (quem chega do e-mail de convite) e /auth/confirmar (link de confirmação do e-mail do cadastro).
 */
export function rotaSemLogin(pathname: string): boolean {
  return (
    pathname === '/definir-senha' ||
    pathname.startsWith('/orcamento/') ||
    pathname.startsWith('/p/') ||
    pathname.startsWith('/a/') ||
    pathname === '/auth/confirmar' ||
    pathname.startsWith('/api/public/') ||
    pathname.startsWith('/api/cron/') ||
    pathname.startsWith('/api/webhooks/')
  )
}
