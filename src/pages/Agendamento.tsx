import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock, MessageCircle, Pencil, Plus, SlidersHorizontal, Trash2,
} from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { ptBR } from 'date-fns/locale'
import { format, isValid, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval, isSameMonth } from 'date-fns'
import 'react-day-picker/dist/style.css'
import { usePerfil } from '../context/PerfilContext'
import { useAbrirEntrada } from '../context/JanelaEntrada'
import { useIsMobile } from '../hooks/useBreakpoint'
import { Card } from '../components/Card'
import { Modal } from '../components/Modal'
import { BottomSheet } from '../components/BottomSheet'
import { Placa } from '../components/Placa'
import { AgendaGrid } from '../components/AgendaGrid'
import { AgendaList } from '../components/AgendaList'
import { nomeCarro } from '../lib/carro'
import { reaisCurto as reais } from '../lib/dinheiro'
import { isoLocal } from '../lib/dateUtils'
import {
  useAgendamento, DIAS_SEMANA, TIPOS_SERVICO, STATUS_FILTROS,
  type AppointmentVM, type DiaSemana,
} from '../hooks/useAgendamento'


const VIEWS: { key: 'dia' | 'semana' | 'mes'; label: string }[] = [
  { key: 'dia',    label: 'Dia'    },
  { key: 'semana', label: 'Semana' },
  { key: 'mes',    label: 'Mês'    },
]

const parseISODate = (iso: string): Date | undefined => {
  const d = new Date(iso + 'T12:00:00')
  return isValid(d) ? d : undefined
}

interface MonthOverviewProps {
  monthDate:    Date
  diaSelecionado: string
  todayISO:     string
  getAppointmentsForDate: (iso: string) => AppointmentVM[]
  onSelectDia:  (iso: string) => void
}

function MonthOverview({ monthDate, diaSelecionado, todayISO, getAppointmentsForDate, onSelectDia }: MonthOverviewProps) {
  const inicio = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 })
  const fim    = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 })
  const dias   = eachDayOfInterval({ start: inicio, end: fim })

  return (
    <div className="bg-surface-800 border border-ui-border rounded-[14px] overflow-hidden">
      <div className="grid grid-cols-7 border-b border-ui-border">
        {DIAS_SEMANA.map(d => (
          <div key={d} className="py-2.5 text-center text-[12px] font-semibold text-gray-500">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {dias.map(date => {
          const iso = format(date, 'yyyy-MM-dd')
          const isToday = iso === todayISO
          const isSel = iso === diaSelecionado
          const fora = !isSameMonth(date, monthDate)
          const ags = getAppointmentsForDate(iso)
          const cores = Array.from(new Set(ags.map(a => a.tipo.cor)))
          return (
            <button
              key={iso}
              onClick={() => onSelectDia(iso)}
              className={`min-h-[62px] md:min-h-[88px] p-1.5 md:p-2 text-left border-b border-r border-ui-border transition-colors md:hover:bg-surface-700 ${isSel ? 'bg-accent/5' : ''}`}
            >
              <span
                className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                  isToday
                    ? 'bg-accent text-white'
                    : isSel
                      ? 'ring-1 ring-accent/60 text-ui-text'
                      : fora ? 'text-gray-500 font-medium' : 'text-ui-text'
                }`}
              >
                {date.getDate()}
              </span>
              {ags.length > 0 && (
                <div className="flex items-center gap-1 mt-2 flex-wrap">
                  {cores.slice(0, 4).map(cor => (
                    <span key={cor} className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: cor }} />
                  ))}
                  <span className="text-[12px] font-semibold text-gray-500 ml-0.5">{ags.length}</span>
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Tira de 7 dias (celular): a bolinha diz em que dias tem gente marcada ──
interface WeekStripProps {
  dias:           DiaSemana[]
  todayISO:       string
  diaSelecionado: string
  /** Modo Dia: o cheio é o dia aberto (hoje fica só com a cor no número). */
  modoDia:        boolean
  onSelectDia:    (iso: string) => void
}

function WeekStrip({ dias, todayISO, diaSelecionado, modoDia, onSelectDia }: WeekStripProps) {
  return (
    <div className="bg-surface-800 border border-ui-border rounded-[14px] p-1.5 grid grid-cols-7 gap-1">
      {dias.map((d, i) => {
        const isToday = d.iso === todayISO
        const cheio   = modoDia ? d.iso === diaSelecionado : isToday
        return (
          <button
            key={d.iso}
            onClick={() => onSelectDia(d.iso)}
            aria-current={d.iso === diaSelecionado ? 'date' : undefined}
            aria-label={`${DIAS_SEMANA[i]} ${d.date.getDate()}${d.count > 0 ? `, ${d.count} marcado${d.count > 1 ? 's' : ''}` : ''}`}
            className={`flex flex-col items-center gap-0.5 pt-1.5 pb-1 rounded-[10px] transition-colors ${
              cheio ? 'bg-accent text-white' : isToday ? 'text-accent' : 'text-ui-text'}`}
          >
            <span className={`text-[12px] font-semibold ${cheio ? '' : 'text-gray-500'}`}>{DIAS_SEMANA[i]}</span>
            <span className="text-[17px] font-extrabold leading-tight">{d.date.getDate()}</span>
            <span className={`w-1.5 h-1.5 rounded-full ${d.count === 0 ? 'opacity-0' : ''} ${cheio ? 'bg-white' : 'bg-accent'}`} />
          </button>
        )
      })}
    </div>
  )
}

interface FiltrosContentProps {
  filtroTipos:  Record<string, boolean>
  toggleTipo:   (key: string) => void
  filtroStatus: Record<string, boolean>
  toggleStatus: (key: string) => void
}

function FiltrosContent({ filtroTipos, toggleTipo, filtroStatus, toggleStatus }: FiltrosContentProps) {
  return (
    <>
      <p className="text-[13px] font-semibold text-gray-500 mb-1.5">Serviço</p>
      <div className="mb-4">
        {TIPOS_SERVICO.map(t => (
          <label key={t.key} className="flex items-center gap-2.5 min-h-[44px] md:min-h-[32px] cursor-pointer text-[14px] md:text-[13px] select-none">
            <input
              type="checkbox"
              checked={!!filtroTipos[t.key]}
              onChange={() => toggleTipo(t.key)}
              className="sr-only peer"
            />
            <span
              className="w-5 h-5 md:w-4 md:h-4 rounded flex items-center justify-center border transition-colors shrink-0 peer-focus-visible:ring-2 peer-focus-visible:ring-accent"
              style={filtroTipos[t.key]
                ? { backgroundColor: 'var(--wrap-accent-fundo)', borderColor: 'var(--wrap-accent-fundo)' }
                : { borderColor: 'var(--wrap-border2)' }}
            >
              {filtroTipos[t.key] && <Check size={11} className="text-white" />}
            </span>
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: t.cor }} />
            <span className="text-ui-text">{t.label}</span>
          </label>
        ))}
      </div>

      <p className="text-[13px] font-semibold text-gray-500 mb-2">Situação</p>
      <div className="flex flex-wrap gap-2 md:gap-1.5">
        {STATUS_FILTROS.map(s => (
          <button
            key={s.key}
            onClick={() => toggleStatus(s.key)}
            aria-pressed={!!filtroStatus[s.key]}
            className="flex items-center gap-1.5 px-3 min-h-[40px] md:min-h-[28px] md:px-2.5 rounded-full text-[13px] md:text-[12px] font-semibold border transition-colors"
            style={filtroStatus[s.key]
              ? { backgroundColor: `${s.cor}1f`, borderColor: `${s.cor}40`, color: 'var(--wrap-text)' }
              : { borderColor: 'var(--wrap-border2)', color: 'var(--wrap-muted)' }}
          >
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.cor }} />
            {s.label}
          </button>
        ))}
      </div>
    </>
  )
}

// ── Passou o dia e ninguém deu entrada: remarcar ou tirar, em um toque ──
function FicaramPraTras({ itens, onAbrir, onRemarcar, onNaoVeio }: {
  itens: AppointmentVM[]
  onAbrir: (id: string) => void
  onRemarcar?: (id: string) => void
  onNaoVeio?: (id: string) => void
}) {
  const [abertos, setAbertos] = useState(false)
  if (itens.length === 0) return null
  return (
    <section className="rounded-[14px] border border-ui-border bg-surface-800 overflow-hidden">
      <button onClick={() => setAbertos(a => !a)} aria-expanded={abertos} className="w-full min-h-[52px] px-3.5 py-2.5 flex items-center gap-3 text-left">
        <Clock size={19} className="text-amber-400 shrink-0" />
        <span className="flex-1 text-[14px] font-bold text-ui-text">
          {itens.length === 1 ? '1 horário passou e o carro não chegou' : `${itens.length} horários passaram e o carro não chegou`}
        </span>
        <ChevronDown size={18} className={`text-gray-500 shrink-0 transition-transform ${abertos ? 'rotate-180' : ''}`} />
      </button>
      {abertos && (
        <div className="divide-y divide-ui-border border-t border-ui-border">
          {itens.map(vm => (
            <div key={vm.id} className="px-3.5 py-3 flex flex-col md:flex-row md:items-center gap-2.5">
              <button onClick={() => onAbrir(vm.id)} className="flex-1 min-w-0 text-left">
                <span className="block text-[15px] font-bold text-ui-text truncate">{vm.modelo}</span>
                <span className="block text-[13px] text-gray-500 truncate">
                  {[`${new Date(vm.iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às ${vm.ag.horario}`, vm.cliente].join(' · ')}
                </span>
              </button>
              {onRemarcar && onNaoVeio && (
                <span className="flex gap-2">
                  <button onClick={() => onRemarcar(vm.id)} className="flex-1 md:flex-none h-11 md:h-9 px-4 rounded-[12px] bg-accent/10 text-accent text-[14px] font-extrabold">Remarcar</button>
                  <button onClick={() => onNaoVeio(vm.id)} className="flex-1 md:flex-none h-11 md:h-9 px-4 rounded-[12px] bg-surface-600 text-ui-text text-[14px] font-bold">Não veio</button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function Agendamento() {
  const { pode, podeAbrir } = usePerfil()
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const abrirEntrada = useAbrirEntrada()
  const a = useAgendamento()
  const [filtrosOpen, setFiltrosOpen] = useState(false)
  const podeAgendar = pode('agenda')

  // Conta só o que foi desmarcado: com tudo ligado (o normal) o número não aparece
  const filtrosAtivos =
    Object.values(a.filtroTipos).filter(v => !v).length +
    Object.entries(a.filtroStatus).filter(([k, v]) => !v && k !== 'os_cancelada').length

  const agendar  = (data?: string, hora?: string) => abrirEntrada({ modo: 'agenda', data, hora })
  const chegou   = (id: string) => { a.fechar(); abrirEntrada({ modo: 'entrada', agendamentoId: id }) }
  const remarcar = (id: string) => { a.fechar(); abrirEntrada({ modo: 'agenda', agendamentoId: id }) }

  const { view, setView, diasDaSemana, diaSelecionado, todayISO, aberto } = a
  const diaAtualDate = diasDaSemana.find(d => d.iso === diaSelecionado)?.date ?? new Date(diaSelecionado + 'T12:00:00')
  const monthLabel = diaAtualDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase())
  const periodoLabel = view === 'dia' ? a.diaSelecionadoLabel : view === 'mes' ? monthLabel : a.weekLabel
  const semanaDeHoje = diasDaSemana.some(d => d.iso === todayISO)
  const noHoje = view === 'semana' ? semanaDeHoje : view === 'dia' ? diaSelecionado === todayISO : isSameMonth(diaAtualDate, new Date())

  const navPeriodo = (dir: -1 | 1) => {
    if (view === 'semana') { a.navWeek(dir); return }
    const d = new Date(diaSelecionado + 'T12:00:00')
    if (view === 'dia') d.setDate(d.getDate() + dir)
    else d.setMonth(d.getMonth() + dir)
    a.irParaData(isoLocal(d))
  }

  // Celular, semana atual: começa em hoje. Os dias que já foram ficam na tira de cima.
  const diasDaLista = view === 'dia'
    ? [{ date: diaAtualDate, iso: diaSelecionado }]
    : semanaDeHoje ? diasDaSemana.filter(d => d.iso >= todayISO) : diasDaSemana

  const botaoAgendar = 'rounded-[12px] bg-accent text-white font-extrabold inline-flex items-center justify-center gap-1.5'
  const vazio = (
    <div className="rounded-[14px] border border-ui-border bg-surface-800 px-4 py-8 text-center">
      <p className="text-[15px] font-bold text-ui-text">{view === 'dia' ? 'Ninguém marcado nesse dia' : 'Ninguém marcado nessa semana'}</p>
      {a.proximo && view !== 'dia' && (
        <button onClick={() => a.abrir(a.proximo!.id)} className="mt-1 min-h-[40px] text-[14px] font-bold text-accent">
          Próximo: {a.proximo.modelo}, {new Date(a.proximo.iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} às {a.proximo.ag.horario}
        </button>
      )}
      {podeAgendar && (
        <div><button onClick={() => agendar(view === 'dia' && diaSelecionado >= todayISO ? diaSelecionado : undefined)} className={`${botaoAgendar} mt-3 h-11 px-5 text-[14px]`}><Plus size={17} strokeWidth={2.6} /> Agendar</button></div>
      )}
    </div>
  )

  const listaPassados = (
    <FicaramPraTras
      itens={a.ficaramPraTras}
      onAbrir={a.abrir}
      onRemarcar={podeAgendar ? remarcar : undefined}
      onNaoVeio={podeAgendar ? id => a.desmarcar(id, 'saiu da agenda') : undefined}
    />
  )

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">

      {/* Topo */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[22px] md:text-xl font-extrabold text-ui-text">Agenda</h1>
        {podeAgendar && (
          <button onClick={() => agendar(view === 'dia' && diaSelecionado >= todayISO ? diaSelecionado : undefined)} className={`${botaoAgendar} h-11 md:h-10 px-4 text-[14px]`}>
            <Plus size={17} strokeWidth={2.6} /> Agendar
          </button>
        )}
      </div>

      {/* Dia / Semana / Mês + período */}
      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        <div className="flex flex-1 md:flex-none bg-surface-500 rounded-[12px] p-[3px]" role="group" aria-label="Ver por">
          {VIEWS.map(v => (
            <button
              key={v.key}
              aria-pressed={view === v.key}
              onClick={() => setView(v.key)}
              className={`flex-1 md:flex-none h-10 md:h-8 md:px-4 rounded-[10px] text-[14px] md:text-[13px] font-bold transition-colors ${
                view === v.key ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-500 md:hover:text-ui-text'}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => setFiltrosOpen(true)}
          aria-label={filtrosAtivos > 0 ? `Filtros, ${filtrosAtivos} ligados` : 'Filtros'}
          className="md:hidden relative w-[46px] h-[46px] rounded-[12px] border border-ui-border bg-surface-800 flex items-center justify-center text-gray-500 shrink-0"
        >
          <SlidersHorizontal size={18} />
          {filtrosAtivos > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-accent text-white text-[12px] font-bold flex items-center justify-center">{filtrosAtivos}</span>}
        </button>

        <div className="flex items-center basis-full md:basis-auto">
          <button onClick={() => navPeriodo(-1)} aria-label="Anterior" className="w-11 h-11 md:w-9 md:h-9 -ml-2 md:ml-0 rounded-lg flex items-center justify-center text-gray-500 md:hover:bg-surface-600"><ChevronLeft size={20} /></button>
          <span className="flex-1 md:min-w-[200px] text-[15px] md:text-sm font-bold text-ui-text text-center">{periodoLabel}</span>
          <button onClick={() => navPeriodo(1)} aria-label="Próximo" className="w-11 h-11 md:w-9 md:h-9 rounded-lg flex items-center justify-center text-gray-500 md:hover:bg-surface-600"><ChevronRight size={20} /></button>
          {!noHoje && (
            <button onClick={a.goToday} className="ml-1 md:ml-2 h-10 md:h-9 px-3.5 rounded-[10px] border border-ui-border bg-surface-800 text-[14px] md:text-[13px] font-bold text-accent">Hoje</button>
          )}
        </div>
      </div>

      {isMobile ? (
        <>
          {view !== 'mes' && (
            <WeekStrip
              dias={diasDaSemana} todayISO={todayISO} diaSelecionado={diaSelecionado} modoDia={view === 'dia'}
              onSelectDia={iso => { a.irParaData(iso); setView('dia') }}
            />
          )}
          {listaPassados}
          {view === 'mes' ? (
            <MonthOverview
              monthDate={diaAtualDate} diaSelecionado={diaSelecionado} todayISO={todayISO}
              getAppointmentsForDate={a.getAppointmentsForDate}
              onSelectDia={iso => { a.irParaData(iso); setView('dia') }}
            />
          ) : (
            <AgendaList
              dias={diasDaLista} appointmentsByDia={a.appointmentsByDia} todayISO={todayISO}
              onSelect={a.abrir} onChegou={pode('entrada') ? chegou : undefined} vazio={vazio}
            />
          )}
        </>
      ) : (
        <div className="flex gap-5 items-start">
          <aside className="w-[262px] shrink-0 flex flex-col gap-4">
            <Card padding={false} className="p-2">
              <div className="wrapos-daypicker flex justify-center">
                <DayPicker
                  mode="single" locale={ptBR}
                  selected={parseISODate(diaSelecionado)} defaultMonth={parseISODate(diaSelecionado)}
                  onSelect={d => { if (d) a.irParaData(format(d, 'yyyy-MM-dd')) }}
                />
              </div>
            </Card>
            <Card padding={false} className="p-4">
              <FiltrosContent filtroTipos={a.filtroTipos} toggleTipo={a.toggleTipo} filtroStatus={a.filtroStatus} toggleStatus={a.toggleStatus} />
            </Card>
          </aside>
          <div className="flex-1 min-w-0 space-y-4">
            {listaPassados}
            {view === 'mes' ? (
              <MonthOverview
                monthDate={diaAtualDate} diaSelecionado={diaSelecionado} todayISO={todayISO}
                getAppointmentsForDate={a.getAppointmentsForDate}
                onSelectDia={iso => { a.irParaData(iso); setView('semana') }}
              />
            ) : (
              <AgendaGrid
                dias={view === 'dia' ? [{ date: diaAtualDate, iso: diaSelecionado }] : diasDaSemana}
                appointmentsByDia={a.appointmentsByDia} todayISO={todayISO}
                onSelect={a.abrir} onNovo={podeAgendar ? agendar : undefined}
              />
            )}
          </div>
        </div>
      )}

      {/* Celular: filtros */}
      <BottomSheet aberto={filtrosOpen && isMobile} onFechar={() => setFiltrosOpen(false)} titulo="Filtros">
        <FiltrosContent filtroTipos={a.filtroTipos} toggleTipo={a.toggleTipo} filtroStatus={a.filtroStatus} toggleStatus={a.toggleStatus} />
      </BottomSheet>

      {/* ── Horário aberto ── */}
      <Modal
        isOpen={!!aberto}
        onClose={a.fechar}
        title="Horário marcado"
        size="sm"
        rodape={aberto && (
          <div className="space-y-2.5">
            {aberto.pendente && pode('entrada') && (
              <button onClick={() => chegou(aberto.id)} className={`${botaoAgendar} w-full h-[52px] text-[16px]`}><Check size={19} strokeWidth={2.6} /> Chegou, dar entrada</button>
            )}
            {aberto.os && podeAbrir('/ordens') && (
              <button onClick={() => navigate('/ordens', { state: { openOSId: aberto.os!.id } })} className={`${botaoAgendar} w-full h-[52px] text-[16px]`}><ClipboardList size={18} /> Abrir OS {aberto.os.numero}</button>
            )}
            {aberto.pendente && podeAgendar && (
              <div className="grid grid-cols-2 gap-2.5">
                <button onClick={() => remarcar(aberto.id)} className="h-12 rounded-[12px] bg-surface-600 text-ui-text text-[14px] font-bold inline-flex items-center justify-center gap-1.5"><Pencil size={16} /> Mudar</button>
                <button onClick={() => a.desmarcar(aberto.id)} className="h-12 rounded-[12px] bg-red-500/10 text-red-400 text-[14px] font-bold inline-flex items-center justify-center gap-1.5"><Trash2 size={16} /> Desmarcar</button>
              </div>
            )}
          </div>
        )}
      >
        {aberto && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              {aberto.veiculo && <Placa placa={aberto.placa} />}
              <div className="flex-1 min-w-0">
                <p className="text-[17px] font-extrabold text-ui-text leading-snug">{aberto.veiculo ? nomeCarro(aberto.veiculo) : aberto.modelo}</p>
                <p className="text-[14px] text-gray-500 truncate">{aberto.cliente}</p>
              </div>
              {aberto.conversa && (
                <a href={aberto.conversa} target="_blank" rel="noopener noreferrer" aria-label={`Conversar com ${aberto.cliente} no WhatsApp`} title="Avisar no WhatsApp" className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0" style={{ color: 'var(--wrap-ok)' }}>
                  <MessageCircle size={22} />
                </a>
              )}
            </div>
            <dl className="divide-y divide-ui-border border-y border-ui-border">
              {[
                { nome: 'Quando',  valor: aberto.quando.replace(/^./, c => c.toUpperCase()), alerta: aberto.pendente && aberto.passou },
                { nome: 'Serviço', valor: [aberto.servicoNome || 'Não definido', pode('valores') && aberto.ag.valor ? reais(aberto.ag.valor) : ''].filter(Boolean).join(' · ') },
                ...(aberto.responsavel ? [{ nome: 'Responsável', valor: aberto.responsavel }] : []),
                ...(aberto.telefone ? [{ nome: 'Telefone', valor: aberto.telefone }] : []),
                ...(aberto.status === 'os_cancelada' ? [{ nome: 'Situação', valor: 'OS cancelada' }] : []),
                ...((aberto.ag.reagendamentos ?? 0) > 0 ? [{ nome: 'Remarcado', valor: `${aberto.ag.reagendamentos}x` }] : []),
              ].map(l => (
                <div key={l.nome} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="text-[13px] text-gray-500 shrink-0">{l.nome}</dt>
                  <dd className={`text-[14px] font-semibold text-right ${'alerta' in l && l.alerta ? 'text-red-400' : 'text-ui-text'}`}>{l.valor}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </Modal>
    </div>
  )
}
