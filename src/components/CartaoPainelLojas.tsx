import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { supabase } from '../lib/supabase'

/** Configurações: atalho pro painel das lojas. Só aparece pra quem administra o WrapOS. */
export function CartaoPainelLojas() {
  const [admin, setAdmin] = useState(false)
  useEffect(() => {
    let vivo = true
    supabase.rpc('minha_assinatura').then(({ data }) => { if (vivo) setAdmin((data as { admin?: boolean } | null)?.admin === true) })
    return () => { vivo = false }
  }, [])
  if (!admin) return null
  return (
    <a href="/painel" className="flex items-center gap-3 min-h-[60px] px-4 py-3 rounded-[14px] bg-surface-800 border border-ui-border active:bg-surface-600">
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-extrabold text-ui-text">Lojas do WrapOS</span>
        <span className="block text-[13px] text-gray-500">Teste grátis, códigos e planos</span>
      </span>
      <ChevronRight size={18} className="text-gray-500 shrink-0" />
    </a>
  )
}
