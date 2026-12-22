import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { isoLocal } from '../lib/dateUtils'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  X, Printer, Save, Trash2, RotateCcw, CheckCircle2, ChevronDown, MessageCircle, MoreHorizontal, Play, Plus, Hand, Ban, Truck, Wallet,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { useAbrirEntrada } from '../context/JanelaEntrada'
import { MaterialSelector } from './MaterialSelector'
import { VeiculoMarcaModeloSelect } from './VeiculoMarcaModeloSelect'
import { SeletorCorVeiculo } from './SeletorCorVeiculo'
import { DateField } from './DateField'
import { Badge } from './Badge'
import { Placa } from './Placa'
import { ServicoValor } from './ServicoValor'
import { EntregarModal } from './EntregarModal'
import { HistoricoOS } from './HistoricoOS'
import { fmt, fmtDate, FORMAS_PAGAMENTO, statusConfig } from '../hooks/useOrdemServico'
import { lerValor } from '../lib/dinheiro'
import { useRecebimento } from '../hooks/useRecebimento'
import { useFinalizarOS } from '../hooks/useFinalizarOS'
import { useHoje } from '../hooks/useHoje'
import { CampoRecebimento } from './CampoRecebimento'
import { useIsMobile } from '../hooks/useBreakpoint'
import { isOSAtrasada, STATUS_OS_LABEL } from '../lib/osStatus'
import { modeloDoCarro, nomeCarro, nomeCompletoCarro } from '../lib/carro'
import { limparPlaca } from '../lib/busca'
import { textoPrazo } from '../lib/proximoPasso'
import { diasDeCostume, precosSugeridos, servicosPorUso } from '../lib/sugestoes'
import { linkConversa, msgCarroPronto } from '../lib/whatsapp'
import type { OrdemServico, Cliente, Veiculo, Instalador, MaterialUsado, ItemOS, Servico, StatusOS } from '../types'

interface OSModalProps {
  os: OrdemServico | null
  cliente: Cliente | null
  veiculo: Veiculo | null
  instaladores: Instalador[]
  onClose: () => void
  onConfirmarConcluir: (osId: string) => void
  onExcluir?: (osId: string) => void
}

interface FormState {
  instaladorId:   string
  formaPagamento: string
  observacoes:    string
  comissao:       number
}

/** Serviço na tela: o valor é o texto digitado. */
interface ItemForm { servicoId: string; nome: string; valor: string }

interface CadastroForm { telefone: string; marca: string; modelo: string; ano: string; placa: string; cor: string }

const paraForm  = (l: ItemOS[]): ItemForm[] => l.map(s => ({ servicoId: s.servicoId, nome: s.nome, valor: s.preco ? String(s.preco).replace('.', ',') : '' }))
const paraItens = (l: ItemForm[]): ItemOS[] => l.map(s => ({ servicoId: s.servicoId, nome: s.nome, preco: lerValor(s.valor) ?? 0 }))

const inputCls =
  'w-full px-3 min-h-[44px] md:min-h-0 py-2 rounded-[10px] text-[14px] outline-none transition-colors bg-surface-700 border border-ui-border text-ui-text placeholder-gray-600 focus:border-accent/60'
const labelCls = 'block text-[12px] font-semibold mb-1 text-gray-500'

/** Parte da OS que fica fechada até alguém precisar, com o resumo do que tem dentro. */
function Secao({ titulo, resumo, alerta, aberta, onAlternar, children }: {
  titulo: string; resumo: string; alerta?: boolean; aberta: boolean; onAlternar: () => void; children: ReactNode
}) {
  return (
    <section className="border-t border-ui-border">
      <button type="button" onClick={onAlternar} aria-expanded={aberta} className="w-full min-h-[56px] py-2 flex items-center gap-3 text-left">
        <span className="flex-1 min-w-0">
          <span className="block text-[14px] font-bold text-ui-text">{titulo}</span>
          {!aberta && <span className={`block text-[13px] truncate ${alerta ? 'text-amber-400 font-semibold' : 'text-gray-500'}`}>{resumo}</span>}
        </span>
        <ChevronDown size={18} className={`text-gray-500 shrink-0 transition-transform ${aberta ? 'rotate-180' : ''}`} />
      </button>
      {aberta && <div className="pb-5">{children}</div>}
    </section>
  )
}

/**
 * A OS aberta. Em cima, o que se usa toda hora (serviço, valor, entrega); o
 * resto fica fechado com um resumo. Embaixo, um botão com o próximo passo; o
 * que quase nunca se usa (imprimir, cancelar, excluir) mora no "⋯".
 */
export function OSModal({ os, cliente, veiculo, instaladores, onClose, onConfirmarConcluir, onExcluir }: OSModalProps) {
  const {
    servicos, produtos, ordens, configuracoes, editarOS, salvarMateriaisOS, lancamentos, deletarLancamento,
    cancelarOS, registrarPagamentoOS, mudarStatusOS, editarCliente, editarVeiculo,
  } = useApp()
  const { pode } = usePerfil()
  const { entregar } = useFinalizarOS()
  const abrirEntrada = useAbrirEntrada()
  const hoje = useHoje()

  const isMobile = useIsMobile()
  const [form, setForm]           = useState<FormState>({ instaladorId: '', formaPagamento: '', observacoes: '', comissao: 0 })
  const [materiais, setMateriais] = useState<MaterialUsado[]>([])
  const [itens, setItens]         = useState<ItemForm[]>([])
  const [somando, setSomando]     = useState(false)
  const [cadastro, setCadastro]   = useState<CadastroForm>({ telefone: '', marca: '', modelo: '', ano: '', placa: '', cor: '' })
  const [dataSaidaPrevista, setDataSaidaPrevista] = useState('')
  const [abertas, setAbertas]     = useState<Record<string, boolean>>({})
  const [menu, setMenu]           = useState(false)
  const menuRef                   = useRef<HTMLDivElement>(null)

  const [voltarConfirm, setVoltarConfirm]     = useState(false)
  const [excluirConfirm, setExcluirConfirm]   = useState(false)
  const [cancelarConfirm, setCancelarConfirm] = useState(false)
  const [closeConfirm, setCloseConfirm]       = useState(false)
  const [pagamentoConfirm, setPagamentoConfirm] = useState(false)
  const [entregando, setEntregando] = useState<OrdemServico | null>(null)
  // Forma recebida + taxa da maquininha (se a loja configurou)
  const rec = useRecebimento(os?.valorTotal ?? 0)

  useEffect(() => {
    if (!os) return
    setForm({
      instaladorId:   os.instaladorId,
      formaPagamento: os.formaPagamento,
      observacoes:    os.observacoes,
      comissao:       os.comissao,
    })
    setMateriais(os.materiaisUsados ?? [])
    setItens(paraForm(os.servicos))
    setSomando(false)
    setVoltarConfirm(false)
    setExcluirConfirm(false)
    setCancelarConfirm(false)
    setCloseConfirm(false)
    setPagamentoConfirm(false)
    setMenu(false)
    rec.iniciar(os.formaPagamento)
    setCadastro({
      telefone: cliente?.telefone ?? '',
      marca:    veiculo?.marca    ?? '',
      modelo:   veiculo?.modelo   ?? '',
      ano:      veiculo?.ano ? String(veiculo.ano) : '',
      placa:    veiculo?.placa    ?? '',
      cor:      veiculo?.cor      ?? '',
    })
    setDataSaidaPrevista(os.dataSaidaPrevista ?? '')
    // Material já lançado aparece aberto; o resto abre quando precisar
    setAbertas({ material: (os.materiaisUsados ?? []).length > 0 })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os?.id])

  useEffect(() => {
    if (!menu) return
    const fora = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [menu])

  const servicosForm = useMemo(() => paraItens(itens), [itens])
  const valorTotal = useMemo(() => servicosForm.reduce((sum, s) => sum + (s.preco || 0), 0), [servicosForm])

  // Serviço que saiu do catálogo continua aparecendo na OS antiga
  const catalogo = useMemo((): Servico[] => {
    const fora = itens.filter(i => !servicos.some(s => s.id === i.servicoId)).map(i => ({ id: i.servicoId, nome: i.nome }))
    return [...servicosPorUso(ordens, servicos), ...fora]
  }, [itens, servicos, ordens])

  const custoMateriais = useMemo(() => materiais.reduce((sum, m) => {
    if (m.origem === 'estoque') {
      const p = produtos.find(x => x.id === m.produtoId)
      return sum + (p ? p.valorUnitario * m.quantidade : 0)
    }
    return sum + (m.custo ?? 0)
  }, 0), [materiais, produtos])

  // Nome/custo por linha de material, resolvido pra exibição no documento impresso.
  const materiaisImpressao = useMemo(() => materiais.map(m => {
    if (m.origem === 'estoque') {
      const p = produtos.find(x => x.id === m.produtoId)
      return { nome: p?.nome ?? '—', quantidade: m.quantidade, unidade: p?.unidade ?? '' }
    }
    return { nome: m.nome ?? '—', quantidade: m.quantidade, unidade: '' }
  }), [materiais, produtos])

  // Compara sempre contra os dados atuais da própria OS (nunca contra um snapshot separado
  // que precisaria ser mantido em sincronia manualmente e poderia ficar desatualizado).
  const mudouMaterial = !!os && JSON.stringify(materiais) !== JSON.stringify(os.materiaisUsados ?? [])
  const isDirty = !!os && (
    form.instaladorId !== os.instaladorId ||
    form.formaPagamento !== os.formaPagamento ||
    form.observacoes !== os.observacoes ||
    form.comissao !== os.comissao ||
    dataSaidaPrevista !== (os.dataSaidaPrevista ?? '') ||
    mudouMaterial ||
    JSON.stringify(servicosForm) !== JSON.stringify(os.servicos.map(s => ({ servicoId: s.servicoId, nome: s.nome, preco: s.preco || 0 })))
  )

  // ── Serviços ────────────────────────────────────────────────────
  const tocarServico = (s: Servico) => {
    const marcado = itens.some(i => i.servicoId === s.id)
    const sugerido = precosSugeridos(ordens.filter(o => o.id !== os?.id), s, os?.veiculoId)[0]
    const valor = sugerido && sugerido.origem !== 'costume' ? String(sugerido.valor).replace('.', ',') : ''
    setItens(marcado
      ? itens.filter(i => i.servicoId !== s.id)
      : [...(somando ? itens : []), { servicoId: s.id, nome: s.nome, valor }])
    setSomando(false)
    // Sem data ainda: já deixa a de costume desse serviço (dá pra trocar logo embaixo)
    if (!marcado && !dataSaidaPrevista) {
      const d = new Date(hoje + 'T12:00:00')
      d.setDate(d.getDate() + diasDeCostume(ordens, s))
      setDataSaidaPrevista(isoLocal(d))
    }
  }

  // ── Ações ─────────────────────────────────────────────────────
  const persist = () => {
    if (!os || !isDirty) return
    editarOS(os.id, {
      instaladorId:      form.instaladorId,
      formaPagamento:    form.formaPagamento,
      observacoes:       form.observacoes,
      comissao:          form.comissao,
      servicos:          servicosForm,
      valorTotal,
      dataSaidaPrevista: dataSaidaPrevista || undefined,
    })
    if (mudouMaterial) salvarMateriaisOS(os.id, materiais)
  }

  // ── Cadastro do carro e do cliente: grava ao sair de cada campo ──
  const gravarCliente = () => {
    if (cliente && cadastro.telefone !== cliente.telefone) editarCliente(cliente.id, { telefone: cadastro.telefone })
  }
  const gravarVeiculo = (patch: Partial<CadastroForm>) => {
    if (!veiculo) return
    const novo = { ...cadastro, ...patch }
    setCadastro(novo)
    const mudou: Partial<Omit<Veiculo, 'id'>> = {}
    if (novo.marca !== veiculo.marca) mudou.marca = novo.marca
    if (novo.modelo !== veiculo.modelo) mudou.modelo = novo.modelo
    if (novo.cor !== veiculo.cor) mudou.cor = novo.cor
    if (novo.placa !== veiculo.placa) mudou.placa = limparPlaca(novo.placa) || ''
    if ((Number(novo.ano) || 0) !== veiculo.ano) mudou.ano = Number(novo.ano) || 0
    if (Object.keys(mudou).length > 0) editarVeiculo(veiculo.id, mudou)
  }

  const mudarEtapa = (status: StatusOS) => {
    if (!os) return
    persist()
    mudarStatusOS(os.id, status)
    toast.success(status === 'em_andamento' ? `${modeloDoCarro(veiculo)} em execução` : `${modeloDoCarro(veiculo)} aguardando`, { duration: 2500 })
    onClose()
  }

  const handleSalvar = () => {
    persist()
    toast.success('OS salva', { duration: 2000 })
  }

  /**
   * Reabrir desfaz o que a conclusão lançou (receita, taxa da maquininha e
   * material) e o total gasto do cliente: ao concluir de novo, tudo é lançado
   * outra vez. Antes só a receita saía, e taxa e total ficavam em dobro.
   */
  const handleVoltar = () => {
    if (!os) return
    lancamentos.filter(l => l.osId === os.id).forEach(l => deletarLancamento(l.id))
    if (cliente && os.valorTotal > 0) editarCliente(cliente.id, { totalGasto: Math.max(0, cliente.totalGasto - os.valorTotal) })
    editarOS(os.id, { status: 'em_andamento' })
    setVoltarConfirm(false)
    onClose()
  }

  const handleExcluir = () => {
    if (!os || !onExcluir) return
    if (os.status === 'concluido') {
      toast.error('OS concluída não pode ser excluída: o Financeiro depende dela.')
      setExcluirConfirm(false)
      return
    }
    onExcluir(os.id)
    setExcluirConfirm(false)
    onClose()
  }

  const handleCancelar = () => {
    if (!os) return
    cancelarOS(os.id)
    setCancelarConfirm(false)
  }

  const handleRegistrarPagamento = () => {
    if (!os || !rec.forma) return
    registrarPagamentoOS(os.id, rec.forma, rec.recebimento)
    toast.success('Pagamento registrado', { duration: 2500 })
    setPagamentoConfirm(false)
  }

  const attemptClose = () => {
    if (isDirty) setCloseConfirm(true)
    else onClose()
  }

  const handleConcluir = () => {
    if (!os) return
    // Garante que materiais/serviços editados aqui (ainda não salvos via "Salvar")
    // não se percam antes do ConcluirOSModal abrir com os dados da OS.
    persist()
    onClose()
    onConfirmarConcluir(os.id)
  }

  const handleEntregar = () => {
    if (!os) return
    persist()
    if (os.statusPagamento === 'a_receber') setEntregando(os)
    else entregar(os)
    onClose()
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && os) attemptClose() }
    if (os) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os, isDirty])

  const atrasada     = os ? isOSAtrasada(os) : false
  const fechada      = !!os && (os.status === 'concluido' || os.status === 'cancelado')
  const podeCancelar = !!os && !fechada
  const emExecucao   = os?.status === 'em_andamento'
  const aReceber     = os?.status === 'concluido' && os.statusPagamento === 'a_receber'
  const naLoja       = os?.status === 'concluido' && os.entregue === false
  const semServico   = itens.length === 0

  const amanha = (() => { const d = new Date(hoje + 'T12:00:00'); d.setDate(d.getDate() + 1); return isoLocal(d) })()
  const ehHoje = dataSaidaPrevista === hoje, ehAmanha = dataSaidaPrevista === amanha
  const chipCls = (ativo: boolean) =>
    `h-11 md:h-10 px-3.5 rounded-[11px] border-2 text-[14px] font-bold transition-colors ${ativo ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text'}`

  const faltaCadastro = [
    !veiculo?.placa ? 'placa' : '', !cliente?.telefone ? 'telefone' : '', !veiculo?.cor ? 'cor' : '',
  ].filter(Boolean)
  const resumoCadastro = faltaCadastro.length > 0
    ? `Falta ${faltaCadastro.join(', ')}`
    : [cliente?.telefone, veiculo?.cor, veiculo?.ano || ''].filter(Boolean).join(' · ')
  const responsavel = instaladores.find(i => i.id === form.instaladorId)
  const resumoDetalhes = [
    responsavel ? responsavel.nome.split(' ')[0] : 'Sem responsável',
    form.formaPagamento && form.formaPagamento !== 'A definir' ? form.formaPagamento : '',
    form.comissao > 0 ? `comissão ${fmt(form.comissao)}` : '',
  ].filter(Boolean).join(' · ')
  const resumoMaterial = materiais.length === 0 ? 'Nenhum' : `${materiais.length} ${materiais.length === 1 ? 'item' : 'itens'}${custoMateriais > 0 ? ` · custo ${fmt(custoMateriais)}` : ''}`

  const alternar = (k: string) => setAbertas(a => ({ ...a, [k]: !a[k] }))
  const recibo = os ? lancamentos.find(l => l.osId === os.id && l.tipo === 'entrada') : undefined
  const conversa = linkConversa(cliente?.telefone, naLoja && cliente ? msgCarroPronto(cliente.nome, modeloDoCarro(veiculo), configuracoes.nomeLoja) : undefined)

  const STATUS_PAGAMENTO_LABEL: Record<string, string> = { pago: 'Pago', a_receber: 'A receber' }

  const itemMenu = 'w-full min-h-[48px] px-4 flex items-center gap-3 text-left text-[15px] font-semibold active:bg-surface-600 md:hover:bg-surface-600'

  return (
    <>
    <AnimatePresence>
      {os && (
        <>
          {/* ── Documento de impressão (fora do container com scroll/altura fixa) ── */}
          <style>{`
            .os-print-only { display: none; }
            @media print {
              body * { visibility: hidden !important; }
              .os-print-only, .os-print-only * { visibility: visible !important; }
              .os-print-only {
                display: block !important;
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                padding: 32px;
                color: #000;
                background: #fff;
                font-family: Arial, Helvetica, sans-serif;
              }
              .os-print-only .cabecalho { display: flex; align-items: center; gap: 16px; padding-bottom: 10px; margin-bottom: 12px; border-bottom: 1px solid #000; }
              .os-print-only .logo { max-height: 64px; max-width: 160px; object-fit: contain; }
              .os-print-only .os-titulo { font-size: 14px; font-weight: bold; margin: 0 0 4px; }
              .os-print-only h1 { font-size: 18px; margin: 0 0 2px; }
              .os-print-only h2 { font-size: 13px; margin: 20px 0 6px; text-transform: uppercase; letter-spacing: 0.05em; }
              .os-print-only p { margin: 2px 0; font-size: 12px; }
              .os-print-only table { width: 100%; border-collapse: collapse; margin-top: 4px; }
              .os-print-only th, .os-print-only td { border: 1px solid #000; padding: 6px 10px; font-size: 12px; text-align: left; }
              .os-print-only th:last-child, .os-print-only td:last-child { text-align: right; }
              .os-print-only .total { text-align: right; font-size: 14px; font-weight: bold; margin-top: 10px; }
              .os-print-only .assinatura { margin-top: 56px; width: 300px; border-top: 1px solid #000; padding-top: 4px; font-size: 11px; }
            }
          `}</style>
          <div className="os-print-only">
            <div className="cabecalho">
              {configuracoes.logo && <img src={configuracoes.logo} alt="" className="logo" />}
              <div>
                <h1>{configuracoes.nomeLoja}</h1>
                {configuracoes.cnpj && <p>CNPJ: {configuracoes.cnpj}</p>}
                {(configuracoes.endereco || configuracoes.cidade) && (
                  <p>{[configuracoes.endereco, configuracoes.cidade].filter(Boolean).join(' · ')}</p>
                )}
                {(configuracoes.telefone || configuracoes.email) && (
                  <p>{[configuracoes.telefone, configuracoes.email].filter(Boolean).join(' · ')}</p>
                )}
              </div>
            </div>
            <p className="os-titulo">Ordem de Serviço #{os.numero} — {fmtDate(os.dataCriacao)}</p>

            <h2>Cliente e veículo</h2>
            <p>Cliente: {cliente?.nome ?? '—'}{cliente?.telefone && ` — ${cliente.telefone}`}</p>
            <p>
              Veículo: {veiculo ? [nomeCompletoCarro(veiculo), veiculo.cor].filter(Boolean).join(' — ') : '—'}
              {veiculo?.placa && ` — Placa: ${veiculo.placa}`}
            </p>

            <h2>Serviços</h2>
            <table>
              <thead>
                <tr><th>Serviço</th><th>Valor</th></tr>
              </thead>
              <tbody>
                {servicosForm.map((s, i) => (
                  <tr key={i}><td>{s.nome}</td><td>{fmt(s.preco)}</td></tr>
                ))}
              </tbody>
            </table>

            {materiaisImpressao.length > 0 && (
              <>
                <h2>Materiais utilizados</h2>
                <table>
                  <thead>
                    <tr><th>Material</th><th>Quantidade</th></tr>
                  </thead>
                  <tbody>
                    {materiaisImpressao.map((m, i) => (
                      <tr key={i}><td>{m.nome}</td><td>{m.quantidade}{m.unidade && ` ${m.unidade}`}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            <p className="total">Total: {fmt(valorTotal)}</p>
            <p>{os.statusPagamento ? `Pagamento: ${STATUS_PAGAMENTO_LABEL[os.statusPagamento]}` : `Situação: ${STATUS_OS_LABEL[os.status]}`}</p>

            <div className="assinatura">Assinatura do cliente</div>
          </div>

          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 backdrop-blur-[2px]"
            style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}
          />

          <div className="fixed inset-0 tela-cheia-mobile z-50 flex items-center justify-center md:p-4">
            <motion.div
              key="os-modal"
              role="dialog"
              aria-modal="true"
              aria-label={`OS ${os.numero}`}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 14 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="relative flex flex-col overflow-hidden os-modal-size bg-surface-800 md:rounded-2xl md:border md:border-ui-border md:shadow-2xl"
            >
              {/* ── Confirm overlays ── */}
              {(voltarConfirm || excluirConfirm || cancelarConfirm || pagamentoConfirm || closeConfirm) && (
                <div className="absolute inset-0 z-20 bg-black/70 flex items-center justify-center p-5">
                  <div className="rounded-2xl p-5 space-y-4 w-full max-w-sm bg-surface-800 border border-ui-border max-h-full overflow-y-auto">
                    {voltarConfirm && (
                      <Pergunta
                        titulo="Reabrir esta OS?"
                        texto="Ela volta pra Em execução e o que foi lançado no Financeiro por ela sai. Ao concluir de novo, tudo é lançado outra vez."
                        nao="Voltar" sim="Reabrir" onNao={() => setVoltarConfirm(false)} onSim={handleVoltar}
                      />
                    )}
                    {excluirConfirm && (
                      <Pergunta
                        titulo="Excluir esta OS?"
                        texto="Ela some de vez, sem como recuperar. Se o cliente desistiu, dá pra só cancelar."
                        nao="Voltar" sim="Excluir" perigo onNao={() => setExcluirConfirm(false)} onSim={handleExcluir}
                      />
                    )}
                    {cancelarConfirm && (
                      <Pergunta
                        titulo="Cancelar esta OS?"
                        texto="Ela sai do pátio e fica guardada como cancelada."
                        nao="Voltar" sim="Cancelar OS" perigo onNao={() => setCancelarConfirm(false)} onSim={handleCancelar}
                      />
                    )}
                    {pagamentoConfirm && (
                      <>
                        <p className="text-[17px] font-extrabold text-ui-text">Como o cliente pagou?</p>
                        <CampoRecebimento rec={rec} />
                        <div className="flex gap-2">
                          <button onClick={() => setPagamentoConfirm(false)} className="flex-1 h-12 rounded-[12px] text-[14px] font-bold bg-surface-600 text-ui-text">Voltar</button>
                          <button onClick={handleRegistrarPagamento} disabled={!rec.forma} className="flex-1 h-12 rounded-[12px] text-[14px] font-extrabold disabled:opacity-40" style={{ background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}>Registrar</button>
                        </div>
                      </>
                    )}
                    {closeConfirm && (
                      <>
                        <p className="text-[17px] font-extrabold text-ui-text">Salvar o que você mudou?</p>
                        <div className="flex gap-2">
                          <button onClick={() => { setCloseConfirm(false); onClose() }} className="flex-1 h-12 rounded-[12px] text-[14px] font-bold bg-surface-600 text-ui-text">Descartar</button>
                          <button onClick={() => { persist(); setCloseConfirm(false); onClose() }} className="flex-1 h-12 rounded-[12px] text-[14px] font-extrabold bg-accent text-white">Salvar</button>
                        </div>
                        <button onClick={() => setCloseConfirm(false)} className="w-full min-h-[40px] text-[13px] font-semibold text-gray-500">Continuar editando</button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* ── Topo: que carro é, de quem, e falar com o cliente ── */}
              <div
                className="bg-surface-statusbar shrink-0 border-b border-ui-border max-md:pt-[var(--safe-top)]"
              >
                <div className="flex items-center gap-3 pl-4 md:pl-5 pr-1.5 md:pr-3 h-[64px]">
                  {veiculo && <Placa placa={veiculo.placa} />}
                  <div className="min-w-0 flex-1">
                    <p className="text-[17px] font-extrabold text-ui-text truncate leading-tight">{nomeCarro(veiculo)}</p>
                    <p className="text-[13px] text-gray-500 truncate">{cliente?.nome ?? '—'}</p>
                  </div>
                  {conversa && (
                    <a
                      href={conversa} target="_blank" rel="noopener noreferrer"
                      aria-label={`WhatsApp de ${cliente?.nome ?? 'cliente'}`} title="Conversar no WhatsApp"
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 active:bg-surface-600 md:hover:bg-surface-600"
                      style={{ color: 'var(--wrap-ok)' }}
                    >
                      <MessageCircle size={21} />
                    </a>
                  )}
                  <button onClick={attemptClose} title="Fechar (só fecha com X)" aria-label="Fechar" className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-gray-500 active:bg-surface-600 md:hover:bg-surface-600">
                    <X size={21} />
                  </button>
                </div>
              </div>

              {/* ── Corpo ── */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 md:px-5">
                <div className="flex items-center gap-2 flex-wrap py-3.5 text-[13px] text-gray-500">
                  <span className="text-[15px] font-extrabold text-ui-text">OS #{os.numero}</span>
                  <Badge label={STATUS_OS_LABEL[os.status]} variant={statusConfig[os.status].variant} />
                  {atrasada && <span className="font-bold text-red-400">{textoPrazo(os, hoje).texto || 'atrasada'}</span>}
                  {aReceber && (
                    <span className="px-2 py-0.5 rounded-md text-[12px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">A RECEBER</span>
                  )}
                  <span className="ml-auto">{os.dataCriacao === hoje ? 'aberta hoje' : `aberta em ${fmtDate(os.dataCriacao)}`}</span>
                </div>

                {/* 1) Serviço e valor */}
                <section className="pb-5">
                  {fechada ? (
                    <div className="space-y-1.5">
                      {os.servicos.map((s, i) => (
                        <div key={i} className="flex items-baseline justify-between gap-3">
                          <span className="text-[16px] font-bold text-ui-text">{s.nome}</span>
                          <span className="text-[16px] font-extrabold text-ui-text whitespace-nowrap">{fmt(s.preco)}</span>
                        </div>
                      ))}
                      {os.servicos.length === 0 && <p className="text-[14px] text-gray-500">Sem serviço.</p>}
                      {os.servicos.length > 1 && (
                        <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-ui-border">
                          <span className="text-[14px] text-gray-500">Total</span>
                          <span className="text-[17px] font-extrabold text-ui-text">{fmt(os.valorTotal)}</span>
                        </div>
                      )}
                      {os.status === 'concluido' && (
                        <p className="text-[13px] text-gray-500 pt-1">
                          {[
                            os.dataFinalizacao ? `Concluída em ${fmtDate(os.dataFinalizacao)}` : '',
                            os.statusPagamento === 'pago' ? `pago${recibo?.formaPagamento && recibo.formaPagamento !== 'A definir' ? ` · ${recibo.formaPagamento}` : ''}` : '',
                            naLoja ? 'esperando retirada' : 'entregue',
                          ].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  ) : (
                    <>
                      <p className="text-[14px] font-bold text-ui-text mb-2">{semServico ? 'O que vai fazer?' : 'Serviço e valor'}</p>
                      <ServicoValor
                        servicos={catalogo}
                        itens={itens}
                        onTocar={tocarServico}
                        onValor={(id, valor) => setItens(l => l.map(i => (i.servicoId === id ? { ...i, valor } : i)))}
                        precosDe={s => precosSugeridos(ordens.filter(o => o.id !== os.id), s, os.veiculoId)}
                        somando={somando}
                        onSomar={() => setSomando(true)}
                      />
                      {itens.length > 1 && (
                        <div className="flex items-baseline justify-between gap-3 mt-3 pt-3 border-t border-ui-border">
                          <span className="text-[14px] text-gray-500">Total</span>
                          <span className="text-[18px] font-extrabold text-ui-text">{fmt(valorTotal)}</span>
                        </div>
                      )}
                    </>
                  )}
                </section>

                {/* 2) Entrega */}
                {podeCancelar && (
                  <section className="pb-5">
                    <p className="text-[14px] font-bold text-ui-text mb-2">Entrega</p>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setDataSaidaPrevista(hoje)} aria-pressed={ehHoje} className={chipCls(ehHoje)}>Hoje</button>
                      <button type="button" onClick={() => setDataSaidaPrevista(amanha)} aria-pressed={ehAmanha} className={chipCls(ehAmanha)}>Amanhã</button>
                      <DateField
                        value={dataSaidaPrevista} onChange={setDataSaidaPrevista}
                        rotulo={!dataSaidaPrevista || ehHoje || ehAmanha ? 'Outro dia' : fmtDate(dataSaidaPrevista).slice(0, 5)}
                        className={chipCls(!!dataSaidaPrevista && !ehHoje && !ehAmanha)}
                      />
                    </div>
                  </section>
                )}

                {/* 3) O resto, fechado com resumo */}
                <Secao titulo="Observação" resumo={form.observacoes.trim() || 'Nenhuma'} aberta={!!abertas.obs} onAlternar={() => alternar('obs')}>
                  <textarea
                    value={form.observacoes}
                    onChange={e => setForm(p => ({ ...p, observacoes: e.target.value }))}
                    rows={3}
                    aria-label="Observação"
                    placeholder="Ex.: riscos na porta, chave com o porteiro"
                    className={`${inputCls} resize-none`}
                  />
                </Secao>

                <Secao titulo="Carro e cliente" resumo={resumoCadastro} alerta={faltaCadastro.length > 0 && !fechada} aberta={!!abertas.cadastro} onAlternar={() => alternar('cadastro')}>
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>Placa</label>
                        <input
                          type="text" placeholder="ABC1D23" aria-label="Placa" autoComplete="off" autoCapitalize="characters" maxLength={8}
                          value={cadastro.placa}
                          onChange={e => setCadastro(p => ({ ...p, placa: e.target.value.toUpperCase() }))}
                          onBlur={() => gravarVeiculo({})}
                          className={`${inputCls} tracking-[0.06em]`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>WhatsApp do cliente</label>
                        <input
                          type="tel" inputMode="tel" placeholder="(11) 99999-0000" aria-label="WhatsApp do cliente" autoComplete="off"
                          value={cadastro.telefone}
                          onChange={e => setCadastro(p => ({ ...p, telefone: e.target.value }))}
                          onBlur={gravarCliente}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Cor</label>
                        <SeletorCorVeiculo valor={cadastro.cor} onChange={cor => gravarVeiculo({ cor })} inputCls={inputCls} />
                      </div>
                      <div>
                        <label className={labelCls}>Ano</label>
                        <input
                          type="text" inputMode="numeric" placeholder="Ex.: 2021" aria-label="Ano do carro" maxLength={4}
                          value={cadastro.ano}
                          onChange={e => setCadastro(p => ({ ...p, ano: e.target.value.replace(/\D/g, '') }))}
                          onBlur={() => gravarVeiculo({})}
                          className={inputCls}
                        />
                      </div>
                    </div>
                    <VeiculoMarcaModeloSelect
                      marca={cadastro.marca}
                      modelo={cadastro.modelo}
                      onChangeMarca={marca => gravarVeiculo({ marca })}
                      onChangeModelo={modelo => gravarVeiculo({ modelo })}
                    />
                  </div>
                </Secao>

                <Secao titulo="Responsável e pagamento" resumo={resumoDetalhes} aberta={!!abertas.detalhes} onAlternar={() => alternar('detalhes')}>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelCls}>Responsável</label>
                      <select value={form.instaladorId} onChange={e => setForm(p => ({ ...p, instaladorId: e.target.value }))} aria-label="Responsável" className={inputCls}>
                        <option className="bg-surface-700 text-ui-text" value="">Não definido</option>
                        {instaladores.filter(i => i.ativo || i.id === form.instaladorId).map(i => (
                          <option className="bg-surface-700 text-ui-text" key={i.id} value={i.id}>{i.nome}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Pagamento combinado</label>
                      <select value={FORMAS_PAGAMENTO.includes(form.formaPagamento) ? form.formaPagamento : ''} onChange={e => setForm(p => ({ ...p, formaPagamento: e.target.value }))} aria-label="Pagamento combinado" className={inputCls}>
                        <option className="bg-surface-700 text-ui-text" value="">Na hora de receber</option>
                        {FORMAS_PAGAMENTO.map(f => <option className="bg-surface-700 text-ui-text" key={f}>{f}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Comissão (R$)</label>
                      <input
                        type="number" min={0} step={10} inputMode="decimal" aria-label="Comissão"
                        value={form.comissao || ''}
                        onChange={e => setForm(p => ({ ...p, comissao: parseFloat(e.target.value) || 0 }))}
                        className={inputCls}
                      />
                    </div>
                  </div>
                </Secao>

                <Secao titulo="Material usado" resumo={resumoMaterial} aberta={!!abertas.material} onAlternar={() => alternar('material')}>
                  <MaterialSelector materiais={materiais} onChange={setMateriais} produtos={produtos} />
                </Secao>

                {/* Histórico (só no computador) */}
                {!isMobile && <div className="border-t border-ui-border py-5"><HistoricoOS os={os} /></div>}
              </div>

              {/* ── Rodapé: o próximo passo ── */}
              <div className="shrink-0 border-t border-ui-border p-3 md:px-5 flex items-center gap-2" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>
                <div className="relative" ref={menuRef}>
                  <button onClick={() => setMenu(m => !m)} aria-label="Mais opções" aria-expanded={menu} className="w-[52px] h-[52px] rounded-[14px] bg-surface-600 text-ui-text flex items-center justify-center shrink-0">
                    <MoreHorizontal size={22} />
                  </button>
                  {menu && (
                    <div className="absolute left-0 bottom-[60px] z-10 w-[250px] rounded-[14px] border border-ui-border bg-surface-800 shadow-2xl overflow-hidden py-1">
                      <button className={`${itemMenu} text-ui-text`} onClick={() => { setMenu(false); window.print() }}><Printer size={18} className="text-gray-500" /> Imprimir</button>
                      {emExecucao && (
                        <button className={`${itemMenu} text-ui-text`} onClick={() => mudarEtapa('aguardando_material')}><Hand size={18} className="text-gray-500" /> Deixar aguardando</button>
                      )}
                      {os.status === 'concluido' && (
                        <button className={`${itemMenu} text-ui-text`} onClick={() => { setMenu(false); setVoltarConfirm(true) }}><RotateCcw size={18} className="text-gray-500" /> Reabrir OS</button>
                      )}
                      {podeCancelar && (
                        <button className={`${itemMenu} text-red-400`} onClick={() => { setMenu(false); setCancelarConfirm(true) }}><Ban size={18} /> Cancelar OS</button>
                      )}
                      {onExcluir && os.status !== 'concluido' && (
                        <button className={`${itemMenu} text-red-400`} onClick={() => { setMenu(false); setExcluirConfirm(true) }}><Trash2 size={18} /> Excluir OS</button>
                      )}
                    </div>
                  )}
                </div>

                {/* Começar e Concluir já salvam. No celular o "Salvar" só aparece quando é a única saída. */}
                {isDirty && (!isMobile || emExecucao || fechada || semServico) && (
                  <button onClick={handleSalvar} className="h-[52px] px-4 rounded-[14px] bg-surface-600 text-ui-text flex items-center justify-center gap-2 text-[15px] font-bold shrink-0">
                    <Save size={17} /> Salvar
                  </button>
                )}

                {podeCancelar && !emExecucao && (
                  <button
                    onClick={() => mudarEtapa('em_andamento')}
                    disabled={semServico}
                    className={`flex-1 h-[52px] rounded-[14px] border-2 border-accent text-accent flex items-center justify-center gap-2 text-[15px] font-extrabold disabled:opacity-40 ${isDirty && semServico ? 'max-md:hidden' : ''}`}
                  >
                    <Play size={17} /> Começar
                  </button>
                )}
                {podeCancelar && pode('receber') && (
                  <button
                    onClick={handleConcluir}
                    disabled={semServico}
                    className="flex-1 h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-[15px] font-extrabold disabled:opacity-40"
                    style={{ background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                  >
                    <CheckCircle2 size={18} /> Concluir
                  </button>
                )}
                {aReceber && pode('receber') && (
                  <button
                    onClick={() => setPagamentoConfirm(true)}
                    className="flex-1 h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-[15px] font-extrabold"
                    style={{ background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                  >
                    <Wallet size={18} /> Registrar pagamento
                  </button>
                )}
                {fechada && !naLoja && !aReceber && (
                  <>
                    <button onClick={() => window.print()} className="flex-1 h-[52px] rounded-[14px] bg-surface-600 text-ui-text flex items-center justify-center gap-2 text-[15px] font-bold"><Printer size={18} /> Imprimir</button>
                    {pode('entrada') && (
                      <button onClick={() => { onClose(); abrirEntrada({ modo: 'entrada', veiculoId: os.veiculoId }) }} className="flex-1 h-[52px] rounded-[14px] border-2 border-accent text-accent flex items-center justify-center gap-2 text-[15px] font-extrabold"><Plus size={18} strokeWidth={2.6} /> Nova entrada</button>
                    )}
                  </>
                )}
                {naLoja && pode('receber') && (
                  <button
                    onClick={handleEntregar}
                    className={`flex-1 h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-[15px] font-extrabold ${aReceber ? 'border-2 border-accent text-accent' : 'bg-accent text-white'}`}
                  >
                    <Truck size={18} /> Entregar
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
    <EntregarModal os={entregando} onClose={() => setEntregando(null)} />
    </>
  )
}

function Pergunta({ titulo, texto, nao, sim, perigo, onNao, onSim }: {
  titulo: string; texto: string; nao: string; sim: string; perigo?: boolean; onNao: () => void; onSim: () => void
}) {
  return (
    <>
      <div>
        <p className="text-[17px] font-extrabold text-ui-text">{titulo}</p>
        <p className="text-[14px] text-gray-500 mt-1">{texto}</p>
      </div>
      <div className="flex gap-2">
        <button onClick={onNao} className="flex-1 h-12 rounded-[12px] text-[14px] font-bold bg-surface-600 text-ui-text">{nao}</button>
        <button
          onClick={onSim}
          className={`flex-1 h-12 rounded-[12px] text-[14px] font-extrabold ${perigo ? 'bg-red-500/10 text-red-400 border border-red-500/30' : 'bg-accent text-white'}`}
        >
          {sim}
        </button>
      </div>
    </>
  )
}
