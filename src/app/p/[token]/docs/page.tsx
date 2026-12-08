import Link from 'next/link'
import ShellPortal from '@/components/portal/ShellPortal'
import { dataDoInstante } from '@/components/portal/formato'
import { exigirSessao } from '@/lib/portal/pagina'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: PageProps<'/p/[token]/docs'>) {
  const { token } = await params
  const { sessao, deps } = await exigirSessao(token)
  const cuidados = await deps.cuidados(sessao.clinicId, sessao.patientId)
  const tz = sessao.clinica.timezone
  return (
    <ShellPortal token={token} sessao={sessao}>
      {cuidados.length === 0 ? (
        <p className="rounded-xl border border-linha bg-white p-4 text-xs text-tinta-3">
          Aqui vão aparecer seus documentos e cuidados após os procedimentos.
        </p>
      ) : (
        <>
          <h2 className="mx-0.5 text-[11px] font-semibold uppercase tracking-wide text-tinta-3">Cuidados após o procedimento</h2>
          <section className="rounded-xl border border-linha bg-white px-3 py-1">
            <ul>
              {cuidados.map((c) => (
                <li key={c.id} className="border-t border-porcelana first:border-t-0">
                  <Link href={`/p/${token}/cuidados/${c.id}`} className="flex items-start justify-between gap-2 py-2.5 text-xs">
                    <span className="min-w-0 break-words font-semibold text-tinta">{c.titulo}</span>
                    <span className="shrink-0 text-[11px] text-tinta-3">{dataDoInstante(c.sent_at, tz)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </ShellPortal>
  )
}
