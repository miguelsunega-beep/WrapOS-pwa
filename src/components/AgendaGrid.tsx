import { useEffect, useState, type CSSProperties } from 'react'
import { Clock } from 'lucide-react'
import type { Agendamento } from '../types'
import { HOUR_START, HOUR_END, PX_PER_HOUR, STATUS_FILTROS, type AppointmentVM } from '../hooks/useAgendamento'

const DIAS_ABREV = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM']
const HOURS = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i)
// Espaço acima da 1ª hora: o label "08:00" fica centrado na linha e cortaria no topo.
const TOP_PAD = 12
const GRID_HEIGHT = HOURS.length * PX_PER_HOUR + TOP_PAD
const STATUS_COR = Object.fromEntries(STATUS_FILTROS.map(s => [s.key, s]))

// Alturas de linha do card (px) — decidem quais linhas cabem.
const CARD_CHROME = 10        // py-1 + borda
const LH_HORARIO = 13
const LH_VEICULO = 15
const LH_SERVICO = 14

interface AgendaGridProps {
  dias: { date: Date; iso: string }[]
  appointmentsByDia: Record<string, AppointmentVM[]>
  todayISO: string
  onSelect: (ag: Agendamento) => void
}

export function AgendaGrid({ dias, appointmentsByDia, todayISO, onSelect }: AgendaGridProps) {
  const [agora, setAgora] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])

  const nowMin = agora.getHours() * 60 + agora.getMinutes()
  const boundStart = HOUR_START * 60
  const boundEnd = HOUR_END * 60
  const nowTop = ((nowMin - boundStart) / 60) * PX_PER_HOUR + TOP_PAD

  const cols = dias.length
  const visaoDia = cols === 1

  return (
    <div className="bg-surface-800 border border-ui-border rounded-[14px] overflow-hidden">
      {/* Header */}
      <div
        className="grid border-b border-ui-border"
        style={{ gridTemplateColumns: `58px repeat(${cols}, 1fr)` }}
      >
        <div />
        {dias.map(({ date, iso }) => {
          const isToday = iso === todayISO
          return (
            <div
              key={iso}
              className={`py-2.5 text-center border-l border-ui-border ${isToday ? 'bg-accent/5' : ''}`}
            >
              <p className="text-[10px] text-gray-600 uppercase tracking-wider">
                {DIAS_ABREV[(date.getDay() + 6) % 7]}
              </p>
              <p
                className={`mt-1 text-sm font-bold inline-flex items-center justify-center rounded-full transition-colors ${
                  isToday ? 'w-6 h-6 bg-accent text-white' : 'text-ui-text'
                }`}
              >
                {date.getDate()}
              </p>
            </div>
          )
        })}
      </div>

      {/* Body */}
      <div className="grid overflow-x-auto" style={{ gridTemplateColumns: `58px repeat(${cols}, 1fr)` }}>
        {/* Gutter de horários */}
        <div className="relative" style={{ height: GRID_HEIGHT }}>
          {HOURS.map((h, i) => (
            <span
              key={h}
              className="absolute right-2 -translate-y-1/2 text-[11px] text-gray-600"
              style={{ top: TOP_PAD + i * PX_PER_HOUR }}
            >
              {String(h).padStart(2, '0')}:00
            </span>
          ))}
        </div>

        {/* Colunas dos dias */}
        {dias.map(({ iso }) => {
          const isToday = iso === todayISO
          const showNowLine = isToday && nowMin >= boundStart && nowMin < boundEnd

          return (
            <div
              key={iso}
              className="relative border-l border-ui-border"
              style={{
                height: GRID_HEIGHT,
                backgroundImage: `repeating-linear-gradient(to bottom, transparent, transparent ${PX_PER_HOUR - 1}px, var(--agenda-linha-hora) ${PX_PER_HOUR - 1}px, var(--agenda-linha-hora) ${PX_PER_HOUR}px)`,
                backgroundPosition: `0 ${TOP_PAD}px`,
              }}
            >
              {appointmentsByDia[iso]?.map(vm => {
                const start = Math.max(vm.inicioMin, boundStart)
                const end = Math.min(vm.inicioMin + vm.duracaoMin, boundEnd)
                if (end <= boundStart || start >= boundEnd) return null
                const top = ((start - boundStart) / 60) * PX_PER_HOUR + TOP_PAD
                const height = Math.max(((end - start) / 60) * PX_PER_HOUR - 4, 24)

                const cabeHorario = height >= CARD_CHROME + LH_HORARIO + LH_VEICULO
                const cabeServico = height >= CARD_CHROME + LH_HORARIO + LH_VEICULO + LH_SERVICO
                const mostraCliente = end - start >= 60
                const status = STATUS_COR[vm.status]
                // mistura com a cor do texto pra ficar legível nos dois temas
                const corTexto = `color-mix(in srgb, ${vm.tipo.cor} 60%, var(--wrap-text))`
                const cancelada = vm.status === 'os_cancelada'
                const clienteLinha = [vm.cliente, vm.placa].filter(Boolean).join(' · ')

                return (
                  <button
                    key={vm.id}
                    onClick={() => onSelect(vm.ag)}
                    className="agenda-card absolute left-1 right-1 flex flex-col justify-start rounded-lg px-2 py-1 text-left overflow-hidden cursor-pointer transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-lg hover:z-20"
                    style={{ top, height, '--agenda-cor': vm.tipo.cor } as CSSProperties}
                  >
                    {cabeHorario && (
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="flex items-center gap-1 min-w-0 text-[10.5px] leading-[13px] font-medium"
                          style={{ color: corTexto }}
                        >
                          <Clock size={10} className="shrink-0" />
                          <span className="truncate">{vm.horarioLabel}</span>
                        </p>
                        {visaoDia && status && (
                          <span
                            className={`shrink-0 rounded-full px-1.5 text-[9.5px] leading-[13px] font-semibold ${cancelada ? 'line-through' : ''}`}
                            style={{
                              color: `color-mix(in srgb, ${status.cor} 55%, var(--wrap-text))`,
                              backgroundColor: `color-mix(in srgb, ${status.cor} 18%, transparent)`,
                            }}
                          >
                            {status.label}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-[12px] leading-[15px] font-semibold text-ui-text truncate">{vm.modelo}</p>
                    {cabeServico && (
                      <p className="text-[11px] leading-[14px] truncate" style={{ color: corTexto }}>{vm.servicoNome}</p>
                    )}
                    {mostraCliente && (
                      <p className="text-[10.5px] leading-[14px] text-gray-500 truncate">{clienteLinha}</p>
                    )}
                  </button>
                )
              })}

              {showNowLine && (
                <div className="absolute left-0 right-0 z-10 flex items-center" style={{ top: nowTop }}>
                  <span className="w-2 h-2 rounded-full bg-accent shadow-[0_0_6px_1px_rgb(var(--wrap-accent-rgb)/0.45)] -ml-1" />
                  <div className="flex-1 h-[2px] bg-accent shadow-[0_0_6px_rgb(var(--wrap-accent-rgb)/0.45)]" />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
