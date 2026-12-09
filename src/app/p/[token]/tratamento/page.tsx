import ShellPortal from '@/components/portal/ShellPortal'
import MeuSorriso from '@/components/portal/MeuSorriso'
import ListaTratamento from '@/components/portal/ListaTratamento'
import { exigirSessao } from '@/lib/portal/pagina'
import { montarSorriso } from '@/lib/portal/sorriso'
import { separarTratamento } from '@/lib/portal/visao'

export const dynamic = 'force-dynamic'

export default async function Page({ params }: PageProps<'/p/[token]/tratamento'>) {
  const { token } = await params
  const { sessao, deps } = await exigirSessao(token)
  const tratamentos = await deps.tratamentos(sessao.clinicId, sessao.patientId)
  const { falta, feito } = separarTratamento(tratamentos)
  return (
    <ShellPortal token={token} sessao={sessao}>
      <MeuSorriso view={montarSorriso(tratamentos)} />
      <ListaTratamento falta={falta} feito={feito} />
    </ShellPortal>
  )
}
