import { Search, X } from 'lucide-react'

export interface OpcaoFiltro<T extends string> { valor: T; label: string; total?: number }

interface FiltrosProps<T extends string> {
  opcoes:   OpcaoFiltro<T>[]
  filtro:   T
  onFiltro: (f: T) => void
  /** Tocar no que já está ligado volta pra esse (listas em que "tudo" não tem botão). */
  semFiltro?: T
}

/** Botões de filtro com o número do lado: o número já é a informação, tocar mostra quem são. */
export function Filtros<T extends string>({ opcoes, filtro, onFiltro, semFiltro }: FiltrosProps<T>) {
  return (
    <div role="group" aria-label="Filtrar" className="flex gap-1.5 md:gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 md:flex-wrap">
      {opcoes.map(o => {
        const ativo = filtro === o.valor
        return (
          <button
            key={o.valor}
            aria-pressed={ativo}
            onClick={() => onFiltro(ativo && semFiltro !== undefined ? semFiltro : o.valor)}
            className={`h-10 px-3 md:px-3.5 rounded-full border text-[14px] font-bold whitespace-nowrap shrink-0 transition-colors ${
              ativo ? 'bg-accent border-accent text-white' : 'bg-surface-800 border-ui-border text-gray-400 md:hover:border-gray-500'}`}
          >
            {o.label}{o.total !== undefined && <> <span className={ativo ? 'ml-0.5 font-semibold' : 'ml-0.5 text-ui-text'}>{o.total}</span></>}
          </button>
        )
      })}
    </div>
  )
}

/** Campo de busca das listas (OS, Clientes, Estoque). */
export function CampoBusca({ valor, onChange, placeholder, className = '' }: {
  valor: string; onChange: (v: string) => void; placeholder: string; className?: string
}) {
  return (
    <div className={`relative w-full md:max-w-[340px] ${className}`}>
      <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
      <input
        type="text"
        autoComplete="off"
        autoCorrect="off"
        placeholder={placeholder}
        aria-label={placeholder}
        value={valor}
        onChange={e => onChange(e.target.value)}
        className="w-full h-11 md:h-10 rounded-[12px] border border-ui-border bg-surface-800 pl-10 pr-10 text-[15px] md:text-[14px] font-medium text-ui-text placeholder-gray-600 focus:border-accent outline-none transition-colors"
      />
      {valor && (
        <button onClick={() => onChange('')} aria-label="Limpar busca" className="absolute right-0 top-0 w-11 h-full flex items-center justify-center text-gray-500"><X size={16} /></button>
      )}
    </div>
  )
}
