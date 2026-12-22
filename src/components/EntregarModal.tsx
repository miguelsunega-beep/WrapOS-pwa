import { useEffect } from 'react'
import { Modal } from './Modal'
import { ActionButton } from './ActionButton'
import { CampoRecebimento } from './CampoRecebimento'
import { useApp } from '../context/AppContext'
import { useRecebimento } from '../hooks/useRecebimento'
import { useFinalizarOS } from '../hooks/useFinalizarOS'
import { nomeCarro } from '../lib/carro'
import { reais } from '../lib/orcamento'
import type { OrdemServico } from '../types'

/**
 * Entregar um carro que ainda não foi pago: pergunta como recebeu na hora da
 * retirada, pra não ficar nada esquecido em "a receber". Carro já pago não
 * passa por aqui: sai com um toque (ver useFinalizarOS.entregar).
 */
export function EntregarModal({ os, onClose }: { os: OrdemServico | null; onClose: () => void }) {
  const { clientes, veiculos } = useApp()
  const { entregar, receberEEntregar } = useFinalizarOS()
  const rec = useRecebimento(os?.valorTotal ?? 0)

  useEffect(() => {
    if (os) rec.iniciar(os.formaPagamento)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os?.id])

  const veiculo = os ? veiculos.find(v => v.id === os.veiculoId) : undefined
  const cliente = os ? clientes.find(c => c.id === os.clienteId) : undefined

  return (
    <Modal
      isOpen={os !== null}
      onClose={onClose}
      title="Receber e entregar"
      size="md"
      rodape={
        <div className="space-y-1.5">
          <ActionButton
            size="xl" variant="ok" className="w-full" disabled={!rec.forma}
            onClick={() => { if (!os || !rec.forma) return false; receberEEntregar(os, rec.forma, rec.recebimento); onClose() }}
          >
            {rec.forma ? 'Receber e entregar' : 'Escolha como recebeu'}
          </ActionButton>
          <button
            type="button"
            onClick={() => { if (os) entregar(os); onClose() }}
            className="w-full min-h-[44px] text-[14px] font-semibold text-gray-500"
          >
            Entregar sem receber (fica a receber)
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-extrabold text-ui-text truncate">{nomeCarro(veiculo)}</p>
            <p className="text-[13px] text-gray-500 truncate">{cliente?.nome}</p>
          </div>
          <p className="text-[20px] font-extrabold text-ui-text whitespace-nowrap">{reais(os?.valorTotal ?? 0)}</p>
        </div>
        <CampoRecebimento rec={rec} />
      </div>
    </Modal>
  )
}
