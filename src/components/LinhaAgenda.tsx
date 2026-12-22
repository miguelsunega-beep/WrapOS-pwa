import { ChevronRight } from 'lucide-react'

interface Props {
  horario:   string
  /** Embaixo da hora: "hoje", "qui 24", "passou". */
  legenda:   string
  alerta?:   boolean
  carro:     string
  detalhe:   string
  onAbrir?:  () => void
  /** Sem isso, mostra só a setinha de abrir. */
  onChegou?: () => void
  /** Já chegou: "na loja", "concluído". */
  situacao?: string
}

/** Um horário da agenda (Início e Agenda): hora, carro e "Chegou", que abre a entrada já preenchida. */
export function LinhaAgenda({ horario, legenda, alerta, carro, detalhe, onAbrir, onChegou, situacao }: Props) {
  return (
    <div className="flex items-center gap-3 pl-3.5 pr-3 py-3">
      <button type="button" onClick={onAbrir} disabled={!onAbrir} className="flex-1 min-w-0 min-h-[44px] flex items-center gap-3 text-left">
        <span className="w-[54px] shrink-0">
          <span className="block text-[17px] font-extrabold text-ui-text leading-tight">{horario}</span>
          {legenda && <span className={`block text-[12px] font-semibold ${alerta ? 'text-red-400' : 'text-gray-500'}`}>{legenda}</span>}
        </span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold text-ui-text truncate">{carro}</span>
          <span className="block text-[13px] text-gray-500 truncate">{detalhe}</span>
        </span>
      </button>
      {onChegou
        ? <button type="button" onClick={onChegou} className="h-11 px-4 rounded-[12px] bg-accent/10 text-accent text-[14px] font-extrabold shrink-0 active:opacity-70">Chegou</button>
        : situacao
          ? <span className="text-[13px] font-semibold text-gray-500 shrink-0">{situacao}</span>
          : onAbrir && <ChevronRight size={18} className="text-gray-500 shrink-0" />}
    </div>
  )
}
