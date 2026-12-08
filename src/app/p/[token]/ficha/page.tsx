import type { Metadata } from 'next'
import Link from 'next/link'
import ShellPortal from '@/components/portal/ShellPortal'
import FormFicha from '@/components/portal/FormFicha'
import { exigirSessao } from '@/lib/portal/pagina'
import { createAdminClient } from '@/lib/supabase/admin'
import { createFichaDeps } from '@/lib/portal/ficha/repo'
import { montarTelaFicha } from '@/lib/portal/ficha/envio'
import { exibirTelefone } from '@/lib/mascaras'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Ficha de saúde',
  robots: { index: false, follow: false },
}

function cpfOculto(cpf: string | null): string {
  const d = (cpf ?? '').replace(/\D/g, '')
  return d.length >= 2 ? `***.***.***-${d.slice(-2)}` : '—'
}

function dataBr(iso: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'
}

export default async function Page({ params }: PageProps<'/p/[token]/ficha'>) {
  const { token } = await params
  const { sessao } = await exigirSessao(token)
  let tela
  try {
    tela = await montarTelaFicha(sessao, new Date(), createFichaDeps(createAdminClient()))
  } catch (e) {
    console.error('[portal/ficha] falha:', (e as Error).message)
    tela = { kind: 'indisponivel' as const }
  }

  if (tela.kind === 'indisponivel') {
    return (
      <ShellPortal token={token} sessao={sessao}>
        <section className="space-y-3 rounded-xl border border-linha bg-white p-4 text-center">
          <p className="text-sm font-semibold text-tinta">A ficha de saúde não está disponível agora</p>
          <Link href={`/p/${token}`} className="block rounded-lg bg-petroleo px-4 py-2.5 text-sm font-semibold text-white">Voltar ao início</Link>
        </section>
      </ShellPortal>
    )
  }

  const { cadastro } = tela
  const { name, cpf, birthdate, whatsapp, ...dados } = cadastro
  return (
    <ShellPortal token={token} sessao={sessao}>
      <FormFicha
        token={token}
        kind={tela.kind}
        somenteLeitura={{
          nome: name || '—',
          cpf: cpfOculto(cpf),
          nascimento: dataBr(birthdate),
          whatsapp: whatsapp ? exibirTelefone(whatsapp) : '—',
        }}
        dados={dados}
        convenios={tela.convenios}
        templateId={tela.modelo.id}
        perguntas={tela.modelo.questions}
        respostas={tela.respostas}
        revisadaId={tela.revisadaId}
      />
    </ShellPortal>
  )
}
