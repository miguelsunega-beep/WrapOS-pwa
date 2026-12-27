import { useEffect, useState } from 'react'
import { CalendarClock, Hand, Loader2, Package, Play, StickyNote } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from './Button'
import { Placa } from './Placa'
import { MaterialSelector } from './MaterialSelector'
import { LinhaChecklist } from './LinhaChecklist'
import { useApp } from '../context/AppContext'
import { isOSAtrasada } from '../lib/osStatus'
import { nomeCarro } from '../lib/carro'
import { reaisCheio as reais } from '../lib/dinheiro'
import { usePerfil } from '../context/PerfilContext'
import type { Cliente, MaterialUsado, OrdemServico, Veiculo } from '../types'

interface Props {
  os:      OrdemServico | null
  cliente: Cliente | null
  veiculo: Veiculo | null
  onClose: () => void
  /** Quem pode receber: abre a conclusão (forma de pagamento) da OS. */
  onConcluir?: (osId: string) => void
}


const dataHora = (iso?: string) => {
  if (!iso) return null
  const d = new Date(iso.length <= 10 ? `${iso}T12:00:00` : iso)
  if (isNaN(d.getTime())) return null
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
    + (iso.length > 10 ? ` às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : '')
}

/**
 * A OS do jeito que o técnico precisa: o carro, o serviço, o prazo, a etapa e
 * o material usado. Sem preço, sem pagamento, sem excluir.
 */
export function FichaOSTecnico({ os: osAberta, cliente, veiculo, onClose, onConcluir }: Props) {
  const { ordens, produtos, mudarStatusOS, salvarMateriaisOS } = useApp()
  const { pode } = usePerfil()
  // A OS como está agora (a tela guarda a da hora que abriu): etapa e material atualizam na hora
  const os = osAberta ? ordens.find(o => o.id === osAberta.id) ?? osAberta : null
  const [materiais, setMateriais] = useState<MaterialUsado[]>([])
  const [salvando, setSalvando] = useState(false)

  useEffect(() => { setMateriais(os?.materiaisUsados ?? []) }, [os?.id, os?.materiaisUsados])

  if (!os) return null

  const emExecucao = os.status === 'em_andamento'
  const concluida  = os.status === 'concluido'
  const atrasada   = isOSAtrasada(os)
  const prazo      = dataHora(os.dataSaidaPrevista)
  const mudouMaterial = JSON.stringify(materiais) !== JSON.stringify(os.materiaisUsados ?? [])

  const salvarMaterial = () => {
    setSalvando(true)
    salvarMateriaisOS(os.id, materiais.filter(m => m.origem === 'estoque' ? !!m.produtoId : !!m.nome?.trim()))
    setTimeout(() => setSalvando(false), 400)
  }

  const etapaBtn = (ativo: boolean) =>
    `flex-1 h-12 rounded-[12px] inline-flex items-center justify-center gap-2 text-[14px] font-bold border-2 transition-colors ${
      ativo ? 'text-white border-transparent' : 'text-ui-text border-ui-border bg-surface-700'}`

  return (
    <Modal isOpen onClose={onClose} title={`OS #${os.numero}`} size="md">
      <div className="space-y-4">
        {/* Carro */}
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-extrabold text-ui-text leading-tight truncate">
              {nomeCarro(veiculo)}
            </p>
            <p className="text-[13px] text-gray-500 truncate">
              {[veiculo?.cor, cliente?.nome].filter(Boolean).join(' · ')}
            </p>
          </div>
          <Placa placa={veiculo?.placa ?? ''} />
        </div>

        {/* Serviço */}
        <div className="rounded-[12px] p-3.5 bg-surface-700 border border-ui-border space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-500">Serviço</p>
          {os.servicos.length > 0
            ? os.servicos.map((s, i) => <p key={i} className="text-[15px] font-bold text-ui-text">{s.nome}</p>)
            : <p className="text-[14px] text-gray-500">Ainda sem serviço definido</p>}
          {pode('valores') && os.valorTotal > 0 && (
            <p className="text-[14px] font-bold" style={{ color: 'var(--wrap-ok)' }}>{reais(os.valorTotal)}</p>
          )}
          {prazo && (
            <p className="flex items-center gap-1.5 text-[13px] pt-1" style={{ color: atrasada ? 'var(--wrap-danger)' : 'var(--wrap-muted)' }}>
              <CalendarClock size={14} /> {atrasada ? 'Atrasado · era pra ' : 'Entrega '}{prazo}
            </p>
          )}
        </div>

        {os.observacoes?.trim() && (
          <div className="flex items-start gap-2 text-[13.5px] text-ui-text">
            <StickyNote size={15} className="mt-0.5 shrink-0 text-gray-500" />
            <p className="whitespace-pre-line">{os.observacoes}</p>
          </div>
        )}

        <LinhaChecklist os={os} className="border-y border-ui-border" />

        {/* Etapa */}
        {!concluida && (
          <div>
            <p className="text-[12px] font-semibold text-gray-500 mb-1.5">Etapa</p>
            <div className="flex gap-2">
              <button
                onClick={() => { if (emExecucao) mudarStatusOS(os.id, 'aguardando_material') }}
                className={etapaBtn(!emExecucao)}
                style={!emExecucao ? { background: 'var(--wrap-ambar, #d97706)' } : undefined}
              >
                <Hand size={17} /> Aguardando
              </button>
              <button
                onClick={() => { if (!emExecucao) mudarStatusOS(os.id, 'em_andamento') }}
                className={etapaBtn(emExecucao)}
                style={emExecucao ? { background: 'var(--wrap-accent-fundo)' } : undefined}
              >
                <Play size={17} /> Em execução
              </button>
            </div>
            {onConcluir ? (
              <Button className="w-full mt-2.5" size="lg" variant="secondary" onClick={() => { onClose(); onConcluir(os.id) }}>
                Concluir e receber
              </Button>
            ) : (
              <p className="text-[12px] text-gray-500 mt-2">Terminou? Avisa o balcão: quem recebe o pagamento conclui e entrega o carro.</p>
            )}
          </div>
        )}

        {/* Material */}
        <div>
          <p className="text-[12px] font-semibold text-gray-500 mb-1.5 flex items-center gap-1.5"><Package size={13} /> Material usado</p>
          <MaterialSelector materiais={materiais} onChange={setMateriais} produtos={produtos} semCompra />
          {mudouMaterial && (
            <Button className="w-full mt-2.5" size="lg" onClick={salvarMaterial} disabled={salvando}>
              {salvando && <Loader2 size={15} className="animate-spin" />} Salvar material
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
