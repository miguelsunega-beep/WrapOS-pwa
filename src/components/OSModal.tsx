import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  X, Printer, Save, Trash2, RotateCcw, PlayCircle, PackageSearch, CheckCircle2,
  ChevronDown, ChevronUp, ArrowRight,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { MaterialSelector } from './MaterialSelector'
import { VeiculoMarcaModeloSelect } from './VeiculoMarcaModeloSelect'
import { DateField } from './DateField'
import { Badge } from './Badge'
import { HistoricoOS } from './HistoricoOS'
import { fmt, fmtDate, FORMAS_PAGAMENTO, statusConfig } from '../hooks/useOrdemServico'
import { useRecebimento } from '../hooks/useRecebimento'
import { CampoRecebimento } from './CampoRecebimento'
import { useIsMobile } from '../hooks/useBreakpoint'
import { isOSAtrasada } from '../lib/osStatus'
import type { OrdemServico, Cliente, Veiculo, Instalador, MaterialUsado, ItemOS, StatusOS } from '../types'

const STATUS_LABEL: Record<string, string> = {
  checkin:              'Check-in',
  em_andamento:         'Em Andamento',
  aguardando_material:  'Aguard. Material',
  aguardando_aprovacao: 'Aguard. Aprovação',
  concluido:            'Concluído',
  cancelado:            'Cancelado',
}

/** Ação de um clique só, equivalente ao "nextAction" que existia na página Ordens de Serviço. */
const NEXT_ACTION: Partial<Record<StatusOS, { label: string; proximo: StatusOS; icon: typeof PlayCircle }>> = {
  aguardando_aprovacao: { label: 'Aprovar',           proximo: 'em_andamento', icon: PlayCircle    },
  aguardando_material:  { label: 'Material Recebido', proximo: 'em_andamento', icon: PackageSearch },
}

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

/** Estado dos campos de "completar cadastro", visíveis só quando os.status === 'checkin'. */
interface EnriquecimentoState {
  telefone: string
  marca:    string
  modelo:   string
  placa:    string
  cor:      string
}

const inputCls =
  'w-full px-3 py-2 rounded-lg text-[13px] outline-none transition-colors bg-surface-700 border border-ui-border text-ui-text placeholder-gray-600'

export function OSModal({ os, cliente, veiculo, instaladores, onClose, onConfirmarConcluir, onExcluir }: OSModalProps) {
  const { servicos, produtos, configuracoes, editarOS, salvarMateriaisOS, lancamentos, deletarLancamento, cancelarOS, registrarPagamentoOS, mudarStatusOS, editarCliente, editarVeiculo } = useApp()

  const isMobile = useIsMobile()
  const [form, setForm]           = useState<FormState>({ instaladorId: '', formaPagamento: '', observacoes: '', comissao: 0 })
  const [materiais, setMateriais] = useState<MaterialUsado[]>([])
  const [servicosForm, setServicosForm] = useState<ItemOS[]>([])
  const [novoServicoId, setNovoServicoId] = useState('')

  // "Completar cadastro" (só quando os.status === 'checkin')
  const [enriquecimento, setEnriquecimento] = useState<EnriquecimentoState>({ telefone: '', marca: '', modelo: '', placa: '', cor: '' })
  const [dataSaidaPrevista, setDataSaidaPrevista] = useState('')
  const [mostrarMaisOpcoes, setMostrarMaisOpcoes] = useState(false)

  const [voltarConfirm, setVoltarConfirm]     = useState(false)
  const [excluirConfirm, setExcluirConfirm]   = useState(false)
  const [cancelarConfirm, setCancelarConfirm] = useState(false)
  const [closeConfirm, setCloseConfirm]       = useState(false)
  const [pagamentoConfirm, setPagamentoConfirm]           = useState(false)
  // Forma recebida + taxa da maquininha (se a loja configurou)
  const rec = useRecebimento(os?.valorTotal ?? 0)

  useEffect(() => {
    if (os) {
      setForm({
        instaladorId:   os.instaladorId,
        formaPagamento: os.formaPagamento,
        observacoes:    os.observacoes,
        comissao:       os.comissao,
      })
      setMateriais(os.materiaisUsados ?? [])
      setServicosForm(os.servicos)
      setNovoServicoId('')
      setVoltarConfirm(false)
      setExcluirConfirm(false)
      setCancelarConfirm(false)
      setCloseConfirm(false)
      setPagamentoConfirm(false)
      rec.iniciar(os.formaPagamento)
      setEnriquecimento({
        telefone: cliente?.telefone ?? '',
        marca:    veiculo?.marca    ?? '',
        modelo:   veiculo?.modelo   ?? '',
        placa:    veiculo?.placa    ?? '',
        cor:      veiculo?.cor      ?? '',
      })
      setDataSaidaPrevista(os.dataSaidaPrevista ?? '')
      setMostrarMaisOpcoes(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os?.id])

  const valorTotal = useMemo(
    () => servicosForm.reduce((sum, s) => sum + (s.preco || 0), 0),
    [servicosForm],
  )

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
  const isDirty = !!os && (
    form.instaladorId !== os.instaladorId ||
    form.formaPagamento !== os.formaPagamento ||
    form.observacoes !== os.observacoes ||
    form.comissao !== os.comissao ||
    dataSaidaPrevista !== (os.dataSaidaPrevista ?? '') ||
    JSON.stringify(materiais) !== JSON.stringify(os.materiaisUsados ?? []) ||
    JSON.stringify(servicosForm) !== JSON.stringify(os.servicos)
  )

  const servicosDisponiveis = servicos.filter(s => !servicosForm.some(x => x.servicoId === s.id))

  // ── Serviços editáveis ──────────────────────────────────────────
  const addServico = (servicoId: string) => {
    const s = servicos.find(x => x.id === servicoId)
    if (!s) return
    setServicosForm(prev => [...prev, { servicoId: s.id, nome: s.nome, preco: s.preco ?? 0 }])
    setNovoServicoId('')
  }
  const updateValorServico = (i: number, preco: number) =>
    setServicosForm(prev => prev.map((x, j) => j === i ? { ...x, preco } : x))
  const removeServico = (i: number) =>
    setServicosForm(prev => prev.filter((_, j) => j !== i))

  // ── Ações ─────────────────────────────────────────────────────
  const persist = () => {
    if (!os) return
    editarOS(os.id, {
      instaladorId:      form.instaladorId,
      formaPagamento:    form.formaPagamento,
      observacoes:       form.observacoes,
      comissao:          form.comissao,
      servicos:          servicosForm,
      valorTotal,
      dataSaidaPrevista: dataSaidaPrevista || undefined,
    })
    salvarMateriaisOS(os.id, materiais)
  }

  // ── "Completar cadastro" (checkin) ───────────────────────────────
  const commitTelefone = () => {
    if (cliente && enriquecimento.telefone !== cliente.telefone) {
      editarCliente(cliente.id, { telefone: enriquecimento.telefone })
    }
  }
  const commitPlaca = () => {
    if (veiculo && enriquecimento.placa !== veiculo.placa) {
      editarVeiculo(veiculo.id, { placa: enriquecimento.placa })
    }
  }
  const commitCor = () => {
    if (veiculo && enriquecimento.cor !== veiculo.cor) {
      editarVeiculo(veiculo.id, { cor: enriquecimento.cor })
    }
  }
  const handleChangeMarca = (marca: string) => {
    setEnriquecimento(p => ({ ...p, marca }))
    if (veiculo) editarVeiculo(veiculo.id, { marca })
  }
  const handleChangeModelo = (modelo: string) => {
    setEnriquecimento(p => ({ ...p, modelo }))
    if (veiculo) editarVeiculo(veiculo.id, { modelo })
  }

  const gateOk = servicosForm.length > 0 && dataSaidaPrevista.trim().length > 0
  const faltando: string[] = []
  if (servicosForm.length === 0) faltando.push('serviço')
  if (!dataSaidaPrevista.trim()) faltando.push('data de saída')
  const textoGate = faltando.length === 0 ? 'Tudo certo, pronto para avançar' : `Falta: ${faltando.join(' e ')}`

  const handleMoverParaAguardando = () => {
    if (!os || !gateOk) return
    persist()
    mudarStatusOS(os.id, 'aguardando_aprovacao')
  }

  const handleSalvar = () => {
    persist()
    toast.success('OS salva!')
  }

  const handleVoltar = () => {
    if (!os) return
    const lanc = lancamentos.find(l => l.osId === os.id && l.tipo === 'entrada')
    if (lanc) deletarLancamento(lanc.id)
    editarOS(os.id, { status: 'em_andamento' })
    setVoltarConfirm(false)
    onClose()
  }

  const handleExcluir = () => {
    if (!os || !onExcluir) return
    if (os.status === 'concluido') {
      toast.error('OS concluída não pode ser excluída — os registros financeiros dependem dela.')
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
    if (!os) return
    registrarPagamentoOS(os.id, rec.forma, rec.recebimento)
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && os) attemptClose() }
    if (os) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [os, isDirty])

  const nextAction = os ? NEXT_ACTION[os.status] : undefined
  const atrasada = os ? isOSAtrasada(os) : false
  const podeCancelar = !!os && os.status !== 'concluido' && os.status !== 'cancelado'

  const STATUS_PAGAMENTO_LABEL: Record<string, string> = { pago: 'Pago', a_receber: 'A receber' }

  return (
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
              Veículo: {veiculo ? `${veiculo.marca} ${veiculo.modelo} ${veiculo.ano} — ${veiculo.cor}` : '—'}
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
            <p>Status de pagamento: {os.statusPagamento ? STATUS_PAGAMENTO_LABEL[os.statusPagamento] : STATUS_LABEL[os.status]}</p>

            <div className="assinatura">Assinatura do cliente</div>
          </div>

          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 backdrop-blur-[2px]"
            style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}
          />

          <div className="fixed inset-0 z-50 flex items-center justify-center modal-overlay-safe">
            <motion.div
              key="os-modal"
              initial={{ opacity: 0, scale: 0.97, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="relative flex flex-col rounded-2xl overflow-hidden os-modal-size"
              style={{
                backgroundColor: 'var(--wrap-surface)',
                border: '1px solid var(--wrap-border2)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.45)',
              }}
            >
              {/* ── Confirm overlays ── */}
              {(voltarConfirm || excluirConfirm || cancelarConfirm || pagamentoConfirm || closeConfirm) && (
                <div className="absolute inset-0 z-10 bg-black/70 flex items-center justify-center p-8">
                  <div
                    className="rounded-xl p-5 space-y-4 w-full max-w-sm"
                    style={{ backgroundColor: 'var(--wrap-surface)', border: '1px solid var(--wrap-border2)' }}
                  >
                    {voltarConfirm && (
                      <>
                        <p className="text-[14px] font-bold text-ui-text">Voltar OS ao pátio?</p>
                        <p className="text-[12px] text-gray-500">
                          O lançamento financeiro vinculado será removido e a OS retornará ao status "Em Andamento".
                        </p>
                        <div className="flex gap-2">
                          <button onClick={() => setVoltarConfirm(false)} className="flex-1 py-2.5 rounded-lg text-[12px] font-semibold bg-surface-600 text-ui-text border border-ui-border">Cancelar</button>
                          <button onClick={handleVoltar} className="flex-1 py-2.5 rounded-lg text-[12px] font-bold" style={{ backgroundColor: 'rgb(var(--tom-vermelho) / 0.08)', color: 'var(--wrap-danger)', border: '1px solid rgb(var(--tom-vermelho) / 0.28)' }}>Confirmar</button>
                        </div>
                      </>
                    )}
                    {excluirConfirm && (
                      <>
                        <p className="text-[14px] font-bold text-ui-text">Excluir esta OS?</p>
                        <p className="text-[12px] text-gray-500">Esta ação é irreversível.</p>
                        <div className="flex gap-2">
                          <button onClick={() => setExcluirConfirm(false)} className="flex-1 py-2.5 rounded-lg text-[12px] font-semibold bg-surface-600 text-ui-text border border-ui-border">Cancelar</button>
                          <button onClick={handleExcluir} className="flex-1 py-2.5 rounded-lg text-[12px] font-bold" style={{ backgroundColor: 'rgb(var(--tom-vermelho) / 0.08)', color: 'var(--wrap-danger)', border: '1px solid rgb(var(--tom-vermelho) / 0.28)' }}>Excluir</button>
                        </div>
                      </>
                    )}
                    {cancelarConfirm && (
                      <>
                        <p className="text-[14px] font-bold text-ui-text">Cancelar esta OS?</p>
                        <p className="text-[12px] text-gray-500">A OS será marcada como cancelada e sairá do fluxo do pátio.</p>
                        <div className="flex gap-2">
                          <button onClick={() => setCancelarConfirm(false)} className="flex-1 py-2.5 rounded-lg text-[12px] font-semibold bg-surface-600 text-ui-text border border-ui-border">Voltar</button>
                          <button onClick={handleCancelar} className="flex-1 py-2.5 rounded-lg text-[12px] font-bold" style={{ backgroundColor: 'rgb(var(--tom-vermelho) / 0.08)', color: 'var(--wrap-danger)', border: '1px solid rgb(var(--tom-vermelho) / 0.28)' }}>Confirmar</button>
                        </div>
                      </>
                    )}
                    {pagamentoConfirm && (
                      <>
                        <p className="text-[14px] font-bold text-ui-text">Registrar pagamento recebido</p>
                        <p className="text-[12px] text-gray-500">Confirme a forma de pagamento que o cliente realmente usou.</p>
                        <CampoRecebimento rec={rec} selectCls={inputCls} />
                        <div className="flex gap-2">
                          <button onClick={() => setPagamentoConfirm(false)} className="flex-1 py-2.5 rounded-lg text-[12px] font-semibold bg-surface-600 text-ui-text border border-ui-border">Cancelar</button>
                          <button onClick={handleRegistrarPagamento} className="flex-1 py-2.5 rounded-lg text-[12px] font-bold" style={{ backgroundColor: 'rgb(var(--tom-verde) / 0.10)', color: 'var(--wrap-ok)', border: '1px solid rgb(var(--tom-verde) / 0.28)' }}>Confirmar</button>
                        </div>
                      </>
                    )}
                    {closeConfirm && (
                      <>
                        <p className="text-[14px] font-bold text-ui-text">Deseja salvar as alterações?</p>
                        <div className="flex flex-col gap-2">
                          <button
                            onClick={() => { persist(); setCloseConfirm(false); onClose() }}
                            className="py-2.5 rounded-lg text-[12px] font-bold"
                            style={{ backgroundColor: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                          >
                            Salvar e fechar
                          </button>
                          <button
                            onClick={() => { setCloseConfirm(false); onClose() }}
                            className="py-2.5 rounded-lg text-[12px] font-semibold bg-surface-600 text-ui-text border border-ui-border"
                          >
                            Descartar
                          </button>
                          <button
                            onClick={() => setCloseConfirm(false)}
                            className="py-2 rounded-lg text-[12px] text-gray-500 hover:text-ui-text"
                          >
                            Continuar editando
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* ── Header ── */}
              <div className="flex items-center justify-between px-5 py-4 shrink-0" style={{ borderBottom: '1px solid var(--wrap-border)' }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[17px] font-bold text-ui-text font-display">OS #{os.numero}</span>
                  <Badge label={STATUS_LABEL[os.status]} variant={statusConfig[os.status].variant} />
                  {atrasada && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">ATRASADO</span>
                  )}
                  {os.status === 'concluido' && os.statusPagamento === 'a_receber' && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">A RECEBER</span>
                  )}
                </div>
                <button onClick={attemptClose} title="Fechar (só fecha com X)" className="p-1.5 rounded-lg hover:bg-[rgba(255,255,255,0.07)] transition-colors" style={{ color: 'var(--wrap-muted)' }}>
                  <X size={16} />
                </button>
              </div>

              {/* ── Barra de resumo ── */}
              <div className="flex items-center justify-between gap-4 px-5 py-3 shrink-0 bg-surface-700" style={{ borderBottom: '1px solid var(--wrap-border)' }}>
                <div className="min-w-0">
                  {isMobile ? (
                    <>
                      <p className="text-[15px] font-bold text-ui-text truncate">{cliente?.nome ?? '—'}</p>
                      {veiculo && (
                        <p className="text-[13px] text-gray-400 truncate">
                          {veiculo.marca} {veiculo.modelo}{veiculo.placa && <> · {veiculo.placa}</>}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[13px] font-semibold text-ui-text truncate">
                      {cliente?.nome ?? '—'}
                      {veiculo && <> · {veiculo.marca} {veiculo.modelo} {veiculo.ano} · {veiculo.cor}{veiculo.placa && <> · <span className="font-mono">{veiculo.placa}</span></>}</>}
                    </p>
                  )}
                  <p className="text-[11px] text-gray-500 truncate mt-0.5">
                    {os.servicos.length > 0 && <>{os.servicos.map(s => s.nome).join(', ')} · </>}Aberta em {fmtDate(os.dataCriacao)}
                  </p>
                </div>
                <span className="text-[17px] font-bold text-ui-text shrink-0">{fmt(valorTotal)}</span>
              </div>

              {/* ── Corpo scrollável ── */}
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">

                {/* 0) Completar cadastro — só quando ainda não passou do check-in */}
                {os.status === 'checkin' && (
                  <section>
                    <p className="text-[10px] font-semibold uppercase tracking-widest mb-3 text-gray-500">Completar cadastro</p>
                    <div className="mb-3">
                      <label className="block text-[11px] mb-1.5 text-gray-500">Telefone do cliente</label>
                      <input
                        type="text"
                        placeholder="(00) 00000-0000"
                        value={enriquecimento.telefone}
                        onChange={e => setEnriquecimento(p => ({ ...p, telefone: e.target.value }))}
                        onBlur={commitTelefone}
                        className={inputCls}
                      />
                    </div>
                    <div className="mb-3">
                      <VeiculoMarcaModeloSelect
                        marca={enriquecimento.marca}
                        modelo={enriquecimento.modelo}
                        onChangeMarca={handleChangeMarca}
                        onChangeModelo={handleChangeModelo}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] mb-1.5 text-gray-500">Placa</label>
                        <input
                          type="text"
                          placeholder="ABC1D23"
                          value={enriquecimento.placa}
                          onChange={e => setEnriquecimento(p => ({ ...p, placa: e.target.value }))}
                          onBlur={commitPlaca}
                          className={`${inputCls} uppercase font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] mb-1.5 text-gray-500">Cor</label>
                        <input
                          type="text"
                          placeholder="Ex: Preto"
                          value={enriquecimento.cor}
                          onChange={e => setEnriquecimento(p => ({ ...p, cor: e.target.value }))}
                          onBlur={commitCor}
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </section>
                )}

                {/* a) Operacional */}
                <section>
                  <p className="text-[10px] font-semibold uppercase tracking-widest mb-3 text-gray-500">Operacional</p>
                  {os.status === 'checkin' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setMostrarMaisOpcoes(v => !v)}
                        className="flex items-center gap-1 text-[11px] font-medium text-gray-500 hover:text-ui-text transition-colors"
                      >
                        Mais opções
                        {mostrarMaisOpcoes ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                      </button>
                      {mostrarMaisOpcoes && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                          <div>
                            <label className="block text-[11px] mb-1.5 text-gray-500">Responsável</label>
                            <select value={form.instaladorId} onChange={e => setForm(p => ({ ...p, instaladorId: e.target.value }))} className={inputCls}>
                              <option className="bg-surface-700 text-ui-text" value="">Não definido</option>
                              {instaladores.filter(i => i.ativo).map(i => (
                                <option className="bg-surface-700 text-ui-text" key={i.id} value={i.id}>{i.nome.split(' ')[0]}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] mb-1.5 text-gray-500">Forma de Pagamento</label>
                            <select value={form.formaPagamento} onChange={e => setForm(p => ({ ...p, formaPagamento: e.target.value }))} className={inputCls}>
                              <option className="bg-surface-700 text-ui-text" value="">Não definida</option>
                              {FORMAS_PAGAMENTO.map(f => <option className="bg-surface-700 text-ui-text" key={f}>{f}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] mb-1.5 text-gray-500">Comissão (R$)</label>
                            <input
                              type="number" min={0} step={10}
                              value={form.comissao || ''}
                              onChange={e => setForm(p => ({ ...p, comissao: parseFloat(e.target.value) || 0 }))}
                              className={inputCls}
                            />
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] mb-1.5 text-gray-500">Responsável</label>
                        <select value={form.instaladorId} onChange={e => setForm(p => ({ ...p, instaladorId: e.target.value }))} className={inputCls}>
                          <option className="bg-surface-700 text-ui-text" value="">Não definido</option>
                          {instaladores.filter(i => i.ativo).map(i => (
                            <option className="bg-surface-700 text-ui-text" key={i.id} value={i.id}>{i.nome.split(' ')[0]}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] mb-1.5 text-gray-500">Forma de Pagamento</label>
                        <select value={form.formaPagamento} onChange={e => setForm(p => ({ ...p, formaPagamento: e.target.value }))} className={inputCls}>
                          <option className="bg-surface-700 text-ui-text" value="">Não definida</option>
                          {FORMAS_PAGAMENTO.map(f => <option className="bg-surface-700 text-ui-text" key={f}>{f}</option>)}
                        </select>
                      </div>
                      {/* Prazo muda no meio do serviço: dá pra remarcar até concluir */}
                      {podeCancelar && (
                        <div>
                          <label className="block text-[11px] mb-1.5 text-gray-500">Entrega prevista</label>
                          <DateField value={dataSaidaPrevista} onChange={setDataSaidaPrevista} />
                        </div>
                      )}
                    </div>
                  )}
                  <div className="mt-3">
                    <label className="block text-[11px] mb-1.5 text-gray-500">Descrição do serviço / observações</label>
                    <textarea
                      value={form.observacoes}
                      onChange={e => setForm(p => ({ ...p, observacoes: e.target.value }))}
                      rows={3}
                      placeholder="Notas sobre o serviço…"
                      className={`${inputCls} resize-none`}
                    />
                  </div>
                </section>

                {/* b) Materiais */}
                <section>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-500">Materiais Utilizados</p>
                    {custoMateriais > 0 && (
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--wrap-warn)' }}>Custo: {fmt(custoMateriais)}</span>
                    )}
                  </div>
                  <MaterialSelector materiais={materiais} onChange={setMateriais} produtos={produtos} />
                </section>

                {/* c) Serviços editáveis */}
                <section>
                  <p className="text-[10px] font-semibold uppercase tracking-widest mb-3 text-gray-500">Serviços</p>
                  <div className="space-y-1.5">
                    {servicosForm.map((s, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-surface-600 border border-ui-border">
                        <span className="text-[13px] text-ui-text truncate">{s.nome}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[12px] text-gray-500">R$</span>
                          <input
                            type="number" min={0} step={10}
                            value={s.preco || ''}
                            onChange={e => updateValorServico(i, parseFloat(e.target.value) || 0)}
                            className="w-24 bg-surface-700 border border-ui-border rounded-lg px-2 py-1 text-[13px] text-right text-ui-text focus:border-accent/50 outline-none"
                          />
                          <button onClick={() => removeServico(i)} className="text-gray-600 hover:text-red-400 transition-colors">
                            <X size={13} />
                          </button>
                        </div>
                      </div>
                    ))}

                    {servicosDisponiveis.length > 0 && (
                      <select
                        value={novoServicoId}
                        onChange={e => addServico(e.target.value)}
                        className={`${inputCls} mt-1`}
                      >
                        <option className="bg-surface-700 text-ui-text" value="">+ Adicionar serviço...</option>
                        {servicosDisponiveis.map(s => (
                          <option className="bg-surface-700 text-ui-text" key={s.id} value={s.id}>{s.nome}</option>
                        ))}
                      </select>
                    )}

                    <div className="flex items-center justify-between px-3.5 py-2.5 mt-1 border-t border-ui-border">
                      <span className="text-[12px] font-medium text-gray-500">Total</span>
                      <span className="text-[16px] font-bold text-ui-text">{fmt(valorTotal)}</span>
                    </div>
                  </div>

                  {os.status === 'checkin' && (
                    <div className="mt-3">
                      <label className="block text-[11px] mb-1.5 text-gray-500">Entrega prevista</label>
                      <DateField value={dataSaidaPrevista} onChange={setDataSaidaPrevista} />
                    </div>
                  )}
                </section>

                {/* d) Informações adicionais */}
                {((os.dataSaidaPrevista && !podeCancelar) || os.comissao > 0) && (
                  <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {os.dataSaidaPrevista && !podeCancelar && (
                      <div className="p-3 bg-surface-700 rounded-xl border border-ui-border">
                        <p className="text-[11px] text-gray-600 mb-1">Entrega prevista</p>
                        <p className="text-sm font-semibold text-ui-text">{fmtDate(os.dataSaidaPrevista)}</p>
                      </div>
                    )}
                    {os.comissao > 0 && (
                      <div className="p-3 bg-surface-700 rounded-xl border border-ui-border">
                        <p className="text-[11px] text-gray-600 mb-1">Comissão</p>
                        <p className="text-sm font-semibold text-ui-text">{fmt(os.comissao)}</p>
                      </div>
                    )}
                  </section>
                )}

                {/* e) Histórico (só no computador) */}
                {!isMobile && <HistoricoOS os={os} />}
              </div>

              {/* ── Footer ── */}
              <div className="px-5 py-4 shrink-0 space-y-2" style={{ borderTop: '1px solid var(--wrap-border)' }}>
                {os.status !== 'concluido' && os.status !== 'cancelado' && (
                  <>
                    {os.status === 'checkin' ? (
                      <>
                        <p className="text-center text-[11px] text-gray-500">{textoGate}</p>
                        <button
                          onClick={handleMoverParaAguardando}
                          disabled={!gateOk}
                          className="w-full flex items-center justify-center gap-2 py-2 max-md:py-3 max-md:text-[15px] rounded-xl text-[13px] font-bold transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:opacity-40"
                          style={{ backgroundColor: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                        >
                          <ArrowRight size={15} />
                          Mover para Aguardando
                        </button>
                      </>
                    ) : os.status === 'em_andamento' ? (
                      <button
                        onClick={handleConcluir}
                        className="w-full flex items-center justify-center gap-2 py-2 max-md:py-3 max-md:text-[15px] rounded-xl text-[13px] font-bold transition-opacity hover:opacity-90 active:scale-[0.98]"
                        style={{ backgroundColor: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                      >
                        <CheckCircle2 size={15} />
                        Concluir
                      </button>
                    ) : nextAction && (
                      <button
                        onClick={() => mudarStatusOS(os.id, nextAction.proximo)}
                        className="w-full flex items-center justify-center gap-2 py-2 max-md:py-3 max-md:text-[15px] rounded-xl text-[13px] font-bold transition-opacity hover:opacity-90 active:scale-[0.98]"
                        style={{ backgroundColor: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                      >
                        <nextAction.icon size={15} />
                        {nextAction.label}
                      </button>
                    )}
                  </>
                )}

                {os.status === 'concluido' && os.statusPagamento === 'a_receber' && (
                  <button
                    onClick={() => setPagamentoConfirm(true)}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-[12px] font-semibold transition-opacity hover:opacity-80"
                    style={{ backgroundColor: 'rgb(var(--tom-verde) / 0.10)', color: 'var(--wrap-ok)', border: '1px solid rgb(var(--tom-verde) / 0.28)' }}
                  >
                    Registrar pagamento
                  </button>
                )}

                {os.status === 'concluido' && (
                  <button
                    onClick={() => setVoltarConfirm(true)}
                    className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-[12px] font-semibold transition-opacity hover:opacity-80"
                    style={{ backgroundColor: 'rgb(var(--tom-vermelho) / 0.08)', color: 'var(--wrap-danger)', border: '1px solid rgb(var(--tom-vermelho) / 0.28)' }}
                  >
                    <RotateCcw size={13} />
                    Voltar OS ao pátio
                  </button>
                )}

                {/* Celular: duas colunas (Salvar/Imprimir em cima, vermelhos embaixo) e sem o Fechar — o X do topo já fecha */}
                <div className="space-y-2 max-md:space-y-0 max-md:grid max-md:grid-cols-2 max-md:gap-2">
                  {podeCancelar && (
                    <button
                      onClick={() => setCancelarConfirm(true)}
                      className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-[12px] font-semibold transition-opacity hover:opacity-80 max-md:order-2 max-md:py-2.5 max-md:text-[13px]"
                      style={{ backgroundColor: 'rgb(var(--tom-vermelho) / 0.08)', color: 'var(--wrap-danger)', border: '1px solid rgb(var(--tom-vermelho) / 0.28)' }}
                    >
                      Cancelar OS
                    </button>
                  )}

                  <div className={`grid gap-2 max-md:contents ${onExcluir ? 'grid-cols-4' : 'grid-cols-3'}`}>
                    <button onClick={handleSalvar} className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] font-semibold transition-colors bg-surface-600 text-ui-text border border-ui-border hover:bg-surface-500 max-md:order-1 max-md:py-2.5 max-md:text-[13px]">
                      <Save size={13} /> Salvar
                    </button>
                    <button onClick={() => window.print()} className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] font-semibold transition-colors bg-surface-600 text-ui-text border border-ui-border hover:bg-surface-500 max-md:order-1 max-md:py-2.5 max-md:text-[13px]">
                      <Printer size={13} /> Imprimir
                    </button>
                    <button onClick={attemptClose} className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] font-semibold transition-colors bg-surface-600 text-ui-text border border-ui-border hover:bg-surface-500 max-md:hidden">
                      Fechar
                    </button>
                    {onExcluir && (
                      <button
                        onClick={() => setExcluirConfirm(true)}
                        className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-[12px] font-semibold transition-colors max-md:order-3 max-md:py-2.5 max-md:text-[13px] ${podeCancelar ? '' : 'max-md:col-span-2'}`}
                        style={{ backgroundColor: 'rgb(var(--tom-vermelho) / 0.08)', color: 'var(--wrap-danger)', border: '1px solid rgb(var(--tom-vermelho) / 0.28)' }}
                      >
                        <Trash2 size={13} /> Excluir OS
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}
