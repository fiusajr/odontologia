// Estado inicial da clínica demo: o que o npm run demo apaga e o que volta ao padrão.
// Testado em tests/demo/restauracao.test.ts.

// Apagadas nesta ordem (filhos antes dos pais), sempre filtrando pela clínica demo.
export const LIMPEZA = [
  'messages', 'conversations', 'budget_events', 'budget_signatures', 'budget_links', 'health_receipts',
  'fiscal_invoices', 'insurance_guide_items', 'insurance_guides', 'insurance_batches', 'commission_closings',
  'inventory_movements', 'inventory_kit_items', 'inventory_kits', 'inventory_lots', 'inventory_items',
  'prosthetic_events', 'prosthetics', 'laboratories', 'payments', 'evolutions', 'anamneses', 'documents',
  'treatments', 'budgets', 'appointments', 'agenda_blocks', 'expenses', 'expense_recurrences', 'cash_balances',
  'insurance_plan_procedures', 'patients', 'insurance_plans', 'ai_usage',
]

/** Campos de `clinics` que os vídeos alteram. Padrões do supabase/schema.sql; primeiros passos dispensados. */
export const CLINICA_INICIAL = {
  messaging_config: { window_start: '08:00', window_end: '20:00', daily_limit: 300, timezone: 'America/Sao_Paulo' },
  onboarding_dismissed_at: '2026-01-01T12:00:00Z',
  onboarding_completed_at: null,
}

/** Tipos de mensagem que nascem ligados (seed_message_settings, no schema.sql). */
export const MENSAGENS_LIGADAS = ['budget', 'budget_reminder', 'care']

/** Tabela particular como nasce: os nomes ficam, os valores saem. Devolve a resposta do banco. */
export const limparPrecos = (db, clinicId) =>
  db.from('private_procedures').update({ value: null }).eq('clinic_id', clinicId)
