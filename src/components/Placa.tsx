interface PlacaProps {
  placa?: string
}

/** Placa do carro (faixa azul em cima). Sem placa cadastrada, mostra o espaço vazio. */
export function Placa({ placa }: PlacaProps) {
  const texto = placa?.trim().toUpperCase()

  if (!texto) {
    return (
      <span className="w-[78px] h-[27px] rounded-[5px] border border-dashed border-gray-700 flex items-center justify-center text-[11px] font-semibold text-gray-500">
        sem placa
      </span>
    )
  }

  // Cores fixas de propósito: placa é branca nos dois temas.
  return (
    <span
      className="w-[78px] h-[27px] rounded-[5px] overflow-hidden flex flex-col"
      style={{ background: '#ffffff', border: '1.5px solid #15171a' }}
    >
      <span className="h-[6px] shrink-0" style={{ background: '#163e99' }} />
      <span className="flex-1 flex items-center justify-center font-placa font-semibold text-[14.5px] leading-none tracking-[0.06em]" style={{ color: '#111214' }}>
        {texto}
      </span>
    </span>
  )
}
