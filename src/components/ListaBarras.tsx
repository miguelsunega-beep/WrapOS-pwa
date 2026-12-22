export interface ItemBarra {
  nome:     string
  valorStr: string
  /** 0 a 100, em relação ao maior da lista. */
  pct:      number
  /** Linha pequena embaixo do nome ("39 vezes · média R$ 158"). */
  detalhe?: string
}

/** Ranking em barras: nome e valor em cima, barra embaixo. Uma cor só, o tamanho é que fala. */
export function ListaBarras({ itens, oculto = '' }: { itens: ItemBarra[]; oculto?: string }) {
  return (
    <ul className="space-y-3">
      {itens.map(i => (
        <li key={i.nome}>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[14px] font-bold text-ui-text truncate">{i.nome}</p>
            <p className={`text-[14px] font-extrabold text-ui-text whitespace-nowrap tabular-nums ${oculto}`}>{i.valorStr}</p>
          </div>
          {i.detalhe && <p className="text-[13px] text-gray-500">{i.detalhe}</p>}
          <div className="mt-1.5 h-2 rounded-r-[4px] bg-surface-600 overflow-hidden" aria-hidden>
            <div className="h-full rounded-r-[4px]" style={{ width: `${Math.max(i.pct, 1.5)}%`, background: 'var(--wrap-accent)' }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
