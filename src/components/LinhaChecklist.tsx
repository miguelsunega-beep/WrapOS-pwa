import { ChevronRight, ClipboardCheck } from 'lucide-react'
import { useJanelaChecklist } from '../context/JanelaChecklist'
import { useChecklist, useConfigChecklist } from '../hooks/useChecklist'
import { resumoChecklist } from '../lib/checklist'
import { quandoFoi } from '../lib/dateUtils'
import type { OrdemServico } from '../types'

/**
 * A linha do checklist dentro da OS. Não feito = um botão discreto, sem alerta: é opcional.
 * Enquanto busca, o lugar dela já fica reservado: nada desce debaixo do dedo.
 */
export function LinhaChecklist({ os, className = '' }: { os: OrdemServico; className?: string }) {
  const { abrir } = useJanelaChecklist()
  const { usar } = useConfigChecklist()
  const c = useChecklist(os.id)
  const encerrada = os.status === 'cancelado' || os.entregue === true
  if (!usar || (!c && encerrada)) return null
  return (
    <button type="button" disabled={c === undefined} onClick={() => abrir({ osId: os.id })} className={`w-full min-h-[56px] py-2 flex items-center gap-3 text-left ${className}`}>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-bold text-ui-text">Checklist de entrada</span>
        <span className="block text-[13px] text-gray-500 truncate">{c === undefined ? <>&nbsp;</> : c ? [resumoChecklist(c), quandoFoi(c.feitoEm), c.feitoPor.split(' ')[0]].filter(Boolean).join(' · ') : 'Opcional. Como o carro chegou'}</span>
      </span>
      {c
        ? <>
            <ClipboardCheck size={18} className="shrink-0" style={{ color: 'var(--wrap-ok)' }} aria-hidden="true" />
            {encerrada
              ? <ChevronRight size={18} className="text-gray-500 shrink-0" />
              : <span className="h-9 px-3.5 rounded-[10px] bg-surface-600 text-ui-text text-[14px] font-bold inline-flex items-center shrink-0">Editar</span>}
          </>
        : c === null && <span className="h-9 px-3.5 rounded-[10px] bg-accent/10 text-accent text-[14px] font-bold inline-flex items-center shrink-0">Fazer</span>}
    </button>
  )
}
