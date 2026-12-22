import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useDraftState } from './useDraftState'
import { useHoje } from './useHoje'
import { usePersistedViewState, umDe, recordDeBooleans } from './usePersistedViewState'
import { getOSVinculada, getStatusEfetivo, type StatusEfetivoAgendamento } from '../lib/agendamentoStatus'
import { todayLocal } from '../lib/dateUtils'
import { blankVeiculoForm, type VeiculoFormData } from '../components/VeiculoInlineForm'
import type { Agendamento, BadgeVariant, Cliente } from '../types'

// ── Module-level constants ────────────────────────────────────────
export const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

/** Status "espelhado" exibido na UI — ver src/lib/agendamentoStatus.ts. */
export const statusEfetivoConfig: Record<StatusEfetivoAgendamento, { label: string; variant: BadgeVariant }> = {
  agendado:     { label: 'Agendado',      variant: 'info'    },
  em_andamento: { label: 'Em andamento',  variant: 'warning' },
  concluido:    { label: 'Concluído',     variant: 'success' },
  os_cancelada: { label: 'OS cancelada',  variant: 'danger'  },
}

// ── Calendar grid config ───────────────────────────────────────────
export const HOUR_START = 8
export const HOUR_END   = 19  // exclusivo — grade visível vai até 18:00
export const PX_PER_HOUR = 72

export interface TipoServicoConfig {
  key:   string
  label: string
  cor:   string
}

export const TIPOS_SERVICO: TipoServicoConfig[] = [
  { key: 'envelopamento', label: 'Envelopamento', cor: 'var(--wrap-accent)' },
  { key: 'ppf',           label: 'PPF',           cor: '#3b82f6' },
  { key: 'polimento',     label: 'Polimento',     cor: '#a855f7' },
  { key: 'pelicula',      label: 'Película',      cor: '#f59e0b' },
  { key: 'detalhamento',  label: 'Detalhamento',  cor: '#22c55e' },
]

function inferTipoServico(nomeServico: string): TipoServicoConfig {
  const n = nomeServico.toLowerCase()
  if (n.includes('ppf')) return TIPOS_SERVICO[1]
  if (n.includes('poli')) return TIPOS_SERVICO[2]
  if (n.includes('insulfilm') || n.includes('pelic') || n.includes('película')) return TIPOS_SERVICO[3]
  if (n.includes('higien') || n.includes('detalh')) return TIPOS_SERVICO[4]
  return TIPOS_SERVICO[0]
}

export const STATUS_FILTROS: { key: StatusEfetivoAgendamento; label: string; cor: string }[] = [
  { key: 'agendado',     label: 'Agendado',     cor: '#9ca3af' },
  { key: 'em_andamento', label: 'Em andamento', cor: '#ff6b35' },
  { key: 'concluido',    label: 'Concluído',    cor: '#34d399' },
  { key: 'os_cancelada', label: 'OS cancelada', cor: '#6b7280' },
]

export interface AppointmentVM {
  id:           string
  ag:           Agendamento
  modelo:       string
  cliente:      string
  placa:        string
  servicoNome:  string
  tipo:         TipoServicoConfig
  status:       StatusEfetivoAgendamento
  iso:          string
  inicioMin:    number
  duracaoMin:   number
  horarioLabel: string
  dataLabel:    string
}

const startOfWeek = (d: Date): Date => {
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const start = new Date(d)
  start.setDate(d.getDate() + diff)
  start.setHours(0, 0, 0, 0)
  return start
}

// Data LOCAL (não toISOString, que é UTC): na Alemanha a meia-noite local ainda é o dia
// anterior em UTC, e a grade da semana mostrava cada agendamento um dia depois do certo.
const toISO = (d: Date) => d.toLocaleDateString('sv-SE')

const fmtCurrency = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(v)

// ── Types ─────────────────────────────────────────────────────────
export interface EditForm {
  clienteId:    string
  veiculoId:    string
  servicoId:    string
  instaladorId: string
  valor:        string
  data:         string
  horario:      string
  dataSaida:    string
  mesmoDia:     boolean
}

export interface AgForm {
  clienteSearch: string
  clienteId:     string
  veiculoId:     string
  servicoId:     string
  instaladorId:  string
  valor:         string
  data:          string
  horario:       string
  dataSaida:     string
  mesmoDia:      boolean
  // Novo cliente inline
  criandoCliente:    boolean
  novoClienteNome:   string
  novoClienteTel:    string
  novoVeiculoForm:   VeiculoFormData
}

export interface DiaSemana {
  date:  Date
  iso:   string
  count: number
}

// ── Hook ──────────────────────────────────────────────────────────
export function useAgendamento() {
  const navigate = useNavigate()
  const location = useLocation()
  const todayISO = useHoje()
  const {
    agendamentos, clientes, veiculos, servicos, instaladores, ordens,
    adicionarAgendamento, editarAgendamento, deletarAgendamento, adicionarOSSequencial,
    adicionarClienteSequencial, adicionarVeiculoSequencial,
  } = useApp()

  // ── Week navigation ───────────────────────────────────────────
  const [semanaOffset, setSemanaOffset] = usePersistedViewState(
    'agendamento', 'semanaOffset', 0, v => Number.isInteger(v),
  )
  const [diaSelecionado, setDiaSelecionado] = usePersistedViewState(
    'agendamento', 'diaSelecionado', todayISO, v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v),
  )

  // Dia/semana escolhidos valem só pro dia em que foram escolhidos: no dia
  // seguinte (app aberto na memória do celular) a agenda volta pra hoje.
  const [vistoEm, setVistoEm] = usePersistedViewState(
    'agendamento', 'vistoEm', todayISO, v => typeof v === 'string',
  )
  useEffect(() => {
    if (vistoEm === todayISO) return
    setVistoEm(todayISO)
    setSemanaOffset(0)
    setDiaSelecionado(todayISO)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todayISO])

  const baseDate = new Date()
  baseDate.setDate(baseDate.getDate() + semanaOffset * 7)
  const weekStart = startOfWeek(baseDate)

  const diasDaSemana: DiaSemana[] = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + i)
    const iso = toISO(date)
    return { date, iso, count: agendamentos.filter(a => a.data === iso).length }
  })

  const weekLabel = (() => {
    const s = weekStart
    const e = diasDaSemana[6].date
    if (s.getMonth() === e.getMonth()) {
      return `${s.getDate()} – ${e.getDate()} ${e.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase())}`
    }
    const ms = s.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
    const me = e.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '')
    return `${s.getDate()} ${ms} – ${e.getDate()} ${me}`
  })()

  const diaSelecionadoLabel = new Date(diaSelecionado + 'T12:00:00').toLocaleDateString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long',
  }).replace(/^./, c => c.toUpperCase())

  const navWeek = (dir: -1 | 1) => {
    const newOffset = semanaOffset + dir
    setSemanaOffset(newOffset)
    const base = new Date()
    base.setDate(base.getDate() + newOffset * 7)
    setDiaSelecionado(toISO(startOfWeek(base)))
  }

  const goToday = () => {
    setSemanaOffset(0)
    setDiaSelecionado(todayISO)
  }

  /** Navega a semana exibida até conter a data informada (usado pelo mini calendário). */
  const irParaData = (iso: string) => {
    const target = new Date(iso + 'T12:00:00')
    const diffWeeks = Math.round(
      (startOfWeek(target).getTime() - startOfWeek(new Date()).getTime()) / (7 * 86_400_000)
    )
    setSemanaOffset(diffWeeks)
    setDiaSelecionado(iso)
  }

  // ── Calendar grid view (semana/dia em grade horária) ───────────
  const [view, setView] = usePersistedViewState<'dia' | 'semana' | 'mes'>(
    'agendamento', 'view', 'semana', umDe('dia', 'semana', 'mes'),
  )

  const [filtroTipos, setFiltroTipos] = usePersistedViewState<Record<string, boolean>>(
    'agendamento', 'filtroTipos',
    () => Object.fromEntries(TIPOS_SERVICO.map(t => [t.key, true])),
    recordDeBooleans(TIPOS_SERVICO.map(t => t.key)),
  )
  const toggleTipo = (key: string) => setFiltroTipos(p => ({ ...p, [key]: !p[key] }))

  // "OS cancelada" fica oculta por padrão — é um caso raro e não deve poluir a agenda.
  const [filtroStatus, setFiltroStatus] = usePersistedViewState<Record<string, boolean>>(
    'agendamento', 'filtroStatus',
    () => Object.fromEntries(STATUS_FILTROS.map(s => [s.key, s.key !== 'os_cancelada'])),
    recordDeBooleans(STATUS_FILTROS.map(s => s.key)),
  )
  const toggleStatus = (key: string) => setFiltroStatus(p => ({ ...p, [key]: !p[key] }))

  const buildAppointment = (ag: Agendamento): AppointmentVM => {
    const cliente = clientes.find(c => c.id === ag.clienteId)
    const veic    = veiculos.find(v => v.id === ag.veiculoId)
    const serv    = servicos.find(s => s.id === ag.servicoId)
    const tipo    = inferTipoServico(serv?.nome ?? '')

    const [h, m]      = ag.horario.split(':').map(Number)
    const inicioMin   = h * 60 + m
    const duracaoHoras = Math.max(ag.duracao, 1)
    const duracaoMin  = duracaoHoras * 60
    const fimMin      = inicioMin + duracaoMin
    const fmtHM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
    // Serviços que ultrapassam a meia-noite mostram a duração em horas em vez de um horário de término ambíguo.
    const horarioLabel = fimMin < 1440
      ? `${ag.horario} – ${fmtHM(fimMin)}`
      : `${ag.horario} · ${duracaoHoras}h`

    // Mesma convenção de mês abreviado (minúsculo, sem ponto) usada em weekLabel.
    const dataDate = new Date(ag.data + 'T12:00:00')
    const mesAbrev = dataDate.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
    const dataLabel = `${String(dataDate.getDate()).padStart(2, '0')} ${mesAbrev}`

    return {
      id: ag.id, ag,
      modelo:      veic ? `${veic.marca} ${veic.modelo}` : 'Veículo não informado',
      cliente:     cliente?.nome ?? '—',
      placa:       veic?.placa ?? '',
      servicoNome: serv?.nome ?? 'Serviço não definido',
      tipo, status: getStatusEfetivo(ag, ordens), iso: ag.data,
      inicioMin, duracaoMin, horarioLabel, dataLabel,
    }
  }

  const getAppointmentsForDate = (iso: string): AppointmentVM[] =>
    agendamentos
      .filter(a => a.data === iso)
      .map(buildAppointment)
      .filter(vm => filtroStatus[vm.status] && filtroTipos[vm.tipo.key])

  const appointmentsByDia: Record<string, AppointmentVM[]> = {}
  diasDaSemana.forEach(({ iso }) => {
    appointmentsByDia[iso] = getAppointmentsForDate(iso)
  })

  // ── Próximo agendamento (card de destaque) ─────────────────────
  // Só considera quem ainda não foi aprovado (sem OS vinculada) — uma vez
  // aprovado, o "próximo" passa a ser acompanhado pela OS, não mais aqui.
  const proximoAgendamento = (() => {
    const nowHM = new Date().toTimeString().slice(0, 5)
    const candidato = [...agendamentos]
      .filter(a => getStatusEfetivo(a, ordens) === 'agendado')
      .filter(a => a.data > todayISO || (a.data === todayISO && a.horario >= nowHM))
      .sort((a, b) => (a.data + a.horario).localeCompare(b.data + b.horario))[0]
    return candidato ? buildAppointment(candidato) : null
  })()

  // ── Lookup helpers ────────────────────────────────────────────
  const getTelCliente = (id: string) => clientes.find(c => c.id === id)?.telefone ?? ''
  const getVeiculoSub = (id: string) => {
    const v = veiculos.find(x => x.id === id)
    return v ? `${v.ano} · ${v.placa}` : ''
  }

  // ── Details modal ─────────────────────────────────────────────
  const [detalhes, setDetalhes] = useState<Agendamento | null>(null)

  // Atalho vindo de outra tela (cartões do Início): abre o agendamento no dia
  // dele. Espera a lista carregar; location.key muda a cada navegação.
  const [pedidoId, setPedidoId] = useState<string | null>(null)
  useEffect(() => {
    const state = location.state as { openAgendamentoId?: string } | null
    if (!state?.openAgendamentoId) return
    setPedidoId(state.openAgendamentoId)
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])
  useEffect(() => {
    if (!pedidoId) return
    const ag = agendamentos.find(a => a.id === pedidoId)
    if (!ag) return
    irParaData(ag.data)
    setDetalhes(ag)
    setPedidoId(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoId, agendamentos])

  const detCliente    = detalhes ? clientes.find(c => c.id === detalhes.clienteId)        : null
  const detVeiculo    = detalhes ? veiculos.find(v => v.id === detalhes.veiculoId)        : null
  const detServico    = detalhes ? servicos.find(s => s.id === detalhes.servicoId)        : null
  const detInstalador = detalhes ? instaladores.find(i => i.id === detalhes.instaladorId) : null
  const detValorStr   = detalhes?.valor != null ? fmtCurrency(detalhes.valor) : '—'
  const detDataStr    = detalhes ? new Date(detalhes.data + 'T12:00:00').toLocaleDateString('pt-BR') : ''
  const detStatusEfetivo = detalhes ? getStatusEfetivo(detalhes, ordens) : null
  const detOSVinculada   = detalhes ? getOSVinculada(detalhes.id, ordens) : null

  // ── Delete confirm ────────────────────────────────────────────
  const [confirmarDelete, setConfirmarDelete] = useState<string | null>(null)

  const handleDelete = () => {
    if (!confirmarDelete) return
    deletarAgendamento(confirmarDelete)
    setConfirmarDelete(null)
    if (detalhes?.id === confirmarDelete) setDetalhes(null)
    toast.success('Agendamento excluído.')
  }

  // ── Edit modal ────────────────────────────────────────────────
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<EditForm>({
    clienteId: '', veiculoId: '', servicoId: '', instaladorId: '',
    valor: '', data: todayISO, horario: '09:00',
    dataSaida: todayISO, mesmoDia: true,
  })

  const abrirEditar = (ag: Agendamento) => {
    setEditandoId(ag.id)
    setEditForm({
      clienteId:    ag.clienteId,
      veiculoId:    ag.veiculoId,
      servicoId:    ag.servicoId,
      instaladorId: ag.instaladorId,
      valor:        ag.valor != null ? String(ag.valor) : '',
      data:         ag.data,
      horario:      ag.horario,
      dataSaida:    ag.data,
      mesmoDia:     true,
    })
  }

  const handleSalvarEdicao = (): boolean => {
    if (!editandoId) return false
    if (!editForm.data)    { toast.error('Informe a data.');    return false }
    if (!editForm.horario) { toast.error('Informe o horário.'); return false }
    const conflito = agendamentos.some(a =>
      a.id !== editandoId &&
      a.data === editForm.data &&
      a.horario === editForm.horario &&
      getStatusEfetivo(a, ordens) !== 'concluido' &&
      getStatusEfetivo(a, ordens) !== 'os_cancelada'
    )
    if (conflito) { toast.error('Conflito: já existe agendamento neste horário.'); return false }
    const payload = {
      clienteId:    editForm.clienteId,
      veiculoId:    editForm.veiculoId,
      servicoId:    editForm.servicoId,
      instaladorId: editForm.instaladorId,
      data:         editForm.data,
      horario:      editForm.horario,
      duracao:      0,
      valor:        parseFloat(editForm.valor) || 0,
    }
    editarAgendamento(editandoId, payload)
    if (detalhes?.id === editandoId) setDetalhes(prev => prev ? { ...prev, ...payload } : null)
    toast.success('Agendamento atualizado!')
    return true
  }

  const editVeiculosCliente = veiculos.filter(v => v.clienteId === editForm.clienteId)
  const instaladoresAtivos  = instaladores.filter(i => i.ativo)

  // ── Novo agendamento form ─────────────────────────────────────
  const makeInitForm = (): AgForm => ({
    clienteSearch: '',
    clienteId:     '',
    veiculoId:     '',
    servicoId:     servicos[0]?.id ?? '',
    instaladorId:  instaladores.find(i => i.ativo)?.id ?? '',
    valor:         '',
    data:          diaSelecionado,
    horario:       '09:00',
    dataSaida:     diaSelecionado,
    mesmoDia:      true,
    criandoCliente:  false,
    novoClienteNome: '',
    novoClienteTel:  '',
    novoVeiculoForm: blankVeiculoForm,
  })

  const [form, setForm, clearFormDraft] = useDraftState<AgForm>('wrapos_draft_agendamento_novo_form', makeInitForm)

  const resetNovoForm = () => setForm(makeInitForm())

  const clientesFiltrados = form.clienteSearch.length > 0
    ? clientes.filter(c => c.nome.toLowerCase().includes(form.clienteSearch.toLowerCase()))
    : []

  const veiculosCliente = veiculos.filter(v => v.clienteId === form.clienteId)

  const selecionarCliente = (c: Cliente) => {
    const primeiro = veiculos.find(v => v.clienteId === c.id)
    setForm(p => ({ ...p, clienteSearch: c.nome, clienteId: c.id, veiculoId: primeiro?.id ?? '' }))
  }

  // Cliente → veículo → agendamento precisam ser criados em sequência
  // estrita e awaited: mesmo motivo do fix em CheckinRapido.tsx (bug de FK
  // order corrigido em 2026-07-07) — evita o agendamento referenciar um
  // clienteId/veiculoId que ainda não foi confirmado no Supabase.
  const handleSalvar = async (): Promise<boolean> => {
    let clienteId = form.clienteId
    let veiculoId = form.veiculoId

    // Confere tudo ANTES de criar qualquer coisa: com a conferência depois, cada
    // tentativa num horário ocupado deixava mais um cliente repetido no cadastro.
    if (form.criandoCliente) {
      if (!form.novoClienteNome.trim()) { toast.error('Informe o nome do cliente.'); return false }
      if (!form.novoClienteTel.trim())  { toast.error('Informe o telefone.'); return false }
    } else if (!clienteId) { toast.error('Selecione um cliente.'); return false }
    if (!form.data)      { toast.error('Informe a data.');        return false }
    if (!form.horario)   { toast.error('Informe o horário.');     return false }
    const conflito = agendamentos.some(a =>
      a.data === form.data &&
      a.horario === form.horario &&
      getStatusEfetivo(a, ordens) !== 'concluido' &&
      getStatusEfetivo(a, ordens) !== 'os_cancelada'
    )
    if (conflito) { toast.error('Conflito: já existe agendamento neste horário.'); return false }

    // Fluxo de novo cliente inline
    if (form.criandoCliente) {
      try {
        clienteId = await adicionarClienteSequencial({
          nome: form.novoClienteNome.trim(),
          telefone: form.novoClienteTel.trim(),
          email: '', cpf: '',
          comoConheceu: 'Agendamento',
          dataCadastro: todayLocal(),
          totalGasto: 0,
        })
      } catch {
        toast.error('Não foi possível criar o cliente. Tente novamente.')
        return false
      }
      try {
        veiculoId = await adicionarVeiculoSequencial({
          clienteId,
          placa:  form.novoVeiculoForm.placa.toUpperCase(),
          marca:  form.novoVeiculoForm.marca,
          modelo: form.novoVeiculoForm.modelo,
          ano:    Number(form.novoVeiculoForm.ano) || new Date().getFullYear(),
          cor:    form.novoVeiculoForm.cor,
        })
      } catch {
        toast.error('Não foi possível criar o veículo. Tente novamente.')
        return false
      }
    }

    adicionarAgendamento({
      clienteId,
      veiculoId,
      servicoId:    form.servicoId,
      instaladorId: form.instaladorId,
      box:          1,
      data:         form.data,
      horario:      form.horario,
      duracao:      0,
      valor:        parseFloat(form.valor) || 0,
      status:       'agendado',
    })
    toast.success('Agendamento criado com sucesso!')
    clearFormDraft()
    return true
  }

  // ── Aprovar entrada → cria OS vinculada ────────────────────────
  // O agendamento não tem mais status próprio a partir daqui: ele passa a
  // espelhar o status da OS (ver getStatusEfetivo). Por isso, em vez de editar
  // o agendamento, só criamos a OS com agendamentoId apontando para ele.
  const [aprovandoId, setAprovandoId] = useState<string | null>(null)

  const handleAprovarEntrada = async (ag: Agendamento) => {
    const servico = servicos.find(s => s.id === ag.servicoId)
    // Mesma fonte de valor pros dois campos — valor negociado no agendamento,
    // com fallback pro preço de catálogo — pra nunca divergir entre si.
    const valor = ag.valor ?? servico?.preco ?? 0
    try {
      await adicionarOSSequencial({
        clienteId:      ag.clienteId,
        veiculoId:      ag.veiculoId,
        servicos:       servico ? [{ servicoId: ag.servicoId, nome: servico.nome, preco: valor }] : [],
        valorTotal:     valor,
        formaPagamento: 'A definir',
        instaladorId:   ag.instaladorId,
        box:            ag.box,
        comissao:       0,
        observacoes:    '',
        status:         'em_andamento',
        agendamentoId:  ag.id,
      })
    } catch {
      toast.error('Não foi possível aprovar a entrada. Tente novamente.')
      return
    }
    setDetalhes(null)
    setAprovandoId(ag.id)
    toast.success('Entrada aprovada — OS criada!')
  }

  // adicionarOSSequencial só retorna o número sequencial da OS, não o id gerado — então
  // esperamos a OS aparecer em `ordens` (via agendamentoId) para then navegar
  // já abrindo o detalhe dela, sem duplicar a lógica de criação de useOrdemServico.
  useEffect(() => {
    if (!aprovandoId) return
    const novaOS = getOSVinculada(aprovandoId, ordens)
    if (novaOS) {
      setAprovandoId(null)
      navigate('/ordens', { state: { openOSId: novaOS.id } })
    }
  }, [aprovandoId, ordens, navigate])

  const handleVerOS = (ag: Agendamento) => {
    const os = getOSVinculada(ag.id, ordens)
    setDetalhes(null)
    if (os) navigate('/ordens', { state: { openOSId: os.id } })
  }

  // ── Reagendar (edita data/horário do mesmo registro) ───────────
  const [reagendarId, setReagendarId] = useState<string | null>(null)
  const [reagendarData, setReagendarData] = useState(todayISO)
  const [reagendarHorario, setReagendarHorario] = useState('09:00')

  const abrirReagendar = (ag: Agendamento) => {
    setReagendarId(ag.id)
    setReagendarData(ag.data)
    setReagendarHorario(ag.horario)
  }

  const handleSalvarReagendamento = (): boolean => {
    if (!reagendarId) return false
    if (!reagendarData)    { toast.error('Informe a nova data.');    return false }
    if (!reagendarHorario) { toast.error('Informe o novo horário.'); return false }
    const conflito = agendamentos.some(a =>
      a.id !== reagendarId &&
      a.data === reagendarData &&
      a.horario === reagendarHorario &&
      getStatusEfetivo(a, ordens) !== 'concluido' &&
      getStatusEfetivo(a, ordens) !== 'os_cancelada'
    )
    if (conflito) { toast.error('Conflito: já existe agendamento neste horário.'); return false }
    const atual = agendamentos.find(a => a.id === reagendarId)
    editarAgendamento(reagendarId, {
      data:           reagendarData,
      horario:        reagendarHorario,
      reagendamentos: (atual?.reagendamentos ?? 0) + 1,
    })
    toast.success('Agendamento reagendado!')
    setReagendarId(null)
    return true
  }

  return {
    // context data exposed for JSX selects
    clientes, veiculos, servicos, instaladores,

    // week navigation
    todayISO,
    diaSelecionado, setDiaSelecionado,
    diasDaSemana, weekLabel, diaSelecionadoLabel,
    navWeek, goToday, irParaData,

    // calendar grid view
    view, setView,
    filtroTipos, toggleTipo,
    filtroStatus, toggleStatus,
    appointmentsByDia, proximoAgendamento, getAppointmentsForDate,

    // lookup helpers + business rules
    getTelCliente, getVeiculoSub,

    // details modal
    detalhes, setDetalhes,
    detCliente, detVeiculo, detServico, detInstalador,
    detValorStr, detDataStr, detStatusEfetivo, detOSVinculada,

    // delete (= "Cancelar" no novo fluxo — exclusão real, sem soft-delete)
    confirmarDelete, setConfirmarDelete, handleDelete,

    // edit form
    editForm, setEditForm, abrirEditar, handleSalvarEdicao,
    editVeiculosCliente, instaladoresAtivos,

    // new form
    form, setForm, resetNovoForm,
    clientesFiltrados, veiculosCliente, selecionarCliente, handleSalvar,

    // aprovar entrada → OS
    handleAprovarEntrada, handleVerOS,

    // reagendar
    reagendarId, reagendarData, setReagendarData, reagendarHorario, setReagendarHorario,
    abrirReagendar, handleSalvarReagendamento,
  }
}
