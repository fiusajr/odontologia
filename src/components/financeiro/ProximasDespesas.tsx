import { dataBr } from '@/lib/estoque/formatar'
import { formatCurrency } from '@/lib/utils'
import { categoryLabel } from '@/lib/livro-caixa/categorias'
import type { Expense } from '@/types'

// Cartão do Painel com as despesas do mês que falta pagar.
export function ProximasDespesas({ despesas }: { despesas: Expense[] }) {
  const pendentes = despesas.filter((e) => e.status === 'pending')
  if (pendentes.length === 0) return null

  return (
    <div className="bg-white rounded-xl border border-linha p-5">
      <h3 className="font-semibold text-tinta mb-3">Próximas despesas</h3>
      <div className="space-y-2">
        {pendentes.map((exp) => (
          <div key={exp.id} className="flex items-center justify-between py-2 border-b border-porcelana last:border-0">
            <div>
              <p className="text-sm font-medium text-tinta">{exp.description}</p>
              <p className="text-xs text-tinta-4">{categoryLabel(exp.category)} · Vence {exp.due_date ? dataBr(exp.due_date) : '—'}</p>
            </div>
            <span className="text-sm font-semibold text-[#EF4444]">{formatCurrency(exp.amount)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
