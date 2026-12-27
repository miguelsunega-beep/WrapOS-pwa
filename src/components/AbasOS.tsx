import { NavLink } from 'react-router-dom'
import { useIsMobile } from '../hooks/useBreakpoint'
import { usePerfil } from '../context/PerfilContext'

/** Celular: o Pátio (onde se trabalha), a lista de OS (pra consultar) e os Orçamentos. No computador estão no menu lateral. */
export function AbasOS() {
  const isMobile = useIsMobile()
  const { podeAbrir } = usePerfil()
  // Só as abas que a pessoa pode abrir; com uma só (ex.: só o Pátio), nem mostra
  const abas = [
    { to: '/patio',      label: 'Pátio'      },
    { to: '/ordens',     label: 'Lista'      },
    { to: '/orcamentos', label: 'Orçamentos' },
  ].filter(a => podeAbrir(a.to))
  if (!isMobile || abas.length < 2) return null

  return (
    <div className={`grid ${abas.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-0.5 p-[3px] rounded-[13px] bg-surface-500`}>
      {abas.map(aba => (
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
