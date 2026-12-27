import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useDraftState } from './useDraftState'
import { usePersistedViewState, umDe } from './usePersistedViewState'
import { todayLocal } from '../lib/dateUtils'
import { isOSAtrasada, isOSEmAberto, STATUS_OS_LABEL } from '../lib/osStatus'
import { casa, casaTelefone } from '../lib/busca'
import { precosSugeridos } from '../lib/sugestoes'
import { nomeCompletoCarro } from '../lib/carro'
import { CORES_VEICULO } from '../lib/coresVeiculo'
import type { OrcamentoParaOS } from '../lib/orcamento'
import { vincularOSAoOrcamento } from './useOrcamentosSupabase'
import type { StatusOS, BadgeVariant, OrdemServico, Agendamento } from '../types'
import { erroAoGravar } from '../lib/avisos'

// ── Constants ──────────────────────────────────────────────────────
export const statusConfig: Record<StatusOS, { label: string; variant: BadgeVariant }> = {
  checkin:              { label: STATUS_OS_LABEL.checkin,              variant: 'default' },
  em_andamento:         { label: STATUS_OS_LABEL.em_andamento,         variant: 'warning' },
  aguardando_material:  { label: STATUS_OS_LABEL.aguardando_material,  variant: 'info'    },
  aguardando_aprovacao: { label: STATUS_OS_LABEL.aguardando_aprovacao, variant: 'purple'  },
  concluido:            { label: 'Concluído',         variant: 'success' },
  cancelado:            { label: 'Cancelado',         variant: 'danger'  },
}

const STATUS_ORDER: StatusOS[] = [
  'checkin', 'em_andamento', 'aguardando_material', 'aguardando_aprovacao', 'concluido', 'cancelado',
]

export const FORMAS_PAGAMENTO = [
  'PIX', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito', 'Parcelado',
]

/** Mesma lista da escolha de cor (src/lib/coresVeiculo.ts), mantida com este nome por compatibilidade. */
export const CORES_VEICULO_OS = CORES_VEICULO

export { reaisInteiro as fmt } from '../lib/dinheiro'

export const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('pt-BR')

// ── Types ──────────────────────────────────────────────────────────
export type FiltroStatus = StatusOS | 'todos' | 'abertos' | 'atrasadas' | 'concluidas_hoje' | 'a_receber'

/** Filtros que não são um status da OS (chegam pelos cartões do Início). */
export const FILTRO_ESPECIAL_LABEL: Partial<Record<FiltroStatus, string>> = {
  abertos:         'Em aberto',
  atrasadas:       'Atrasadas',
  concluidas_hoje: 'Concluídas hoje',
  a_receber:       'A receber',
}

export interface ServicoSelecionado { servicoId: string; valor: number }

export interface FormState {
  clienteSearch:     string
  clienteId:         string
  veiculoId:         string
  servicosSel:       ServicoSelecionado[]
  formaPagamento:    string
  instaladorId:      string
  box:               number
  comissaoAtiva:     boolean
  comissaoTipo:      'percentual' | 'fixo'
  comissaoPerc:      number
  comissaoFixo:      number
  observacoes:       string
  dataSaidaPrevista: string
  /** Preenchido automaticamente quando o usuário vincula a OS a um agendamento existente. */
  agendamentoId?:    string
  /** OS aberta a partir de um orçamento aprovado: ao salvar, o orçamento fica marcado com o número da OS. */
  orcamentoId?:      string
}

const blankForm: FormState = {
  clienteSearch: '',
  clienteId: '',
  veiculoId: '',
  servicosSel: [],
  formaPagamento: 'PIX',
  instaladorId: '',
  // 0 = sem box definido. O campo não existe na tela: com 1 fixo, toda OS nova avisava "Box 1 em uso".
  box: 0,
  comissaoAtiva: false,
  comissaoTipo: 'percentual',
  comissaoPerc: 12,
  comissaoFixo: 0,
  observacoes: '',
  dataSaidaPrevista: '',
}

// ── Hook ───────────────────────────────────────────────────────────
export function useOrdemServico() {
  const {
    ordens, clientes, veiculos, servicos, instaladores, agendamentos,
    adicionarOSSequencial, deletarOS, cancelarOS,
    adicionarClienteSequencial, adicionarVeiculoSequencial, registrarPagamentoOS,
  } = useApp()
  const location = useLocation()
  const navigate = useNavigate()

  // ── Filters ───────────────────────────────────────────────────
  const [search, setSearch] = usePersistedViewState('ordens', 'search', '', v => typeof v === 'string')
  const [statusFilter, setStatusFilter] = usePersistedViewState<FiltroStatus>(
    'ordens', 'statusFilter', 'todos', umDe('todos', ...Object.keys(FILTRO_ESPECIAL_LABEL), ...STATUS_ORDER),
  )

  // ── OS aberta no OSModal ────────────────────────────────────────
  const [osAberta, setOsAberta] = useState<OrdemServico | null>(null)

  // Mantém osAberta sincronizada com o estado central (evita snapshot desatualizado
  // após ações como Aprovar/Cancelar/Registrar pagamento feitas dentro do próprio modal).
  useEffect(() => {
    setOsAberta(prev => {
      if (!prev) return prev
      const updated = ordens.find(o => o.id === prev.id)
      return updated ?? prev
    })
  }, [ordens])

  // ── Delete confirm ────────────────────────────────────────────
  const [confirmarDelete, setConfirmarDelete] = useState<string | null>(null)

  // ── Concluir OS ───────────────────────────────────────────────
  const [concluirOSData, setConcluirOSData] = useState<OrdemServico | null>(null)

  // ── New OS form ───────────────────────────────────────────────
  const [form, setForm, clearFormDraft]     = useDraftState<FormState>('wrapos_draft_os_nova_form', blankForm)
  const [criandoCliente, setCriandoCliente] = useState(false)
  const [novoCli, setNovoCli]               = useState({
    nome: '', telefone: '',
    marca: '', modelo: '', ano: 0, cor: '', placa: '',
  })

  // ── Agendamento sugerido (vinculação OS ↔ Agendamento) ───────────
  /**
   * Quando o usuário tenta salvar uma Nova OS e existe um agendamento
   * no mesmo dia para o mesmo cliente ou veículo, guardamos aqui para
   * perguntar se ele quer vincular antes de salvar.
   */
  const [agendamentoSugerido, setAgendamentoSugerido] = useState<Agendamento | null>(null)

  // ── Atalho vindo de outra tela: abre uma OS ou já chega filtrado ──
  // location.key muda a cada navegação: funciona também com a tela de OS já
  // aberta (ex.: Ctrl+K). A OS pedida espera a lista carregar pra abrir.
  const [osPedidaId, setOsPedidaId] = useState<string | null>(null)
  useEffect(() => {
    const state = location.state as { openOSId?: string; statusFilter?: FiltroStatus } | null
    if (!state?.openOSId && !state?.statusFilter) return
    if (state.openOSId) setOsPedidaId(state.openOSId)
    if (state.statusFilter) { setStatusFilter(state.statusFilter); setSearch('') }
    // Consome o atalho: sem isso, recarregar a página abriria a OS de novo.
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])
  useEffect(() => {
    if (!osPedidaId) return
    const os = ordens.find(o => o.id === osPedidaId)
    if (os) { setOsAberta(os); setOsPedidaId(null) }
  }, [osPedidaId, ordens])

  // ── Lookup helpers ────────────────────────────────────────────
  const clienteNome  = (id: string) => clientes.find(c => c.id === id)?.nome ?? '—'
  const instNome     = (id: string) => instaladores.find(i => i.id === id)?.nome ?? '—'
  const getCliente   = (id: string) => clientes.find(c => c.id === id) ?? null
  const getVeiculo   = (id: string) => veiculos.find(v => v.id === id)
  const veiculoLabel = (id: string) => {
    const v = getVeiculo(id)
    return nomeCompletoCarro(v) || '—'
  }

  // ── Filtered list + counts ────────────────────────────────────
  const hoje = todayLocal()
  const filtered = ordens
    .filter(os => {
      const v    = getVeiculo(os.veiculoId)
      const cli  = getCliente(os.clienteId)
      const matchQ = casa(search, cli?.nome, v?.placa, v?.marca, v?.modelo, os.numero, ...os.servicos.map(s => s.nome))
        || (!!cli && casaTelefone(search, cli.telefone))
      const matchS = statusFilter === 'todos'
        ? true
        : statusFilter === 'abertos'
          ? isOSEmAberto(os)
          : statusFilter === 'atrasadas'
            ? isOSAtrasada(os)
            : statusFilter === 'concluidas_hoje'
              ? os.status === 'concluido' && os.dataFinalizacao === hoje
              : statusFilter === 'a_receber'
                ? os.status === 'concluido' && os.statusPagamento === 'a_receber'
                : os.status === statusFilter
      return matchQ && matchS
    })
    .sort((a, b) => {
      const ar = (o: typeof a) => o.status === 'concluido' && o.statusPagamento === 'a_receber' ? 1 : 0
      if (ar(a) !== ar(b)) return ar(b) - ar(a)
      return b.numero - a.numero
    })

  const counts = STATUS_ORDER.reduce((acc, s) => {
    acc[s] = ordens.filter(o => o.status === s).length
    return acc
  }, {} as Record<StatusOS, number>)

  const emAberto = ordens.filter(isOSEmAberto).length
  const aReceber = ordens.filter(o => o.status === 'concluido' && o.statusPagamento === 'a_receber').length
  const atrasadas = ordens.filter(o => isOSAtrasada(o)).length

  // ── New OS form derived values ────────────────────────────────
  // clientes inativos não aparecem na busca (silenciosamente, sem aviso)
  // acha também pela placa e pelo carro ("jetta marina")
  const clientesFiltrados = clientes.filter(c =>
    (c.status ?? 'ativo') === 'ativo' && (
      casa(form.clienteSearch, c.nome, c.cpf, ...veiculos.filter(v => v.clienteId === c.id).flatMap(v => [v.placa, v.marca, v.modelo])) ||
      casaTelefone(form.clienteSearch, c.telefone)
    ),
  )
  const veiculosDoCliente = veiculos.filter(v => v.clienteId === form.clienteId)

  const valorTotalNova = form.servicosSel.reduce((sum, s) => sum + (s.valor || 0), 0)

  const comissaoValor = form.comissaoAtiva
    ? form.comissaoTipo === 'percentual'
      ? +(valorTotalNova * form.comissaoPerc / 100).toFixed(2)
      : form.comissaoFixo
    : 0


  // ── Form actions ──────────────────────────────────────────────
  const resetForm = () => {
    setForm({ ...blankForm, servicosSel: [] })
    clearFormDraft()
    setCriandoCliente(false)
    setNovoCli({ nome: '', telefone: '', marca: '', modelo: '', ano: 0, cor: '', placa: '' })
  }

  /** Nova OS já preenchida com o orçamento que o cliente aprovou (tela de Orçamentos → "Abrir OS"). */
  const prefillDoOrcamento = (p: OrcamentoParaOS) => {
    setForm({
      ...blankForm,
      clienteId:     p.clienteId,
      clienteSearch: p.clienteNome,
      veiculoId:     p.veiculoId ?? '',
      servicosSel:   p.servicosSel,
      observacoes:   p.observacoes,
      orcamentoId:   p.orcamentoId,
    })
  }

  const selecionarCliente = (id: string, nome: string) => {
    // Um carro só: já vem escolhido
    const dele = veiculos.filter(v => v.clienteId === id)
    setForm(f => ({ ...f, clienteId: id, clienteSearch: nome, veiculoId: dele.length === 1 ? dele[0].id : '' }))
  }

  // Cliente → veículo precisam ser criados em sequência estrita e awaited:
  // veículo referencia clienteId via FK composta (lojaId, id) — ver mesmo
  // motivo em CheckinRapido.tsx (bug de FK order corrigido em 2026-07-07).
  const handleCriarClienteInline = async (): Promise<boolean> => {
    if (!novoCli.nome.trim())     { toast.error('Informe o nome do cliente.'); return false }
    if (!novoCli.telefone.trim()) { toast.error('Informe o telefone.');        return false }

    const telNormalizado = novoCli.telefone.replace(/\D/g, '')
    const jaExiste = clientes.some(c => c.telefone.replace(/\D/g, '') === telNormalizado)
    if (jaExiste && !window.confirm(`Já existe um cliente com o telefone "${novoCli.telefone.trim()}". Criar mesmo assim?`)) {
      return false
    }

    let clienteId: string
    try {
      clienteId = await adicionarClienteSequencial({
        nome:          novoCli.nome.trim(),
        telefone:      novoCli.telefone.trim(),
        email:         '', cpf: '',
        comoConheceu:  'Cadastro via OS',
        dataCadastro:  todayLocal(),
        totalGasto:    0,
      })
    } catch {
      erroAoGravar('Não foi possível criar o cliente. Tente novamente.')
      return false
    }

    let veiculoId = ''
    if (novoCli.placa.trim() || novoCli.marca.trim() || novoCli.modelo.trim()) {
      const limpa    = novoCli.placa.toUpperCase().replace(/[^A-Z0-9]/g, '')
      const placaFmt = limpa.length === 7 ? `${limpa.slice(0, 3)}-${limpa.slice(3)}` : novoCli.placa.trim()
      try {
        veiculoId = await adicionarVeiculoSequencial({
          clienteId,
          marca:  novoCli.marca.trim(),
          modelo: novoCli.modelo.trim(),
          ano:    novoCli.ano,
          cor:    novoCli.cor.trim(),
          placa:  placaFmt,
        })
      } catch {
        erroAoGravar('Não foi possível criar o veículo. Tente novamente.')
        return false
      }
    }

    setForm(f => ({ ...f, clienteId, clienteSearch: novoCli.nome.trim(), veiculoId }))
    setCriandoCliente(false)
    setNovoCli({ nome: '', telefone: '', marca: '', modelo: '', ano: 0, cor: '', placa: '' })
    toast.success('Cliente cadastrado e selecionado!')
    return true
  }

  /** Preço da tabela ou o que esse carro pagou da última vez; sem nenhum dos dois, fica pra digitar. */
  const precoInicial = (id: string, veiculoId: string): number => {
    const s = servicos.find(x => x.id === id)
    const p = s && precosSugeridos(ordens, s, veiculoId || undefined)[0]
    return p && p.origem !== 'costume' ? p.valor : 0
  }

  const toggleServico = (id: string) =>
    setForm(f => ({
      ...f,
      servicosSel: f.servicosSel.some(s => s.servicoId === id)
        ? f.servicosSel.filter(s => s.servicoId !== id)
        : [...f.servicosSel, { servicoId: id, valor: precoInicial(id, f.veiculoId) }],
    }))

  const setValorServico = (id: string, valor: number) =>
    setForm(f => ({ ...f, servicosSel: f.servicosSel.map(s => s.servicoId === id ? { ...s, valor } : s) }))

  const handleInstaladorChange = (id: string) => {
    const padrao = instaladores.find(i => i.id === id)?.comissaoPadrao ?? 12
    setForm(f => ({ ...f, instaladorId: id, comissaoPerc: padrao }))
  }

  // ── Save new OS ───────────────────────────────────────────────

  /** Núcleo de persistência — chamado tanto pelo fluxo direto quanto após confirmação de vínculo. */
  const _persistirOS = async (agendamentoId?: string, boxOverride?: number): Promise<boolean> => {
    try {
      const servicosMapeados = form.servicosSel.map(sel => {
        const s = servicos.find(x => x.id === sel.servicoId)
        if (!s) {
          throw new Error(`O serviço selecionado (ID: ${sel.servicoId}) não foi encontrado na base de dados.`)
        }
        return { servicoId: sel.servicoId, nome: s.nome, preco: sel.valor }
      })

      const numero = await adicionarOSSequencial({
        clienteId:         form.clienteId,
        veiculoId:         form.veiculoId,
        servicos:          servicosMapeados,
        valorTotal:        valorTotalNova,
        formaPagamento:    form.formaPagamento,
        instaladorId:      form.instaladorId,
        box:               boxOverride ?? form.box,
        comissao:          comissaoValor,
        observacoes:       form.observacoes,
        dataSaidaPrevista: form.dataSaidaPrevista || undefined,
        status:            'aguardando_aprovacao',
        agendamentoId,
      })
      if (form.orcamentoId) {
        void vincularOSAoOrcamento(sessionStorage.getItem('wrapos_perfil_ativo') ?? '', form.orcamentoId, numero)
      }
      return true
    } catch (err: any) {
      erroAoGravar(err.message || 'Erro ao salvar a OS.')
      console.error(err)
      return false
    }
  }

  /** Verifica conflito de box: já existe outra OS ativa hoje no mesmo box? */
  const _checarConflitoBox = (): boolean => {
    if (!form.box) return false
    const hoje = todayLocal()
    const conflito = ordens.some(o =>
      o.id !== undefined &&           // garante que não compara consigo mesma (nova OS não tem id ainda)
      o.box === form.box &&
      o.dataCriacao === hoje &&
      o.status !== 'cancelado' &&
      o.status !== 'concluido'
    )
    return conflito
  }

  const handleSalvar = async (): Promise<boolean> => {
    if (!form.clienteId)                           { toast.error('Selecione um cliente.');                   return false }
    if (form.servicosSel.length === 0)             { toast.error('Selecione ao menos um serviço.');          return false }
    if (!form.servicosSel.some(s => s.valor > 0)) { toast.error('Informe o valor de ao menos um serviço.'); return false }

    // ── 1. Verificar se há agendamento para este cliente/veículo hoje ──
    const hoje = todayLocal()
    const agMatchado = agendamentos.find(ag => {
      // Só considera agendamentos do dia atual sem OS vinculada ainda
      if (ag.data !== hoje) return false
      const jaTemOS = ordens.some(o => o.agendamentoId === ag.id)
      if (jaTemOS) return false
      // Verifica match por cliente ou veículo
      const mesmoCliente = ag.clienteId === form.clienteId
      const mesmoVeiculo = form.veiculoId ? ag.veiculoId === form.veiculoId : false
      return mesmoCliente || mesmoVeiculo
    })

    if (agMatchado) {
      // Guarda o agendamento encontrado e deixa a página perguntar ao usuário
      setAgendamentoSugerido(agMatchado)
      return false // impede o fechamento do modal até o usuário decidir
    }

    // ── 2. Verificar conflito de box (aviso não-bloqueante) ──────────
    if (_checarConflitoBox()) {
      toast.warning(`Box ${form.box} já está em uso hoje por outra OS ativa.`)
    }

    const salvo = await _persistirOS()
    if (!salvo) return false
    toast.success('OS criada com sucesso!')
    resetForm()
    return true
  }

  /** Chamado quando o usuário confirma que quer vincular ao agendamento sugerido. */
  const confirmarVincularAgendamento = async (): Promise<boolean> => {
    if (!agendamentoSugerido) return false

    const boxAg = agendamentoSugerido.box

    // Verifica conflito de box com o box do agendamento (aviso não-bloqueante)
    const hoje = todayLocal()
    const conflitoBoxAg = ordens.some(o =>
      o.box === boxAg &&
      o.dataCriacao === hoje &&
      o.status !== 'cancelado' &&
      o.status !== 'concluido'
    )
    if (conflitoBoxAg) {
      toast.warning(`Box ${boxAg} (do agendamento) já está em uso hoje por outra OS ativa.`)
    }

    // Passa o box do agendamento diretamente (evita problema de state assíncrono)
    const salvo = await _persistirOS(agendamentoSugerido.id, boxAg)
    if (!salvo) return false
    toast.success('OS criada e vinculada ao agendamento!')
    setAgendamentoSugerido(null)
    resetForm()
    return true
  }

  /** Chamado quando o usuário recusa a vinculação e quer salvar a OS sem agendamento. */
  const recusarVincularAgendamento = async (): Promise<boolean> => {
    setAgendamentoSugerido(null)

    // Verifica conflito de box (aviso não-bloqueante)
    if (_checarConflitoBox()) {
      toast.warning(`Box ${form.box} já está em uso hoje por outra OS ativa.`)
    }

    const salvo = await _persistirOS()
    if (!salvo) return false
    toast.success('OS criada com sucesso!')
    resetForm()
    return true
  }

  // ── Status / lifecycle handlers ───────────────────────────────
  const handleDelete = () => {
    if (!confirmarDelete) return
    deletarOS(confirmarDelete)
    toast('OS removida.')
    if (osAberta?.id === confirmarDelete) setOsAberta(null)
    setConfirmarDelete(null)
  }

  /** Exclusão via OSModal, que já tem sua própria confirmação inline. */
  const excluirOS = (id: string) => {
    deletarOS(id)
    toast('OS removida.')
  }

  const handleCancelarOS = (id: string) => {
    cancelarOS(id)
    toast.success('OS cancelada.')
  }

  const handleRegistrarPagamento = (id: string) => {
    registrarPagamentoOS(id)
    toast.success('Pagamento registrado! Receita lançada no Financeiro.')
  }

  const abrirConcluir = (osId: string) => {
    const os = ordens.find(o => o.id === osId) ?? null
    setOsAberta(null)
    setConcluirOSData(os)
  }

  return {
    // context data for JSX selects
    servicos, instaladores,

    // filters
    search, setSearch,
    statusFilter, setStatusFilter,

    // list
    filtered, counts, emAberto, aReceber, atrasadas,

    // OS aberta no OSModal
    osAberta, setOsAberta,

    // delete
    confirmarDelete, setConfirmarDelete, handleDelete, excluirOS,

    // conclude OS
    concluirOSData, setConcluirOSData,
    abrirConcluir,

    // new OS form
    form, setForm,
    criandoCliente, setCriandoCliente,
    novoCli, setNovoCli,
    clientesFiltrados, veiculosDoCliente,
    valorTotalNova, comissaoValor,
    resetForm, selecionarCliente, handleCriarClienteInline, prefillDoOrcamento,
    toggleServico, setValorServico,
    handleInstaladorChange, handleSalvar,

    // agendamento linking
    agendamentoSugerido, setAgendamentoSugerido,
    confirmarVincularAgendamento, recusarVincularAgendamento,

    // status/lifecycle
    handleCancelarOS, handleRegistrarPagamento,

    // lookup helpers
    clienteNome, instNome, getCliente, getVeiculo, veiculoLabel,
  }
}
