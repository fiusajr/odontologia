import type { Metadata } from 'next'
import { createAdminClient } from '@/lib/supabase/admin'
import { createAvaliacaoDeps } from '@/lib/avaliacao/repo'
import { telaAvaliacao } from '@/lib/avaliacao/publico'
import TelaAvaliacao from '@/components/avaliacao/TelaAvaliacao'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Avaliação',
  robots: { index: false, follow: false },
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-full bg-porcelana-2 px-4 py-8">
      <div className="mx-auto w-full max-w-lg rounded-xl border border-linha bg-white p-6 text-center">{children}</div>
    </main>
  )
}

export default async function Page({ params }: PageProps<'/a/[token]'>) {
  const { token } = await params
  let tela
  try {
    tela = await telaAvaliacao(token, new Date(), createAvaliacaoDeps(createAdminClient()))
  } catch (e) {
    console.error('[a/page] falha:', (e as Error).message)
    return (
      <Card>
        <h1 className="text-lg font-semibold text-tinta">Não foi possível abrir a avaliação</h1>
        <p className="mt-2 text-sm text-tinta-3">Tente novamente em instantes.</p>
      </Card>
    )
  }

  if (tela.kind === 'indisponivel') {
    return (
      <Card>
        <h1 className="text-lg font-semibold text-tinta">Este link de avaliação não está mais disponível</h1>
      </Card>
    )
  }

  if (tela.kind === 'respondida' && tela.expirada) {
    return (
      <Card>
        <h1 className="text-lg font-semibold text-tinta">Este link de avaliação não está mais disponível</h1>
        <p className="mt-2 text-sm text-tinta-3">Obrigado pela sua avaliação!</p>
      </Card>
    )
  }

  if (tela.kind === 'respondida') {
    // no prazo: agradece e mantém o "Avaliar no Google" para quem fechou a aba antes de tocar
    return <TelaAvaliacao token={token} clinicaNome={tela.clinicaNome} googleUrl={tela.googleUrl} jaRespondida />
  }

  return (
    <TelaAvaliacao
      token={token}
      clinicaNome={tela.clinicaNome}
      googleUrl={tela.googleUrl}
      comentarioPendente={tela.comentarioPendente}
    />
  )
}
