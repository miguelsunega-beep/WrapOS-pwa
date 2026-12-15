import { NavLink } from 'react-router-dom'
import { useIsMobile } from '../hooks/useBreakpoint'

/** Celular: alterna entre a lista de OS, o quadro do Pátio e os Orçamentos (no computador estão no menu lateral). */
export function AbasOS() {
  const isMobile = useIsMobile()
  if (!isMobile) return null

  return (
    <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-[13px] bg-surface-500">
      {[
        { to: '/ordens',     label: 'Lista'      },
        { to: '/patio',      label: 'Pátio'      },
        { to: '/orcamentos', label: 'Orçamentos' },
      ].map(aba => (
        <NavLink
          key={aba.to}
          to={aba.to}
          className={({ isActive }) =>
            `h-[38px] flex items-center justify-center rounded-[10px] text-[14px] font-bold transition-colors ${
              isActive ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-400'
            }`
          }
        >
          {aba.label}
        </NavLink>
      ))}
    </div>
  )
}
