import type { AppointmentVM } from '../hooks/useAgendamento'
import { isoLocal } from '../lib/dateUtils'
import { LinhaAgenda } from './LinhaAgenda'

const maiuscula = (s: string) => s.replace(/^./, c => c.toUpperCase())

function nomeDoDia(iso: string, todayISO: string): string {
  const amanha = new Date(todayISO + 'T12:00:00')
  amanha.setDate(amanha.getDate() + 1)
  if (iso === todayISO) return 'Hoje'
  if (iso === isoLocal(amanha)) return 'Amanhã'
  return maiuscula(new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }))
}

const SITUACAO: Record<string, string> = { em_andamento: 'na loja', concluido: 'concluído', os_cancelada: 'cancelado' }

interface AgendaListProps {
  dias: { date: Date; iso: string }[]
  appointmentsByDia: Record<string, AppointmentVM[]>
  todayISO: string
  onSelect: (id: string) => void
  onChegou?: (id: string) => void
  /** Aparece quando não há nada nos dias mostrados. */
  vazio: React.ReactNode
}

/** Agenda no celular: os horários em lista, por dia (a grade de horas não cabe em 390px). */
export function AgendaList({ dias, appointmentsByDia, todayISO, onSelect, onChegou, vazio }: AgendaListProps) {
  const comHorario = dias.filter(({ iso }) => (appointmentsByDia[iso]?.length ?? 0) > 0)
  if (comHorario.length === 0) return <>{vazio}</>

  return (
    <div className="space-y-5">
      {comHorario.map(({ iso }) => (
        <section key={iso}>
          <h2 className="text-[16px] font-extrabold text-ui-text mb-2">{nomeDoDia(iso, todayISO)}</h2>
          <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
            {[...appointmentsByDia[iso]].sort((a, b) => a.inicioMin - b.inicioMin).map(vm => (
              <LinhaAgenda
                key={vm.id}
                horario={vm.ag.horario}
                legenda={vm.pendente && vm.passou ? 'passou' : ''}
                alerta
                carro={vm.modelo}
                detalhe={[vm.cliente, vm.servicoNome].filter(Boolean).join(' · ')}
                onAbrir={() => onSelect(vm.id)}
                onChegou={onChegou && vm.pendente && iso === todayISO ? () => onChegou(vm.id) : undefined}
                situacao={vm.pendente ? undefined : SITUACAO[vm.status] ?? 'na loja'}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
