import { blocosDoTexto, type Parte } from '@/lib/portal/cuidados/texto'

function Partes({ partes }: { partes: Parte[] }) {
  return (
    <>
      {partes.map((p, i) => (p.negrito ? <strong key={i}>{p.texto}</strong> : <span key={i}>{p.texto}</span>))}
    </>
  )
}

export function TextoCuidado({ corpo }: { corpo: string }) {
  return (
    <div className="space-y-3 text-sm text-tinta">
      {blocosDoTexto(corpo).map((b, i) =>
        b.tipo === 'paragrafo' ? (
          <p key={i} className="whitespace-pre-line">
            <Partes partes={b.partes} />
          </p>
        ) : (
          <ul key={i} className="list-disc pl-5 space-y-1">
            {b.itens.map((item, j) => (
              <li key={j}>
                <Partes partes={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  )
}
