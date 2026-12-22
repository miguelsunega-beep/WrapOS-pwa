import { CampoRecebimento, Chave } from './CampoRecebimento'
import type { useRecebimento } from '../hooks/useRecebimento'

interface Props {
  rec:        ReturnType<typeof useRecebimento>
  naoPagou:   boolean
  onNaoPagou: (v: boolean) => void
  jaFoi:      boolean
  onJaFoi:    (v: boolean) => void
}

/**
 * As duas perguntas de quem está terminando o serviço: como recebeu e se o
 * carro já foi embora. Usado em "Já está pronto" (Dar entrada) e em Concluir.
 */
export function FechamentoOS({ rec, naoPagou, onNaoPagou, jaFoi, onJaFoi }: Props) {
  return (
    <div className="space-y-4">
      <div>
        <p className="text-[14px] font-bold text-ui-text mb-2">Como recebeu?</p>
        <CampoRecebimento rec={rec} naoPagou={{ marcado: naoPagou, onChange: onNaoPagou }} />
      </div>
      <label className="flex items-center justify-between gap-3 min-h-[52px] px-3.5 rounded-[12px] bg-surface-600 cursor-pointer select-none">
        <span>
          <span className="block text-[15px] font-bold text-ui-text">O carro já foi embora</span>
          <span className="block text-[12px] text-gray-500">{jaFoi ? 'Sai da loja junto com a OS' : 'Fica em "Pronto pra retirar"'}</span>
        </span>
        <Chave ligada={jaFoi} onChange={onJaFoi} />
      </label>
    </div>
  )
}
