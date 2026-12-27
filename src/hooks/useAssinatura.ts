import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { marcoDoAviso, type Assinatura } from '../lib/assinatura'
import { gravarMarca, lerMarca } from '../lib/primeirosPassos'
import { todayLocal } from '../lib/dateUtils'

const LIVRE: Assinatura = { situacao: 'livre', dias: null, testeAte: null, plano: null, admin: false }
const chaveGuardada = (lojaId: string) => `wrapos_assinatura_${lojaId}`
const chaveAviso    = (lojaId: string) => `wrapos_aviso_teste_${lojaId}`
const chaveConsulta = (lojaId: string) => `wrapos_so_consulta_${lojaId}`

function lerGuardada(lojaId: string): Assinatura {
  try { return { ...LIVRE, ...JSON.parse(lerMarca(chaveGuardada(lojaId)) ?? '{}') } } catch { return LIVRE }
}

/**
 * Situação da loja (teste, plano ou encerrada). Abre com a última resposta
 * guardada no aparelho e confere em seguida. Erro de rede nunca trava a loja:
 * fica valendo o que estava guardado. Quem barra gravação é o banco.
 */
export function useAssinatura(lojaId: string, dono: boolean) {
  const [assinatura, setAssinatura] = useState<Assinatura>(() => lerGuardada(lojaId))
  const [avisoVisto, setAvisoVisto] = useState(() => lerMarca(chaveAviso(lojaId)))
  const [soConsulta, setSoConsulta] = useState(() => {
    try { return sessionStorage.getItem(chaveConsulta(lojaId)) === '1' } catch { return false }
  })

  const conferir = useCallback(async () => {
    const { data, error } = await supabase.rpc('minha_assinatura')
    if (error || !data) return
    const nova = { ...LIVRE, ...(data as Partial<Assinatura>) }
    gravarMarca(chaveGuardada(lojaId), JSON.stringify(nova))
    setAssinatura(atual => (JSON.stringify(atual) === JSON.stringify(nova) ? atual : nova))
  }, [lojaId])

  useEffect(() => {
    void conferir()
    const aoVoltar = () => { if (document.visibilityState === 'visible') void conferir() }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [conferir])

  // Aviso: só pro dono, uma vez por marco (e nunca dois no mesmo dia)
  const marco = assinatura.situacao === 'teste' ? marcoDoAviso(assinatura.dias) : null
  // Com a data junto: se o prazo aumentar, os avisos valem de novo
  const esteAviso = marco === null ? null : `${marco}@${assinatura.testeAte}`
  const [marcoVisto, diaVisto] = (avisoVisto ?? '').split('|')
  const mostrarAviso = dono && esteAviso !== null && marcoVisto !== esteAviso && diaVisto !== todayLocal()

  const fecharAviso = () => {
    const valor = `${esteAviso}|${todayLocal()}`
    gravarMarca(chaveAviso(lojaId), valor)
    setAvisoVisto(valor)
  }

  const consultar = (ligado: boolean) => {
    try {
      if (ligado) sessionStorage.setItem(chaveConsulta(lojaId), '1')
      else sessionStorage.removeItem(chaveConsulta(lojaId))
    } catch { /* sem storage: vale só até recarregar */ }
    setSoConsulta(ligado)
  }

  return { assinatura, mostrarAviso, fecharAviso, soConsulta, consultar }
}
