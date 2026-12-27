import { usePerfil } from '../context/PerfilContext'
import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AbasOS } from '../components/AbasOS'
import {
  Plus, Search, Trash2, Check, X,
  DollarSign, User, Wrench, MessageSquare, Link, Link2Off, Printer,
} from 'lucide-react'
import { useDraftState } from '../hooks/useDraftState'
import { Card } from '../components/Card'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import { EscolherServicos } from '../components/EscolherServicos'
import { ConcluirOSModal } from '../components/ConcluirOSModal'
import { OSModal } from '../components/OSModal'
import { DateField } from '../components/DateField'
import { Placa } from '../components/Placa'
import { CampoBusca, Filtros } from '../components/Filtros'
import { useHoje } from '../hooks/useHoje'
import { useIsMobile } from '../hooks/useBreakpoint'
import { nomeCarro, nomeCompletoCarro } from '../lib/carro'
import { isOSAtrasada, isOSEmAberto } from '../lib/osStatus'
import {
  useOrdemServico,
  statusConfig, fmt, FORMAS_PAGAMENTO,
} from '../hooks/useOrdemServico'
import type { OrdemServico, Veiculo } from '../types'
import type { FiltroStatus } from '../hooks/useOrdemServico'
import type { OrcamentoParaOS } from '../lib/orcamento'
import { SeletorCorVeiculo } from '../components/SeletorCorVeiculo'
import { isoLocal } from '../lib/dateUtils'
import { useJanelaChecklist } from '../context/JanelaChecklist'
import { useConfigChecklist } from '../hooks/useChecklist'

// ── Visual helpers ────────────────────────────────────────────────

function Label({ children, required }: { children: React.ReactNode; required?: boolean }) {
  return (
    <label className="block text-xs text-gray-500 mb-1.5">
      {children}{required && <span className="text-accent ml-0.5">*</span>}
    </label>
  )
}

function FieldWrap({ children }: { children: React.ReactNode }) {
  return <div>{children}</div>
}

const inputCls  = 'w-full bg-surface-700 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text focus:border-accent/50 outline-none transition-colors'
const selectCls = `${inputCls} cursor-pointer`

// ── Lista: tabela no computador, linhas agrupadas por dia no celular ──

interface OSListProps {
  filtered:          OrdemServico[]
  onOpen:            (os: OrdemServico) => void
  onConfirmarDelete?: (id: string) => void
  clienteNome:       (id: string) => string
  veiculoLabel:      (id: string) => string
  getVeiculo:        (id: string) => Veiculo | undefined
  vazio:             string
}

const POR_VEZ = 60

/** "Em aberto" primeiro; depois hoje, ontem e os meses. */
function grupoDaOS(os: OrdemServico, hoje: string, ontem: string): string {
  if (isOSEmAberto(os)) return 'Em aberto'
  const dia = os.dataFinalizacao ?? os.dataCriacao
  if (dia === hoje) return 'Hoje'
  if (dia === ontem) return 'Ontem'
  const nome = new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', ...(dia.slice(0, 4) === hoje.slice(0, 4) ? {} : { year: 'numeric' }) })
  return nome[0].toUpperCase() + nome.slice(1)
}

function LinhaOS({ os, placa, carro, cliente, onClick }: { os: OrdemServico; placa?: string; carro: string; cliente: string; onClick: () => void }) {
  const aberta = isOSEmAberto(os)
  const atrasada = isOSAtrasada(os)
  const aReceber = os.status === 'concluido' && os.statusPagamento === 'a_receber'
  return (
    <button onClick={onClick} className="w-full grid grid-cols-[78px_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-3 text-left active:bg-surface-600">
      <Placa placa={placa} />
      <span className="min-w-0">
        <span className="block text-[15px] font-extrabold leading-snug text-ui-text truncate">{carro}</span>
        <span className="block text-[13px] text-gray-500 truncate">{cliente}</span>
        <span className="block text-[13px] text-gray-500 truncate">{os.servicos.map(s => s.nome).join(' + ') || 'Sem serviço'}</span>
      </span>
      <span className="flex flex-col items-end gap-0.5 text-right">
        <span className="text-[15px] font-extrabold text-ui-text whitespace-nowrap">{os.valorTotal > 0 ? fmt(os.valorTotal) : '—'}</span>
        {/* Concluída e paga é o normal: sem etiqueta. Só aparece o que pede atenção. */}
        {atrasada ? <span className="text-[12px] font-bold text-red-400">atrasada</span>
          : aReceber ? <span className="text-[12px] font-bold text-amber-400">a receber</span>
          : os.status === 'cancelado' ? <span className="text-[12px] font-semibold text-gray-500">cancelada</span>
          : aberta ? <span className="text-[12px] font-semibold text-accent">{os.status === 'em_andamento' ? 'em execução' : 'aguardando'}</span>
          : null}
        <span className="text-[12px] text-gray-500">OS {os.numero}</span>
      </span>
    </button>
  )
}

function OSList({ filtered, onOpen, onConfirmarDelete, clienteNome, veiculoLabel, getVeiculo, vazio }: OSListProps) {
  const isMobile = useIsMobile()
  const hoje = useHoje()
  // A lista cresce todo dia: mostra 60 por vez pra abrir sempre rápido
  const [limite, setLimite] = useState(POR_VEZ)
  const visiveis = filtered.slice(0, limite)

  const maisBotao = filtered.length > limite && (
    <button onClick={() => setLimite(l => l + POR_VEZ)} className="w-full min-h-[52px] text-[14px] font-bold text-accent">
      Mostrar mais ({filtered.length - limite})
    </button>
  )

  if (filtered.length === 0) {
    return <div className="rounded-[14px] border border-ui-border bg-surface-800 py-12 px-4 text-center text-[14px] text-gray-500">{vazio}</div>
  }

  if (isMobile) {
    const ontem = (() => { const d = new Date(hoje + 'T12:00:00'); d.setDate(d.getDate() - 1); return isoLocal(d) })()
    const grupos: { nome: string; itens: OrdemServico[] }[] = []
    const ordenadas = [...visiveis].sort((a, b) => Number(isOSEmAberto(b)) - Number(isOSEmAberto(a)))
    for (const os of ordenadas) {
      const nome = grupoDaOS(os, hoje, ontem)
      const g = grupos.find(x => x.nome === nome)
      if (g) g.itens.push(os); else grupos.push({ nome, itens: [os] })
    }
    return (
      <div className="space-y-5">
        {grupos.map(g => (
          <section key={g.nome}>
            <h2 className="text-[15px] font-extrabold text-ui-text mb-2">{g.nome}</h2>
            <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
              {g.itens.map(os => {
                const v = getVeiculo(os.veiculoId)
                return <LinhaOS key={os.id} os={os} placa={v?.placa} carro={nomeCarro(v)} cliente={clienteNome(os.clienteId)} onClick={() => onOpen(os)} />
              })}
            </div>
          </section>
        ))}
        {maisBotao}
      </div>
    )
  }

  return (
    <Card padding={false}>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-ui-border">
              {['#OS', 'Cliente', 'Carro', 'Serviços', 'Valor', 'Status', ''].map(h => (
                <th key={h} className="text-left py-3 px-4 text-[12px] font-semibold text-gray-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ui-border">
            {visiveis.map(os => {
              const v  = getVeiculo(os.veiculoId)
              const sc = statusConfig[os.status]
              return (
                <tr key={os.id} onClick={() => onOpen(os)} className="hover:bg-[var(--wrap-surface2)] transition-colors cursor-pointer group">
                  <td className="py-3 px-4 text-[13px] text-accent font-bold">#{os.numero}</td>
                  <td className="py-3 px-4 text-[14px] font-semibold text-ui-text">{clienteNome(os.clienteId)}</td>
                  <td className="py-3 px-4" title={veiculoLabel(os.veiculoId)}>
                    <span className="flex items-center gap-2.5">
                      <Placa placa={v?.placa} />
                      <span className="text-[14px] text-ui-text whitespace-nowrap">{nomeCarro(v)}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[14px] text-gray-400 max-w-[200px] truncate">{os.servicos.map(s => s.nome).join(', ')}</td>
                  <td className="py-3 px-4 text-[14px] font-bold text-ui-text whitespace-nowrap">{fmt(os.valorTotal)}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <Badge label={sc.label} variant={sc.variant} />
                      {isOSAtrasada(os) && (
                        <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-red-500/15 text-red-400 border border-red-500/30">ATRASADO</span>
                      )}
                      {os.status === 'concluido' && os.statusPagamento === 'a_receber' && (
                        <span className="px-1.5 py-0.5 rounded text-[11px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">A RECEBER</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {onConfirmarDelete && (
                      <button
                        onClick={e => { e.stopPropagation(); onConfirmarDelete(os.id) }}
                        aria-label={`Excluir OS ${os.numero}`} title="Excluir"
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 w-9 h-9 inline-flex items-center justify-center rounded-lg text-gray-600 hover:text-red-400 transition-all"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {maisBotao}
    </Card>
  )
}

// ── Main component ────────────────────────────────────────────────

export function OrdemServico() {
  const { pode } = usePerfil()
  const {
    servicos, instaladores,
    search, setSearch,
    statusFilter, setStatusFilter,
    filtered, counts, emAberto, aReceber, atrasadas,
    osAberta, setOsAberta,
    confirmarDelete, setConfirmarDelete, handleDelete, excluirOS,
    concluirOSData, setConcluirOSData,
    abrirConcluir,
    form, setForm,
    criandoCliente, setCriandoCliente,
    novoCli, setNovoCli,
    clientesFiltrados, veiculosDoCliente,
    valorTotalNova, comissaoValor,
    resetForm, selecionarCliente, handleCriarClienteInline, prefillDoOrcamento,
    toggleServico, setValorServico,
    handleInstaladorChange, handleSalvar,
    agendamentoSugerido, setAgendamentoSugerido,
    confirmarVincularAgendamento, recusarVincularAgendamento,
    clienteNome, getCliente, getVeiculo, veiculoLabel,
  } = useOrdemServico()

  // ── UI state ──────────────────────────────────────────────────
  const [novaOSOpen, setNovaOSOpen]     = useDraftState('wrapos_draft_os_nova_open', false)
  const [dropdownOpen, setDropdown]     = useState(false)
  const dropdownRef                     = useRef<HTMLDivElement>(null)
  /** Veio do "Comece por aqui": depois de salvar a 1ª OS, volta pro Início. */
  const voltarAoInicio                  = useRef(false)
  const location                        = useLocation()
  const navigate                        = useNavigate()

  // ── Click-outside: autocomplete dropdown ──────────────────────
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node))
        setDropdown(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  // ── Wrapper functions ─────────────────────────────────────────
  const onNova   = () => { voltarAoInicio.current = false; resetForm(); setDropdown(false); setNovaOSOpen(true) }

  // ── Auto-open Nova OS from navigation state (Início → Nova OS, atalho "+") ──
  // location.key muda a cada navegação: o atalho abre mesmo com a tela de OS já aberta.
  useEffect(() => {
    const state = location.state as { novaOS?: boolean; voltarAoInicio?: boolean; doOrcamento?: OrcamentoParaOS } | null
    if (!state?.novaOS) return
    onNova()
    // Veio de um orçamento aprovado: já abre preenchida
    if (state.doOrcamento) prefillDoOrcamento(state.doOrcamento)
    voltarAoInicio.current = !!state.voltarAoInicio
    // Consome o atalho: sem isso, recarregar a página abriria a Nova OS de novo.
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])
  const onSalvar = async (): Promise<boolean> => {
    if (!(await handleSalvar())) return false
    setNovaOSOpen(false)
    if (voltarAoInicio.current) { voltarAoInicio.current = false; navigate('/') }
    return true
  }
  const onCriarClienteInline = () => handleCriarClienteInline()

  const { imprimir: imprimirChecklist } = useJanelaChecklist()
  const { usar: usarChecklist } = useConfigChecklist()

  // ── Render ────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-6 space-y-5">

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-ui-text">Ordens de Serviço</h1>
        {/* "Dar entrada" fica no topo da tela (computador) e no "+" (celular) */}
        <div className="hidden md:flex items-center gap-2">
          {usarChecklist && (
            <Button variant="ghost" onClick={() => imprimirChecklist()} className="h-10" title="Imprime uma folha em branco, com a logo da loja, pra preencher na caneta">
              <Printer size={16} /> Folha de checklist
            </Button>
          )}
          <Button variant="secondary" onClick={onNova} className="h-10">Nova OS</Button>
        </div>
      </div>

      <AbasOS />

      {/* Busca e filtros */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <CampoBusca valor={search} onChange={setSearch} placeholder="Placa, cliente, carro ou nº" />
        <Filtros<FiltroStatus>
          filtro={statusFilter}
          onFiltro={setStatusFilter}
          semFiltro="todos"
          opcoes={[
            { valor: 'abertos', label: 'Em aberto', total: emAberto },
            // Só aparece quando existe (ou quando já está ligado)
            ...(atrasadas > 0 || statusFilter === 'atrasadas' ? [{ valor: 'atrasadas' as const, label: 'Atrasadas', total: atrasadas }] : []),
            ...(aReceber > 0 || statusFilter === 'a_receber' ? [{ valor: 'a_receber' as const, label: 'A receber', total: aReceber }] : []),
            ...(statusFilter === 'concluidas_hoje' ? [{ valor: 'concluidas_hoje' as const, label: 'Concluídas hoje' }] : []),
            { valor: 'concluido', label: 'Concluídas', total: counts.concluido },
            ...(counts.cancelado > 0 || statusFilter === 'cancelado' ? [{ valor: 'cancelado' as const, label: 'Canceladas', total: counts.cancelado }] : []),
          ]}
        />
      </div>

      {/* Lista */}
      <OSList
        filtered={filtered}
        onOpen={setOsAberta}
        onConfirmarDelete={pode('excluir') ? setConfirmarDelete : undefined}
        clienteNome={clienteNome}
        veiculoLabel={veiculoLabel}
        getVeiculo={getVeiculo}
        vazio={search ? `Nada encontrado pra “${search}”.` : statusFilter === 'todos' ? 'Nenhuma OS ainda. Dê entrada no primeiro carro.' : 'Nenhuma OS nesse filtro.'}
      />

      {/* ════════════════════════════════════════════════════════
          MODAL: NOVA OS
      ════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={novaOSOpen}
        onClose={() => { setNovaOSOpen(false); resetForm() }}
        title="Nova Ordem de Serviço"
        size="xl"
      >
        {/* Área scrollável — no celular, a altura é o que sobra da tela visível
            depois do cabeçalho e do rodapé (Valor Total + Salvar), pra o botão
            Salvar nunca ficar escondido atrás da barra do Safari */}
        <div className="space-y-6 max-h-[calc(100dvh_-_20rem_-_var(--safe-top)_-_var(--safe-bottom))] md:max-h-[62vh] overflow-y-auto pr-2 -mr-2">

          {/* ── Seção 1: Cliente & Veículo ── */}
          <section className="space-y-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <User size={12} /> Cliente &amp; Veículo
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

              {/* Busca de cliente com autocomplete */}
              <div className="relative" ref={dropdownRef}>
                <Label required>Cliente</Label>
                <div className="relative">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Nome, placa ou CPF..."
                    value={form.clienteSearch}
                    onChange={e => {
                      setForm(f => ({ ...f, clienteSearch: e.target.value, clienteId: '', veiculoId: '' }))
                      setDropdown(true)
                    }}
                    onFocus={() => form.clienteSearch && setDropdown(true)}
                    className="w-full bg-surface-700 border border-ui-border rounded-lg pl-8 pr-8 py-2 text-sm text-ui-text placeholder-gray-500 focus:border-accent/50 outline-none"
                  />
                  {form.clienteId && (
                    <button
                      onClick={() => setForm(f => ({ ...f, clienteId: '', clienteSearch: '', veiculoId: '' }))}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-600 hover:text-ui-text"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* Dropdown */}
                {dropdownOpen && form.clienteSearch.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-surface-700 border border-ui-border rounded-xl shadow-2xl overflow-hidden">
                    {clientesFiltrados.length === 0 ? (
                      <p className="px-3 py-3 text-xs text-gray-600 text-center">Nenhum cliente encontrado</p>
                    ) : clientesFiltrados.slice(0, 6).map(c => (
                      <button
                        key={c.id}
                        onMouseDown={() => { selecionarCliente(c.id, c.nome); setDropdown(false) }}
                        className="w-full text-left px-3 py-2.5 hover:bg-surface-600 border-b border-ui-border last:border-0 transition-colors"
                      >
                        <p className="text-sm font-medium text-ui-text">{c.nome}</p>
                        <p className="text-[12px] text-gray-500 mt-0.5">{[c.telefone, c.cpf].filter(Boolean).join(' · ')}</p>
                      </button>
                    ))}
                  </div>
                )}

                {form.clienteId
                  ? <p className="mt-1 text-[11px] text-emerald-400 flex items-center gap-1"><Check size={11} /> Cliente confirmado</p>
                  : form.clienteSearch && <p className="mt-1 text-[11px] text-gray-600">Digite para buscar ou clique em um resultado</p>
                }
              </div>

              {/* Veículo */}
              <FieldWrap>
                <Label>Veículo</Label>
                <select
                  aria-label="Veículo"
                  value={form.veiculoId}
                  onChange={e => setForm(f => ({ ...f, veiculoId: e.target.value }))}
                  disabled={!form.clienteId}
                  className={`${selectCls} disabled:opacity-40 disabled:cursor-not-allowed`}
                >
                  <option className="bg-surface-700 text-ui-text" value="">
                    {form.clienteId
                      ? veiculosDoCliente.length === 0 ? 'Sem veículos cadastrados' : 'Selecionar veículo'
                      : 'Selecione o cliente primeiro'}
                  </option>
                  {veiculosDoCliente.map(v => (
                    <option className="bg-surface-700 text-ui-text" key={v.id} value={v.id}>
                      {[nomeCompletoCarro(v), v.placa].filter(Boolean).join(' · ')}
                    </option>
                  ))}
                </select>
              </FieldWrap>

              {/* Criar cliente novo inline */}
              {!form.clienteId && (
                <div className="sm:col-span-2">
                  {!criandoCliente ? (
                    <button
                      type="button"
                      onClick={() => setCriandoCliente(true)}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-ui-border text-gray-500 hover:border-accent/40 hover:text-accent hover:bg-accent/5 transition-all text-sm font-medium"
                    >
                      <Plus size={14} /> Cadastrar cliente novo
                    </button>
                  ) : (
                    <div className="space-y-3 p-4 bg-surface-700 rounded-xl border border-ui-border">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-ui-text">Novo cliente</p>
                        <button type="button" onClick={() => setCriandoCliente(false)} className="text-gray-500 hover:text-ui-text"><X size={13} /></button>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label required>Nome</Label>
                          <input value={novoCli.nome} onChange={e => setNovoCli(p => ({ ...p, nome: e.target.value }))} placeholder="Nome completo" className={inputCls} />
                        </div>
                        <div>
                          <Label required>Telefone</Label>
                          <input value={novoCli.telefone} onChange={e => setNovoCli(p => ({ ...p, telefone: e.target.value }))} placeholder="(11) 99999-0000" className={inputCls} />
                        </div>
                      </div>
                      <div className="pt-1 border-t border-ui-border">
                        <p className="text-[13px] font-semibold text-gray-500 mb-2">Veículo (opcional)</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <Label>Placa</Label>
                            <input value={novoCli.placa} onChange={e => setNovoCli(p => ({ ...p, placa: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,8) }))} placeholder="ABC1D23" className={`${inputCls} font-mono tracking-widest`} />
                          </div>
                          <div>
                            <Label>Ano</Label>
                            <input type="number" placeholder="Ex.: 2021" value={novoCli.ano || ''} onChange={e => setNovoCli(p => ({ ...p, ano: +e.target.value }))} min={1990} max={new Date().getFullYear()+1} className={inputCls} />
                          </div>
                          <div>
                            <Label>Marca</Label>
                            <input value={novoCli.marca} onChange={e => setNovoCli(p => ({ ...p, marca: e.target.value }))} placeholder="Ex: Toyota" className={inputCls} />
                          </div>
                          <div>
                            <Label>Modelo</Label>
                            <input value={novoCli.modelo} onChange={e => setNovoCli(p => ({ ...p, modelo: e.target.value }))} placeholder="Ex: Corolla" className={inputCls} />
                          </div>
                        </div>
                        <div className="mt-3">
                          <Label>Cor</Label>
                          <SeletorCorVeiculo valor={novoCli.cor} onChange={cor => setNovoCli(p => ({ ...p, cor }))} inputCls={inputCls} />
                        </div>
                      </div>
                      <ActionButton onClick={onCriarClienteInline} className="w-full">
                        <Check size={14} /> Cadastrar e selecionar
                      </ActionButton>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* ── Seção 2: Serviços ── */}
          <section className="space-y-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <Wrench size={12} /> Serviços<span className="text-accent">*</span>
            </p>

            {/* Loja sem nenhum serviço: antes a lista ficava vazia e a OS não salvava */}
            {servicos.length === 0 && (
              <div className="p-4 rounded-xl border border-dashed border-ui-border space-y-3">
                <div>
                  <p className="text-sm font-semibold text-ui-text">Sua loja ainda não tem serviços cadastrados</p>
                  <p className="text-xs text-gray-500 mt-0.5">Marque os que você faz e depois escolha o desta OS. O que você já preencheu continua aqui.</p>
                </div>
                <EscolherServicos />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {servicos.map(s => {
                const selObj = form.servicosSel.find(x => x.servicoId === s.id)
                const sel = !!selObj
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between gap-2 p-3 rounded-xl border transition-all ${
                      sel ? 'border-accent/60 bg-accent/8 ring-1 ring-accent/20' : 'border-ui-border bg-surface-700 hover:border-gray-500'
                    }`}
                  >
                    <button type="button" onClick={() => toggleServico(s.id)} className="flex items-center gap-2.5 min-w-0 flex-1 text-left">
                      <span className={`w-5 h-5 rounded-md border flex items-center justify-center transition-all shrink-0 ${sel ? 'bg-accent border-accent' : 'border-gray-600'}`}>
                        {sel && <Check size={12} className="text-white" />}
                      </span>
                      <span className="text-sm font-medium text-ui-text truncate">{s.nome}</span>
                    </button>
                    {sel && (
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[12px] text-gray-500">R$</span>
                        <input
                          type="number" min={0} step={10}
                          value={selObj!.valor || ''}
                          onChange={e => setValorServico(s.id, parseFloat(e.target.value) || 0)}
                          placeholder="0"
                          className="w-24 bg-surface-600 border border-ui-border rounded-lg px-2 py-1.5 text-sm text-right text-ui-text focus:border-accent/50 outline-none"
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>

          {/* ── Seção 3: Pagamento e Instalador ── */}
          <section className="space-y-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <DollarSign size={12} /> Financeiro &amp; Logística
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FieldWrap>
                <Label>Forma de Pagamento</Label>
                <select
                  aria-label="Forma de pagamento"
                  value={form.formaPagamento}
                  onChange={e => setForm(f => ({ ...f, formaPagamento: e.target.value }))}
                  className={selectCls}
                >
                  {FORMAS_PAGAMENTO.map(fp => <option className="bg-surface-700 text-ui-text" key={fp}>{fp}</option>)}
                </select>
              </FieldWrap>

              <FieldWrap>
                <Label>Instalador</Label>
                <select
                  aria-label="Instalador"
                  value={form.instaladorId}
                  onChange={e => handleInstaladorChange(e.target.value)}
                  className={selectCls}
                >
                  <option className="bg-surface-700 text-ui-text" value="">— Selecionar —</option>
                  {instaladores.filter(i => i.ativo).map(i => (
                    <option className="bg-surface-700 text-ui-text" key={i.id} value={i.id}>{i.nome}</option>
                  ))}
                </select>
              </FieldWrap>
            </div>

            <FieldWrap>
              <Label>Entrega prevista (opcional)</Label>
              <DateField
                value={form.dataSaidaPrevista}
                onChange={(iso) => setForm(f => ({ ...f, dataSaidaPrevista: iso }))}
              />
            </FieldWrap>

            {/* Comissão toggle */}
            <div className="p-3.5 bg-surface-700 rounded-xl border border-ui-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-ui-text">Comissão do Instalador</p>
                  {form.comissaoAtiva
                    ? <p className="text-[11px] text-gray-500 mt-0.5">Valor calculado: <span className="text-ui-text font-semibold">{fmt(comissaoValor)}</span></p>
                    : <p className="text-[11px] text-gray-600 mt-0.5">Desativada — sem comissão nesta OS</p>
                  }
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.comissaoAtiva}
                  aria-label="Comissão"
                  onClick={() => setForm(f => ({ ...f, comissaoAtiva: !f.comissaoAtiva }))}
                  className={`relative rounded-full transition-colors ${form.comissaoAtiva ? 'bg-accent' : 'bg-surface-500'}`}
                  style={{ height: 22, width: 40 }}
                >
                  <span
                    className="absolute top-0.5 left-0.5 bg-white rounded-full shadow transition-transform"
                    style={{ width: 18, height: 18, transform: form.comissaoAtiva ? 'translateX(18px)' : 'translateX(0)' }}
                  />
                </button>
              </div>

              {form.comissaoAtiva && (
                <div className="space-y-2.5 pt-1 border-t border-ui-border">
                  <div className="flex gap-2">
                    {(['percentual', 'fixo'] as const).map(tipo => (
                      <button
                        key={tipo}
                        type="button"
                        onClick={() => setForm(f => ({ ...f, comissaoTipo: tipo }))}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                          form.comissaoTipo === tipo
                            ? 'bg-accent/10 border-accent/40 text-accent'
                            : 'bg-surface-600 border-ui-border text-gray-500 hover:text-ui-text'
                        }`}
                      >
                        {tipo === 'percentual' ? 'Percentual (%)' : 'Valor Fixo (R$)'}
                      </button>
                    ))}
                  </div>

                  {form.comissaoTipo === 'percentual' ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={form.comissaoPerc}
                        onChange={e => setForm(f => ({ ...f, comissaoPerc: +e.target.value }))}
                        className="w-20 bg-surface-600 border border-ui-border rounded-lg px-3 py-1.5 text-sm text-ui-text text-center focus:border-accent/50 outline-none"
                      />
                      <span className="text-sm text-gray-500">% sobre {fmt(valorTotalNova)}</span>
                      <span className="ml-auto text-sm font-bold text-ui-text">{fmt(comissaoValor)}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-500">R$</span>
                      <input
                        type="number"
                        min={0}
                        step={10}
                        value={form.comissaoFixo}
                        onChange={e => setForm(f => ({ ...f, comissaoFixo: +e.target.value }))}
                        className="w-28 bg-surface-600 border border-ui-border rounded-lg px-3 py-1.5 text-sm text-ui-text focus:border-accent/50 outline-none"
                      />
                      <span className="text-[11px] text-gray-600">valor fixo independente do total</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* ── Seção 4: Observações ── */}
          <section className="space-y-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              <MessageSquare size={12} /> Observações
            </p>
            <textarea
              value={form.observacoes}
              onChange={e => setForm(f => ({ ...f, observacoes: e.target.value }))}
              placeholder="Instruções especiais, cuidados com o veículo, solicitações do cliente..."
              rows={3}
              className="w-full bg-surface-700 border border-ui-border rounded-xl px-3 py-2.5 text-sm text-ui-text placeholder-gray-500 focus:border-accent/50 outline-none resize-none"
            />
          </section>
        </div>

        {/* Footer fixo: total + botões */}
        <div className="pt-5 mt-5 border-t border-ui-border space-y-3">
          <div className="flex items-center justify-between p-3 bg-surface-700 rounded-xl border border-ui-border">
            <Label>Valor Total da OS</Label>
            <span className="text-lg font-bold text-ui-text">{fmt(valorTotalNova)}</span>
          </div>
          <div className="flex items-center justify-end gap-3">
            <Button variant="secondary" onClick={() => { setNovaOSOpen(false); resetForm() }}>
              Cancelar
            </Button>
            <ActionButton onClick={onSalvar}>
              <Check size={15} /> Salvar OS
            </ActionButton>
          </div>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════
          MODAL: OS (unificado — mesmo componente usado no Pátio)
      ════════════════════════════════════════════════════════ */}
      <OSModal
        os={osAberta}
        cliente={osAberta ? getCliente(osAberta.clienteId) : null}
        veiculo={osAberta ? getVeiculo(osAberta.veiculoId) ?? null : null}
        instaladores={instaladores}
        onClose={() => setOsAberta(null)}
        onConfirmarConcluir={abrirConcluir}
        onExcluir={pode('excluir') ? excluirOS : undefined}
      />

      <ConcluirOSModal
        os={concluirOSData}
        onClose={() => setConcluirOSData(null)}
      />

      {/* ════════════════════════════════════════════════════════
          MODAL: CONFIRMAR DELETE
      ════════════════════════════════════════════════════════ */}
      <Modal isOpen={!!confirmarDelete} onClose={() => setConfirmarDelete(null)} title="Confirmar exclusão" size="sm">
        <p className="text-sm text-gray-400 mb-5">Esta ação é irreversível. Deseja excluir esta OS?</p>
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" onClick={() => setConfirmarDelete(null)}>Cancelar</Button>
          <Button variant="danger" onClick={handleDelete}><Trash2 size={14} />Excluir</Button>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════════
          MODAL: VINCULAR AGENDAMENTO
      ════════════════════════════════════════════════════════ */}
      <Modal
        isOpen={!!agendamentoSugerido}
        onClose={() => setAgendamentoSugerido(null)}
        title="Agendamento encontrado"
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-300">
            Existe um agendamento para este veículo/cliente hoje:
          </p>
          {agendamentoSugerido && (
            <div className="flex items-center gap-3 p-3.5 bg-surface-700 rounded-xl border border-ui-border">
              <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center shrink-0">
                <Link size={16} className="text-accent" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ui-text">
                  Box {agendamentoSugerido.box} &mdash; {agendamentoSugerido.horario}
                </p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Agendado para hoje
                </p>
              </div>
            </div>
          )}
          <p className="text-xs text-gray-500">
            Deseja vincular esta OS ao agendamento? O box será definido conforme o agendamento.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              onClick={async () => { if (await confirmarVincularAgendamento()) setNovaOSOpen(false) }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm bg-accent text-white hover:bg-accent/90 transition-colors"
            >
              <Link size={15} /> Sim, vincular ao agendamento
            </button>
            <button
              onClick={async () => { if (await recusarVincularAgendamento()) setNovaOSOpen(false) }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium text-sm border border-ui-border text-gray-400 hover:text-ui-text hover:border-gray-600 transition-colors"
            >
              <Link2Off size={14} /> Não, criar OS sem vínculo
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
