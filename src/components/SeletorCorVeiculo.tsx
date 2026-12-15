import { useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { CORES_VEICULO, corDaLista } from '../lib/coresVeiculo'

const OUTRA = '__outra__'

interface Props {
  valor: string
  onChange: (cor: string) => void
  /** Classe dos campos (mesmo visual do formulário onde está). */
  inputCls: string
}

/**
 * Cor do carro numa lista (no iPhone abre a roleta do sistema), com a bolinha
 * da cor escolhida do lado. "Outra cor" libera um campo de texto livre.
 */
export function SeletorCorVeiculo({ valor, onChange, inputCls }: Props) {
  const daLista = corDaLista(valor)
  // Cor digitada que não está na lista abre direto em "Outra cor"
  const [outra, setOutra] = useState(!!valor.trim() && !daLista)
  useEffect(() => { if (valor.trim() && !corDaLista(valor)) setOutra(true) }, [valor])

  const selecionado = outra ? OUTRA : daLista?.nome ?? ''

  return (
    <div className="space-y-2">
      <div className="relative">
        <span
          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full pointer-events-none"
          style={daLista
            ? { background: daLista.hex, border: '1px solid rgba(128,128,128,0.4)' }
            : { border: '1.5px dashed var(--wrap-border2)' }}
        />
        <select
          value={selecionado}
          onChange={e => {
            if (e.target.value === OUTRA) { setOutra(true); onChange('') }
            else { setOutra(false); onChange(e.target.value) }
          }}
          aria-label="Cor do carro"
          className={`${inputCls} pl-9 pr-9 appearance-none cursor-pointer ${selecionado ? '' : 'text-gray-500'}`}
        >
          <option value="">Escolha a cor</option>
          {CORES_VEICULO.map(c => <option key={c.nome} value={c.nome}>{c.nome}</option>)}
          <option value={OUTRA}>Outra cor…</option>
        </select>
        <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
      </div>
      {outra && (
        <input
          value={valor}
          onChange={e => onChange(e.target.value)}
          placeholder="Qual cor? Ex.: Azul Royal"
          aria-label="Outra cor"
          className={inputCls}
          autoFocus={!valor}
        />
      )}
    </div>
  )
}
