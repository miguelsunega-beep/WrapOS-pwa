import { lerPlaca } from '../lib/busca'

interface PlacaProps {
  placa?: string
}

/**
 * Placa do carro, no modelo dela: a antiga é cinza (ABC-1234), a Mercosul é branca
 * com a faixa azul (ABC1D23). O que não é nenhuma das duas fica branco, sem faixa.
 */
export function Placa({ placa }: PlacaProps) {
  const { texto, modelo } = lerPlaca(placa)

  if (!texto) {
    return (
      <span className="w-[78px] h-[27px] rounded-[5px] border border-dashed border-gray-700 flex items-center justify-center text-[11px] font-semibold text-gray-500">
        sem placa
      </span>
    )
  }

  // Cores fixas de propósito: a placa é igual nos dois temas.
  return (
    <span
      data-placa={modelo ?? 'outra'}
      title={modelo === 'mercosul' ? 'Placa Mercosul' : modelo === 'antiga' ? 'Placa antiga' : undefined}
      className="w-[78px] h-[27px] shrink-0 rounded-[5px] overflow-hidden flex flex-col"
      style={modelo === 'antiga'
        ? { background: 'linear-gradient(#c9ccd0, #b3b7bc)', border: '1.5px solid #5d6268' }
        : { background: '#ffffff', border: '1.5px solid #15171a' }}
    >
      {modelo === 'mercosul' && (
        <span className="h-[7px] shrink-0 flex items-center justify-center" style={{ background: '#163e99' }}>
          {/* Desenhado, não escrito: não entra na busca nem no leitor de tela */}
          <span aria-hidden="true" className="font-placa font-semibold text-[6px] leading-none tracking-[0.14em] text-white before:content-['BRASIL']" />
        </span>
      )}
      {modelo === 'antiga' && <span aria-hidden="true" className="h-[3px] w-[40px] mt-[2px] mx-auto shrink-0 rounded-[1px]" style={{ background: '#8b9097' }} />}
      <span className="flex-1 flex items-center justify-center font-placa font-semibold text-[14.5px] leading-none tracking-[0.06em]" style={{ color: '#111214' }}>
        {texto}
      </span>
    </span>
  )
}
