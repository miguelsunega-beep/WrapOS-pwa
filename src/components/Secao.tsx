import type { ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

/** Parte que fica fechada, com o resumo à vista; abre no toque. Usada na OS e no checklist. */
export function Secao({ titulo, resumo, alerta, aberta, onAlternar, children }: {
  titulo: string; resumo: string; alerta?: boolean; aberta: boolean; onAlternar: () => void; children: ReactNode
}) {
  return (
    <section className="border-t border-ui-border">
      <button type="button" onClick={onAlternar} aria-expanded={aberta} className="w-full min-h-[56px] py-2 flex items-center gap-3 text-left">
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-bold text-ui-text">{titulo}</span>
          {!aberta && <span className={`block text-[13px] truncate ${alerta ? 'text-amber-400 font-semibold' : 'text-gray-500'}`}>{resumo}</span>}
        </span>
        <ChevronDown size={18} className={`text-gray-500 shrink-0 transition-transform ${aberta ? 'rotate-180' : ''}`} />
      </button>
      {aberta && <div className="pb-5">{children}</div>}
    </section>
  )
}
