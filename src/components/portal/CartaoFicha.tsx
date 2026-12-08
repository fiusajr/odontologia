import Link from 'next/link'

export default function CartaoFicha({ token }: { token: string }) {
  return (
    <section className="flex items-center justify-between gap-3 rounded-xl border border-gengiva-50 bg-gengiva-50 p-3">
      <div className="min-w-0">
        <h2 className="text-[13px] font-semibold text-gengiva-escuro">Atualize sua ficha de saúde</h2>
        <p className="text-[11px] text-tinta-3">Leva uns 2 minutos</p>
      </div>
      <Link href={`/p/${token}/ficha`} className="shrink-0 rounded-lg bg-petroleo px-3.5 py-2 text-xs font-semibold text-white">
        Começar
      </Link>
    </section>
  )
}
