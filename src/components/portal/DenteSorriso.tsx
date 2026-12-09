import { useId } from 'react'
import { ALTURA, COLO, GENGIVA, LARGURA, LINHA_GENGIVA, coroa, ehSuperior, raizes, tipoDoDente } from '@/components/paciente/odontogramaFormas'
import type { EstadoDente } from '@/lib/portal/sorriso'

const COROA_CLASSE: Record<EstadoDente, string> = {
  concluido: 'fill-success/20 stroke-success',
  andamento: 'fill-warning/20 stroke-warning',
  previsto: 'fill-petroleo-100 stroke-petroleo-medio',
}

export default function DenteSorriso({ n, estado }: { n: number; estado: EstadoDente | null }) {
  const id = useId()
  const superior = ehSuperior(n)
  const deciduo = n >= 50
  const tipo = tipoDoDente(n)
  const c = coroa(tipo, deciduo)
  return (
    <svg width="100%" viewBox={`-1 0 ${LARGURA + 2} ${ALTURA}`} overflow="visible" className="block" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}gengiva`} x1="0" y1={COLO + 3} x2="0" y2={COLO - 18} gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'var(--color-gengiva)', stopOpacity: 0.2 }} />
          <stop offset="1" style={{ stopColor: 'var(--color-gengiva)', stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <g transform={superior ? undefined : `matrix(1 0 0 -1 0 ${ALTURA})`}>
        {raizes(tipo, superior, deciduo).map((r, i) => (
          <path
            key={i}
            d={r.d}
            className={r.fundo ? 'fill-porcelana stroke-linha' : 'fill-porcelana-2 stroke-linha-forte'}
            strokeWidth={r.fundo ? 0.6 : 0.75}
          />
        ))}
        <path d={GENGIVA} fill={`url(#${id}gengiva)`} />
        <path d={LINHA_GENGIVA} fill="none" className="stroke-gengiva" strokeOpacity="0.45" strokeWidth="0.7" />
        <path
          d={c.d}
          className={estado ? COROA_CLASSE[estado] : 'fill-white stroke-linha-forte'}
          strokeWidth={estado ? 1.2 : 0.8}
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}
