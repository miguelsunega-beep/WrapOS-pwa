import { useEffect } from 'react'
import { toast } from 'sonner'
import { Modal } from './Modal'
import { ActionButton } from './ActionButton'
import { CampoRecebimento } from './CampoRecebimento'
import { useApp } from '../context/AppContext'
import { useRecebimento } from '../hooks/useRecebimento'
import { reais } from '../lib/orcamento'
import type { OrdemServico } from '../types'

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
    if (!os || !rec.forma) return false
    registrarPagamentoOS(os.id, rec.forma, rec.recebimento)
    toast.success(rec.recebimento && rec.recebimento.taxa > 0
      ? 'Pagamento registrado! Receita e taxa da maquininha lançadas.'
      : 'Pagamento registrado! Receita lançada no Financeiro.')
    onClose()
  }

  const cliente = os ? clientes.find(c => c.id === os.clienteId)?.nome : ''

  return (
    <Modal
      isOpen={os !== null}
      onClose={onClose}
      title={`Receber OS #${os?.numero ?? ''}`}
      size="sm"
      rodape={
        <ActionButton onClick={confirmar} disabled={!rec.forma} size="xl" variant="ok" className="w-full">
          {rec.forma ? 'Confirmar recebimento' : 'Escolha como recebeu'}
        </ActionButton>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-500">
          {cliente} · <b className="text-ui-text">{reais(os?.valorTotal ?? 0)}</b>
        </p>
        <div>
          <p className="text-[14px] font-bold text-ui-text mb-2">Como o cliente pagou?</p>
          <CampoRecebimento rec={rec} />
        </div>
      </div>
    </Modal>
  )
}
