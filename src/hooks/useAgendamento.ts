import { useState, useEffect } from 'react'
import { isoLocal } from '../lib/dateUtils'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useHoje } from './useHoje'
import { usePersistedViewState, umDe, recordDeBooleans } from './usePersistedViewState'
import { getStatusEfetivo, type StatusEfetivoAgendamento } from '../lib/agendamentoStatus'
import { semAcento } from '../lib/busca'
import { modeloDoCarro, nomeCarro } from '../lib/carro'
import { linkConversa, msgHorarioMarcado } from '../lib/whatsapp'
import { quandoPorExtenso } from './useEntrada'
import type { Agendamento, OrdemServico } from '../types'

// ── Module-level constants ────────────────────────────────────────
export const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']

// ── Calendar grid config ───────────────────────────────────────────
export const HOUR_START = 8
export const HOUR_END   = 19  // exclusivo — grade visível vai até 18:00
export const PX_PER_HOUR = 60

export interface TipoServicoConfig {
  key:   string
  label: string
  cor:   string
}

export const TIPOS_SERVICO: TipoServicoConfig[] = [
  { key: 'detalhamento',  label: 'Lavagem e detalhe',       cor: '#22c55e' },
  { key: 'polimento',     label: 'Polimento e vitrificação', cor: '#a855f7' },
  { key: 'pelicula',      label: 'Insulfilm',               cor: '#f59e0b' },
  { key: 'ppf',           label: 'PPF',                     cor: '#3b82f6' },
  { key: 'envelopamento', label: 'Envelopamento',           cor: '#ec4899' },
]

const TIPO = Object.fromEntries(TIPOS_SERVICO.map(t => [t.key, t])) as Record<string, TipoServicoConfig>

/** Tipo pelo nome do serviço. Lavagem, o serviço mais comum, caía em "Envelopamento". */
function inferTipoServico(nomeServico: string): TipoServicoConfig {
  const n = semAcento(nomeServico)
  if (n.includes('ppf')) return TIPO.ppf
  if (/poli|vitri|ceram|coat/.test(n)) return TIPO.polimento
  if (/insulf|pelic/.test(n)) return TIPO.pelicula
  if (/envelop|wrap|adesiv/.test(n)) return TIPO.envelopamento
  return TIPO.detalhamento
}

export const STATUS_FILTROS: { key: StatusEfetivoAgendamento; label: string; cor: string }[] = [
  { key: 'agendado',     label: 'Agendado',     cor: '#9ca3af' },
  { key: 'em_andamento', label: 'Em execução',  cor: '#ff6b35' },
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
  /** OS que nasceu desse horário (não cancelada). */
  os:           OrdemServico | null
  /** Ainda não chegou: sem OS nenhuma. */
  pendente:     boolean
  /** O dia/hora marcado já passou. */
  passou:       boolean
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
const toISO = (d: Date) => isoLocal(d)

export interface DiaSemana {
  date:  Date
  iso:   string
  /** Quantos horários marcados no dia (a bolinha embaixo do número). */
  count: number
}

// ── Hook ──────────────────────────────────────────────────────────
export function useAgendamento() {
  const navigate = useNavigate()
  const location = useLocation()
  const todayISO = useHoje()
  const {
    agendamentos, clientes, veiculos, servicos, instaladores, ordens, configuracoes,
    adicionarAgendamento, deletarAgendamento,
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

  /** "21 a 27 de dezembro" · "28 de dezembro a 3 de janeiro" */
  const weekLabel = (() => {
    const mes = (d: Date) => d.toLocaleDateString('pt-BR', { month: 'long' })
    const fim = diasDaSemana[6].date
    return weekStart.getMonth() === fim.getMonth()
      ? `${weekStart.getDate()} a ${fim.getDate()} de ${mes(fim)}`
      : `${weekStart.getDate()} de ${mes(weekStart)} a ${fim.getDate()} de ${mes(fim)}`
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

  const agoraHM = new Date().toTimeString().slice(0, 5)

  const buildAppointment = (ag: Agendamento): AppointmentVM => {
    const veic = veiculos.find(v => v.id === ag.veiculoId)
    const serv = servicos.find(s => s.id === ag.servicoId)
    const os   = ordens.find(o => o.agendamentoId === ag.id && o.status !== 'cancelado') ?? null
    const [h, m] = ag.horario.split(':').map(Number)
    const status = getStatusEfetivo(ag, ordens)
    return {
      id: ag.id, ag, os,
      modelo:      veic ? nomeCarro(veic) : 'Carro a confirmar',
      cliente:     clientes.find(c => c.id === ag.clienteId)?.nome ?? '—',
      placa:       veic?.placa ?? '',
      servicoNome: serv?.nome ?? '',
      tipo: inferTipoServico(serv?.nome ?? ''), status, iso: ag.data,
      inicioMin:  h * 60 + m,
      duracaoMin: Math.max(ag.duracao, 1) * 60,
      pendente: status === 'agendado' && !os,
      passou:   ag.data < todayISO || (ag.data === todayISO && ag.horario < agoraHM),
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

  const pendentes = agendamentos
    .map(buildAppointment)
    .filter(vm => vm.pendente)
    .sort((a, b) => (a.iso + a.ag.horario).localeCompare(b.iso + b.ag.horario))

  /** O próximo que ainda vai chegar. */
  const proximo = pendentes.find(vm => !vm.passou) ?? null
  /** De outros dias e ninguém deu entrada nem desmarcou. Hoje não entra: o cliente pode estar só atrasado. */
  const ficaramPraTras = pendentes.filter(vm => vm.iso < todayISO)

  // ── Horário aberto ────────────────────────────────────────────
  const [abertoId, setAbertoId] = useState<string | null>(null)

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
    setAbertoId(ag.id)
    setPedidoId(null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoId, agendamentos])

  const agAberto = abertoId ? agendamentos.find(a => a.id === abertoId) : undefined
  const aberto = agAberto ? (() => {
    const vm = buildAppointment(agAberto)
    const cliente = clientes.find(c => c.id === agAberto.clienteId)
    const veiculo = veiculos.find(v => v.id === agAberto.veiculoId)
    return {
      ...vm,
      veiculo,
      quando:      quandoPorExtenso(agAberto.data, agAberto.horario),
      telefone:    cliente?.telefone ?? '',
      responsavel: instaladores.find(i => i.id === agAberto.instaladorId)?.nome ?? '',
      conversa:    cliente
        ? linkConversa(cliente.telefone, msgHorarioMarcado(cliente.nome, veiculo ? modeloDoCarro(veiculo) : '', quandoPorExtenso(agAberto.data, agAberto.horario), configuracoes.nomeLoja))
        : null,
    }
  })() : null

  /** Tira da agenda na hora, com "Desfazer" no lugar da pergunta "tem certeza?". */
  const desmarcar = (id: string, texto = 'desmarcado') => {
    const ag = agendamentos.find(a => a.id === id)
    if (!ag) return
    const { id: _id, ...dados } = ag
    deletarAgendamento(id)
    setAbertoId(null)
    toast.success(`${buildAppointment(ag).modelo} ${texto}`, {
      action: { label: 'Desfazer', onClick: () => adicionarAgendamento(dados) },
      duration: 6000,
    })
  }

  return {
    // semana
    todayISO, diaSelecionado, diasDaSemana, weekLabel, diaSelecionadoLabel, navWeek, goToday, irParaData,
    // visões e filtros
    view, setView, filtroTipos, toggleTipo, filtroStatus, toggleStatus,
    appointmentsByDia, getAppointmentsForDate,
    // horários
    proximo, ficaramPraTras, aberto, abrir: setAbertoId, fechar: () => setAbertoId(null), desmarcar,
  }
}
