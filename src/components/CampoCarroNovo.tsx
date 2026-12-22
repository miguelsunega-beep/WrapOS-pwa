import { Check, Search, X } from 'lucide-react'
import { nomeCarro, sugerirCarros } from '../lib/carro'
import type { Veiculo } from '../types'

interface Props {
  texto:     string
  carro:     { marca: string; modelo: string } | null
  daLoja:    Veiculo[]
  onTexto:   (t: string) => void
  onCarro:   (c: { marca: string; modelo: string } | null) => void
  autoFocus?: boolean
}

/** Qual é o carro: digita 2 ou 3 letras e toca. O que não está na lista vale do jeito que foi escrito. */
export function CampoCarroNovo({ texto, carro, daLoja, onTexto, onCarro, autoFocus }: Props) {
  if (carro) {
    return (
      <button
        type="button"
        onClick={() => { onCarro(null); onTexto('') }}
        className="w-full min-h-[48px] px-3.5 rounded-[12px] border-2 border-accent bg-accent/10 text-accent flex items-center gap-2 text-[15px] font-bold text-left"
      >
        <Check size={16} strokeWidth={2.6} /> <span className="flex-1">{nomeCarro(carro)}</span>
        <X size={17} aria-label="Trocar carro" />
      </button>
    )
  }
  const sugestoes = sugerirCarros(texto, daLoja, texto.trim() ? 6 : 5)
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
        <input
          type="text"
          autoComplete="off"
          autoCorrect="off"
          autoFocus={autoFocus}
          placeholder="Ex.: Civic, T-Cross, 320i"
          aria-label="Qual é o carro"
          value={texto}
          onChange={e => onTexto(e.target.value)}
          className="w-full h-12 rounded-[12px] border-2 border-ui-border bg-surface-700 pl-10 pr-3 text-[16px] font-semibold text-ui-text placeholder-gray-600 placeholder:font-medium focus:border-accent outline-none"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {sugestoes.map(s => (
          <button
            key={s.marca + s.modelo}
            type="button"
            onClick={() => onCarro({ marca: s.marca, modelo: s.modelo })}
            className="min-h-[44px] px-3.5 rounded-[12px] border border-ui-border bg-surface-700 text-[14px] font-bold text-ui-text active:bg-surface-600 md:hover:border-gray-500"
          >
            {nomeCarro(s)}
          </button>
        ))}
        {texto.trim().length > 1 && sugestoes.length === 0 && (
          <p className="text-[13px] text-gray-500">Não está na lista: vai ficar “{texto.trim()}”.</p>
        )}
      </div>
    </div>
  )
}
