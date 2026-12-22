import { ChevronRight, MessageCircle } from 'lucide-react'
import type { OSPendente } from '../hooks/useFinanceiro'

/** Quem levou o carro e ainda não pagou: há quanto tempo, lembrete no WhatsApp e "Recebi". */
export function AReceber({ pendentes, total, oculto, onRecebi, onAbrirOS }: {
  pendentes: OSPendente[]
  total:     string
  /** Classe que borra os valores ("ocultar valores"). */
  oculto:    string
  onRecebi:  (osId: string) => void
  /** Ausente = a pessoa não abre OS. */
  onAbrirOS?: (osId: string) => void
}) {
  if (pendentes.length === 0) return null
  return (
    <section className="rounded-[14px] border border-amber-500/40 bg-surface-700 shadow-card overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 px-4 py-3 bg-amber-500/10">
        <h2 className="text-[16px] font-extrabold text-amber-400">A receber <span className="font-bold opacity-80">{pendentes.length}</span></h2>
        <p className={`text-[18px] font-extrabold text-amber-400 whitespace-nowrap ${oculto}`}>{total}</p>
      </div>
      <ul className="divide-y divide-ui-border max-h-[420px] overflow-y-auto">
        {pendentes.map(p => (
          <li key={p.id} className="flex items-center gap-1.5 pl-4 pr-3 py-2.5">
            <button type="button" onClick={() => onAbrirOS?.(p.id)} disabled={!onAbrirOS} className="flex-1 min-w-0 min-h-[44px] text-left group">
              <span className="flex items-center gap-1 text-[15px] font-bold text-ui-text">
                <span className="truncate">{p.clienteNome}</span>
                {onAbrirOS && <ChevronRight size={15} className="shrink-0 text-gray-600" />}
              </span>
              <span className="block text-[13px] text-gray-500 truncate">
                <span className={`font-bold text-ui-text ${oculto}`}>{p.valorFormatado}</span> · {p.quando} · {p.carro}
              </span>
            </button>
            {p.lembrar && (
              <a href={p.lembrar} target="_blank" rel="noopener noreferrer" aria-label={`Lembrar ${p.clienteNome} no WhatsApp`} title="Lembrar no WhatsApp"
                className="w-11 h-11 rounded-xl flex items-center justify-center text-emerald-400 shrink-0 active:bg-surface-600 md:hover:bg-surface-600">
                <MessageCircle size={20} />
              </a>
            )}
            <button type="button" onClick={() => onRecebi(p.id)} className="h-11 px-3.5 rounded-xl text-[14px] font-bold shrink-0" style={{ background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}>
              Recebi
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
