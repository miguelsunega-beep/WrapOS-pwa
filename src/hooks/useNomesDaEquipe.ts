import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/**
 * Nome atual de cada pessoa da loja (id de usuarios → nome). O histórico
 * guarda o nome do momento; com isso a tela mostra sempre o nome de hoje
 * (ex.: "Germany (teste)" que virou "Germany"). Uma busca por sessão.
 */
const EVENTO = 'wrapos:nomes-mudaram'
let cache: { lojaId: string; nomes: Map<string, string> } | null = null
let emAndamento: Promise<Map<string, string>> | null = null

async function buscar(lojaId: string) {
  if (cache?.lojaId === lojaId) return cache.nomes
  if (!emAndamento) {
    emAndamento = (async () => {
      const { data } = await supabase.from('usuarios').select('id, nome').eq('lojaId', lojaId)
      const nomes = new Map((data ?? []).map((u: { id: string; nome: string }) => [u.id, u.nome]))
      cache = { lojaId, nomes }
      return nomes
    })().finally(() => { emAndamento = null })
  }
  return emAndamento
}

export function avisarNomesMudaram() {
  cache = null
  window.dispatchEvent(new Event(EVENTO))
}

export function useNomesDaEquipe(lojaId: string) {
  const [nomes, setNomes] = useState<Map<string, string>>(() => cache?.lojaId === lojaId ? cache.nomes : new Map())

  useEffect(() => {
    let vivo = true
    const carregar = () => buscar(lojaId).then(n => { if (vivo) setNomes(n) })
    carregar()
    window.addEventListener(EVENTO, carregar)
    return () => { vivo = false; window.removeEventListener(EVENTO, carregar) }
  }, [lojaId])

  return nomes
}
