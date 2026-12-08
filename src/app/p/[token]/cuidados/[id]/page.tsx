import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ShellPortal from '@/components/portal/ShellPortal'
import { TextoCuidado } from '@/components/cuidados/TextoCuidado'
import { dataDoInstante } from '@/components/portal/formato'
import { exigirSessao } from '@/lib/portal/pagina'
import { isUuid } from '@/lib/ia/rotas'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Cuidados',
  robots: { index: false, follow: false },
}

export default async function Page({ params }: PageProps<'/p/[token]/cuidados/[id]'>) {
  const { token, id } = await params
  const { sessao, deps } = await exigirSessao(token)
  if (!isUuid(id)) notFound()
  const cuidado = await deps.cuidado(sessao.clinicId, sessao.patientId, id)
  if (!cuidado) notFound()
  return (
    <ShellPortal token={token} sessao={sessao}>
      <article className="space-y-3 rounded-xl border border-linha bg-white p-4">
        <header>
          <h1 className="text-base font-semibold text-tinta">{cuidado.titulo}</h1>
          <p className="mt-0.5 text-[11px] text-tinta-3">Recebido em {dataDoInstante(cuidado.sent_at, sessao.clinica.timezone)}</p>
        </header>
        <TextoCuidado corpo={cuidado.corpo} />
      </article>
      <Link href={`/p/${token}/docs`} className="text-xs font-semibold text-petroleo">
        Voltar
      </Link>
    </ShellPortal>
  )
}
