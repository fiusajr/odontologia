'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  MOTIVOS_BLOQUEIO, formDoBloqueio, periodoDoBloqueio,
  type Bloqueio, type FormBloqueio, type MotivoBloqueio,
} from '@/lib/agenda/bloqueios'
import type { Professional } from '@/types'

interface ModalBloqueioProps {
  clinicId: string
  /** Fuso da clínica: o dia todo vai de 00:00 a 00:00 nele. */
  timezone: string
  profissionais: Professional[]
  /** Bloqueio a editar; sem ele, cria um novo. */
  inicial?: Bloqueio
  /** Valores do novo bloqueio: profissional do filtro (null = todos) e o dia (yyyy-MM-dd). */
  padrao?: { professionalId: string | null; data: string }
  onSalvo: (b: Bloqueio) => void
  onFechar: () => void
}

const campo = 'w-full h-10 px-3 rounded-lg border border-linha text-sm text-tinta bg-white focus:outline-none focus:ring-2 focus:ring-petroleo'
const rotuloCampo = 'block text-sm font-medium text-tinta mb-1'

function formInicial(inicial: Bloqueio | undefined, padrao: ModalBloqueioProps['padrao'], tz: string): FormBloqueio {
  if (inicial) return formDoBloqueio(inicial, tz)
  const data = padrao?.data ?? ''
  return { professionalId: padrao?.professionalId ?? null, de: data, ate: data, diaTodo: true, horaInicio: '08:00', horaFim: '18:00' }
}

export function ModalBloqueio({ clinicId, timezone, profissionais, inicial, padrao, onSalvo, onFechar }: ModalBloqueioProps) {
  // Montado só quando abre (a página desmonta ao fechar): o estado inicial vem das props.
  const [form, setForm] = useState<FormBloqueio>(() => formInicial(inicial, padrao, timezone))
  const [motivo, setMotivo] = useState<MotivoBloqueio>(inicial?.reason ?? 'ferias')
  const [obs, setObs] = useState(inicial?.notes ?? '')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const mudar = (patch: Partial<FormBloqueio>) => { setErro(''); setForm((f) => ({ ...f, ...patch })) }
  const editando = !!inicial

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErro('')
    const periodo = periodoDoBloqueio(form, timezone)
    if ('erro' in periodo) { setErro(periodo.erro); return }
    setSalvando(true)
    try {
      const supabase = createClient()
      const campos = {
        professional_id: form.professionalId,
        start_time: periodo.start,
        end_time: periodo.end,
        all_day: form.diaTodo,
        reason: motivo,
        notes: obs.trim() || null,
      }
      let res
      if (inicial) {
        res = await supabase.from('agenda_blocks').update(campos).eq('id', inicial.id).select('*').single()
      } else {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) { setErro('Sessão expirada. Entre de novo.'); return }
        res = await supabase.from('agenda_blocks').insert({ ...campos, clinic_id: clinicId, created_by: user.id }).select('*').single()
      }
      if (res.error || !res.data) {
        console.error('[agenda] erro ao salvar bloqueio:', res.error)
        setErro('Não foi possível salvar o bloqueio. Tente de novo.')
        return
      }
      onSalvo(res.data as Bloqueio)
    } catch (e) {
      console.error('[agenda] erro ao salvar bloqueio:', e)
      setErro('Não foi possível salvar o bloqueio. Tente novamente.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/50" onClick={onFechar} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-bloqueio"
        className="relative bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between p-5 border-b border-linha">
          <h2 id="titulo-bloqueio" className="text-base font-semibold text-tinta">
            {editando ? 'Editar bloqueio' : 'Bloquear agenda'}
          </h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 rounded text-tinta-3 hover:text-tinta">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={salvar} className="p-5 space-y-4">
          <div>
            <label htmlFor="bloqueio-profissional" className={rotuloCampo}>Profissional</label>
            <select
              id="bloqueio-profissional"
              value={form.professionalId ?? ''}
              onChange={(e) => mudar({ professionalId: e.target.value || null })}
              className={campo}
            >
              <option value="">Todos os profissionais</option>
              {profissionais.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bloqueio-de" className={rotuloCampo}>De</label>
              <input
                id="bloqueio-de"
                type="date"
                required
                value={form.de}
                onChange={(e) => mudar({ de: e.target.value, ...(form.ate < e.target.value ? { ate: e.target.value } : {}) })}
                className={campo}
              />
            </div>
            <div>
              <label htmlFor="bloqueio-ate" className={rotuloCampo}>Até</label>
              <input
                id="bloqueio-ate"
                type="date"
                required
                min={form.de || undefined}
                value={form.ate}
                onChange={(e) => mudar({ ate: e.target.value })}
                className={campo}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-tinta cursor-pointer w-fit">
            <input
              type="checkbox"
              checked={form.diaTodo}
              onChange={(e) => mudar({ diaTodo: e.target.checked })}
              className="w-4 h-4 accent-petroleo"
            />
            Dia todo
          </label>

          {!form.diaTodo && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="bloqueio-hora-inicio" className={rotuloCampo}>Início</label>
                <input
                  id="bloqueio-hora-inicio"
                  type="time"
                  required
                  value={form.horaInicio}
                  onChange={(e) => mudar({ horaInicio: e.target.value })}
                  className={campo}
                />
              </div>
              <div>
                <label htmlFor="bloqueio-hora-fim" className={rotuloCampo}>Fim</label>
                <input
                  id="bloqueio-hora-fim"
                  type="time"
                  required
                  value={form.horaFim}
                  onChange={(e) => mudar({ horaFim: e.target.value })}
                  className={campo}
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="bloqueio-motivo" className={rotuloCampo}>Motivo</label>
            <select
              id="bloqueio-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value as MotivoBloqueio)}
              className={campo}
            >
              {(Object.entries(MOTIVOS_BLOQUEIO) as [MotivoBloqueio, string][]).map(([valor, nome]) => (
                <option key={valor} value={valor}>{nome}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bloqueio-obs" className={rotuloCampo}>Observação</label>
            <textarea
              id="bloqueio-obs"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={2}
              placeholder="Opcional"
              className="w-full px-3 py-2 rounded-lg border border-linha text-sm text-tinta focus:outline-none focus:ring-2 focus:ring-petroleo resize-none"
            />
          </div>

          {erro && <div role="alert" className="p-3 rounded-lg bg-gengiva-50 text-gengiva-escuro text-sm">{erro}</div>}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onFechar}
              className="flex-1 h-10 rounded-lg border border-linha text-sm font-medium text-tinta-3 hover:bg-porcelana transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={salvando}
              className="flex-1 h-10 rounded-lg bg-petroleo text-white text-sm font-medium hover:bg-petroleo-escuro transition-colors disabled:opacity-50"
            >
              {salvando ? 'Salvando...' : editando ? 'Salvar alterações' : 'Bloquear'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
