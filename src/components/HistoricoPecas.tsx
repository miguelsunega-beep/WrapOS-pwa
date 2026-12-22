import { iniciais } from '../hooks/useAcessos'

/** Bolinha com as iniciais de quem fez (histórico). */
export function MiniAvatar({ nome }: { nome: string }) {
  const sistema = nome === 'Sistema'
  return (
    <span
      className="w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 text-[11px] font-bold"
      style={sistema
        ? { background: 'var(--wrap-surface2)', color: 'var(--wrap-muted)' }
        : { background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.14)', color: 'var(--wrap-accent)' }}
    >
      {sistema ? '·' : iniciais(nome)}
    </span>
  )
}

/** "R$ 900,00 → R$ 1.050,00" (antigo riscado). */
export function AntesDepois({ antes, depois }: { antes?: string; depois?: string }) {
  if (!antes && !depois) return null
  return (
    <span className="inline-flex items-center gap-1.5 ml-1.5 text-[12px] align-baseline">
      <span className="line-through text-gray-500">{antes}</span>
      <span className="text-gray-500">→</span>
      <span className="font-semibold text-ui-text">{depois}</span>
    </span>
  )
}
