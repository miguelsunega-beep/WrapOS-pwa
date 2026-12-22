import { useEffect, useState } from 'react'
import { todayLocal } from '../lib/dateUtils'

/**
 * Dia de hoje ('YYYY-MM-DD') que acompanha a virada do dia com o app aberto.
 * No iPhone o atalho fica vivo na memória por dias: com a data lida uma vez só,
 * de manhã o Início e a Agenda ainda mostravam ontem como "hoje".
 */
export function useHoje(): string {
  const [hoje, setHoje] = useState(todayLocal)

  useEffect(() => {
    const atualizar = () => setHoje(todayLocal())
    const id = setInterval(atualizar, 60_000)
    document.addEventListener('visibilitychange', atualizar)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', atualizar)
    }
  }, [])

  return hoje
}
