import { useState, useEffect } from 'react'
import { ChevronDown } from 'lucide-react'
import { Modal } from './Modal'
import { ActionButton } from './ActionButton'
import { MaterialSelector } from './MaterialSelector'
import { FechamentoOS } from './FechamentoOS'
import { useApp } from '../context/AppContext'
import { useRecebimento } from '../hooks/useRecebimento'
import { useFinalizarOS } from '../hooks/useFinalizarOS'
import { nomeCarro } from '../lib/carro'
import { reais } from '../lib/orcamento'
import type { OrdemServico, MaterialUsado } from '../types'

interface ConcluirOSModalProps {
  os: OrdemServico | null
  onClose: () => void
  /** chamado após concluir com sucesso, com o estado de pagamento escolhido */
  onConcluded?: (osId: string, pago: boolean) => void
}

/** Concluir a OS: como recebeu, se o carro já foi embora e, só se precisar, o material usado. */
export function ConcluirOSModal({ os, onClose, onConcluded }: ConcluirOSModalProps) {
  const { produtos, clientes, veiculos } = useApp()
  const { finalizar } = useFinalizarOS()
  const [materiais, setMateriais] = useState<MaterialUsado[]>([])
  const [verMaterial, setVerMaterial] = useState(false)
  const [naoPagou, setNaoPagou] = useState(false)
  const [jaFoi, setJaFoi] = useState(true)
  // Forma recebida + taxa da maquininha (se a loja configurou)
  const rec = useRecebimento(os?.valorTotal ?? 0)

  // Ao abrir, parte dos materiais já salvos na OS (via OSModal > Salvar) para não perdê-los.
  // A forma recebida começa igual à prevista da OS; sem previsão, nada vem marcado.
  useEffect(() => {
    if (!os) return
    setMateriais(os.materiaisUsados ?? [])
    setVerMaterial((os.materiaisUsados ?? []).length > 0)
    setNaoPagou(false)
    setJaFoi(true)
    rec.iniciar(os.formaPagamento)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os?.id])

  const escolheu = naoPagou || rec.forma !== ''

  const confirmar = () => {
    if (!os || !escolheu) return false
    finalizar(os, {
      materiais,
      pago: !naoPagou,
      forma: rec.forma,
      recebimento: rec.recebimento,
      entregar: jaFoi,
    })
    onConcluded?.(os.id, !naoPagou)
    onClose()
  }

  const veiculo = os ? veiculos.find(v => v.id === os.veiculoId) : undefined
  const cliente = os ? clientes.find(c => c.id === os.clienteId) : undefined

  return (
    <Modal
      isOpen={os !== null}
      onClose={onClose}
      title={`Concluir OS #${os?.numero ?? ''}`}
      size="md"
      rodape={
        <ActionButton onClick={confirmar} disabled={!escolheu} size="xl" variant="ok" className="w-full">
          {!escolheu ? 'Escolha como recebeu' : jaFoi ? 'Concluir e entregar' : 'Concluir OS'}
        </ActionButton>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[17px] font-extrabold text-ui-text truncate">{nomeCarro(veiculo)}</p>
            <p className="text-[13px] text-gray-500 truncate">
              {[cliente?.nome, os?.servicos.map(s => s.nome).join(' + ')].filter(Boolean).join(' · ')}
            </p>
          </div>
          <p className="text-[20px] font-extrabold text-ui-text whitespace-nowrap">{reais(os?.valorTotal ?? 0)}</p>
        </div>

        <FechamentoOS
          rec={rec}
          naoPagou={naoPagou}
          // Não pagou: o carro normalmente ainda está na loja (dá pra mudar na chave)
          onNaoPagou={v => { setNaoPagou(v); setJaFoi(!v) }}
          jaFoi={jaFoi}
          onJaFoi={setJaFoi}
        />

        {/* Material: fechado até alguém precisar (quase nenhuma OS usa) */}
        {verMaterial ? (
          <div>
            <p className="text-[14px] font-bold text-ui-text mb-2">Material usado</p>
            <MaterialSelector materiais={materiais} onChange={setMateriais} produtos={produtos} />
          </div>
        ) : (
          <button type="button" onClick={() => setVerMaterial(true)} className="min-h-[44px] inline-flex items-center gap-1 text-[14px] font-semibold text-gray-500">
            Usou material do estoque? <ChevronDown size={16} />
          </button>
        )}
      </div>
    </Modal>
  )
}
