import { useEffect } from 'react'
import { toast } from 'sonner'
import { Modal } from './Modal'
import { Button } from './Button'
import { ActionButton } from './ActionButton'
import { CampoRecebimento } from './CampoRecebimento'
import { useApp } from '../context/AppContext'
import { useRecebimento } from '../hooks/useRecebimento'
import { reais } from '../lib/orcamento'
import type { OrdemServico } from '../types'

const selectCls =
  'w-full bg-surface-700 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text focus:border-accent/50 outline-none'

/**
 * "Confirmar recebimento" do Financeiro quando a loja configurou a
 * maquininha: pergunta a forma e as parcelas pra lançar a taxa certa.
 * (Sem maquininha configurada o Financeiro confirma direto, como sempre.)
 */
export function ReceberPagamentoModal({ os, onClose }: { os: OrdemServico | null; onClose: () => void }) {
  const { registrarPagamentoOS, clientes } = useApp()
  const rec = useRecebimento(os?.valorTotal ?? 0)

  useEffect(() => {
    if (os) rec.iniciar(os.formaPagamento)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os?.id])

  const confirmar = () => {
    if (!os) return
    registrarPagamentoOS(os.id, rec.forma, rec.recebimento)
    toast.success(rec.recebimento && rec.recebimento.taxa > 0
      ? 'Pagamento registrado! Receita e taxa da maquininha lançadas.'
      : 'Pagamento registrado! Receita lançada no Financeiro.')
    onClose()
  }

  const cliente = os ? clientes.find(c => c.id === os.clienteId)?.nome : ''

  return (
    <Modal isOpen={os !== null} onClose={onClose} title={`Receber OS #${os?.numero ?? ''}`} size="sm">
      <div className="space-y-4">
        <p className="text-sm text-gray-500">
          {cliente} · <b className="text-ui-text">{reais(os?.valorTotal ?? 0)}</b>
        </p>
        <div>
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">Como o cliente pagou</p>
          <CampoRecebimento rec={rec} selectCls={selectCls} />
        </div>
        <div className="flex justify-end gap-3 pt-4 border-t border-ui-border">
          <Button variant="secondary" onClick={onClose}>Cancelar</Button>
          <ActionButton onClick={confirmar}>Confirmar recebimento</ActionButton>
        </div>
      </div>
    </Modal>
  )
}
