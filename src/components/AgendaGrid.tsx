import { useEffect, useState, type CSSProperties } from 'react'
import { HOUR_START, HOUR_END, PX_PER_HOUR, STATUS_FILTROS, type AppointmentVM } from '../hooks/useAgendamento'

const DIAS_ABREV = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const HOURS = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i)
// Espaço acima da 1ª hora: o label "08:00" fica centrado na linha e cortaria no topo.
const TOP_PAD = 12
const GRID_HEIGHT = HOURS.length * PX_PER_HOUR + TOP_PAD
const STATUS_COR = Object.fromEntries(STATUS_FILTROS.map(s => [s.key, s]))

// Alturas de linha do card (px) — decidem quais linhas cabem.
const CARD_CHROME = 10        // py-1 + borda
const LH_CARRO = 16
const LH_LINHA = 14

interface AgendaGridProps {
  dias: { date: Date; iso: string }[]
  appointmentsByDia: Record<string, AppointmentVM[]>
  todayISO: string
  onSelect: (id: string) => void
  /** Clicar num horário vazio (de hoje em diante) já abre "Agendar" nele. */
  onNovo?: (iso: string, hora: string) => void
}

export function AgendaGrid({ dias, appointmentsByDia, todayISO, onSelect, onNovo }: AgendaGridProps) {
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
              <p className="text-[12px] font-semibold text-gray-500 capitalize">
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
              className="absolute right-2 -translate-y-1/2 text-[12px] text-gray-500"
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
              {onNovo && iso >= todayISO && HOURS.map((h, i) => (
                (!isToday || (h + 1) * 60 > nowMin) && (
                  <button
                    key={h}
                    type="button"
                    tabIndex={-1}
                    onClick={() => onNovo(iso, `${String(h).padStart(2, '0')}:00`)}
                    aria-label={`Agendar ${iso.slice(8)}/${iso.slice(5, 7)} às ${h}:00`}
                    className="group absolute left-0 right-0 flex items-center justify-center text-[12px] font-bold text-accent hover:bg-accent/5"
                    style={{ top: TOP_PAD + i * PX_PER_HOUR, height: PX_PER_HOUR - 1 }}
                  >
                    <span className="opacity-0 group-hover:opacity-100">+ {String(h).padStart(2, '0')}:00</span>
                  </button>
                )
              ))}
              {appointmentsByDia[iso]?.map(vm => {
                const start = Math.max(vm.inicioMin, boundStart)
                const end = Math.min(vm.inicioMin + vm.duracaoMin, boundEnd)
                if (end <= boundStart || start >= boundEnd) return null
                const top = ((start - boundStart) / 60) * PX_PER_HOUR + TOP_PAD
                const height = Math.max(((end - start) / 60) * PX_PER_HOUR - 4, 24)

                const cabeCliente = height >= CARD_CHROME + LH_CARRO + LH_LINHA
                const cabeServico = height >= CARD_CHROME + LH_CARRO + 2 * LH_LINHA
                const status = STATUS_COR[vm.status]
                // mistura com a cor do texto pra ficar legível nos dois temas
                const corTexto = `color-mix(in srgb, ${vm.tipo.cor} 50%, var(--wrap-text))`
                const cancelada = vm.status === 'os_cancelada'

                return (
                  <button
                    key={vm.id}
                    onClick={() => onSelect(vm.id)}
                    title={[vm.ag.horario, vm.modelo, vm.cliente, vm.servicoNome].filter(Boolean).join(' · ')}
                    className="agenda-card absolute left-1 right-1 flex flex-col justify-start rounded-lg px-2 py-1 text-left overflow-hidden cursor-pointer transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-lg hover:z-20"
                    style={{ top, height, '--agenda-cor': vm.tipo.cor } as CSSProperties}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-[13px] leading-[16px] font-bold text-ui-text truncate">{vm.modelo}</span>
                      {visaoDia && status && (
                        <span
                          className={`shrink-0 rounded-full px-2 text-[11px] leading-[16px] font-semibold ${cancelada ? 'line-through' : ''}`}
                          style={{
                            color: `color-mix(in srgb, ${status.cor} 55%, var(--wrap-text))`,
                            backgroundColor: `color-mix(in srgb, ${status.cor} 18%, transparent)`,
                          }}
                        >
                          {status.label}
                        </span>
                      )}
                    </span>
                    {cabeCliente && <span className="block text-[12px] leading-[14px] text-gray-500 truncate">{[vm.ag.horario, vm.cliente, visaoDia && vm.placa].filter(Boolean).join(' · ')}</span>}
                    {cabeServico && <span className="block text-[12px] leading-[14px] truncate" style={{ color: corTexto }}>{vm.servicoNome || 'Sem serviço'}</span>}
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
