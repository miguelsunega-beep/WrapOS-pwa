import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import {
  chaveLojaNova, chavePortaoOk, gravarMarca, lerMarca, lojaEhNova,
} from '../lib/primeirosPassos'

export type EstadoPortao = 'verificando' | 'portao' | 'liberado'

/**
 * Decide se a loja passa pela tela de primeiros passos antes de entrar no
 * sistema: só conta nova (criada a partir de PRIMEIROS_PASSOS_DESDE) e ainda
 * sem nenhum serviço. Como depende do banco (tem serviço?), vale em qualquer
 * aparelho. Erro de rede = libera (nunca trava quem já usa o sistema).
 *
 * Loja antiga: 1 consulta leve na primeira abertura depois do lançamento e
 * nunca mais (fica marcada no navegador).
 */
export function usePrimeirosPassos() {
  const lojaId = sessionStorage.getItem('wrapos_perfil_ativo') ?? ''

  const [estado, setEstado] = useState<EstadoPortao>(() => {
    if (!lojaId) return 'liberado'
    if (lerMarca(chaveLojaNova(lojaId)) === '0') return 'liberado'
    if (lerMarca(chavePortaoOk(lojaId)) === '1') return 'liberado'
    return 'verificando'
  })

  useEffect(() => {
    if (estado !== 'verificando') return
    let cancelado = false

    async function verificar() {
      let nova = lerMarca(chaveLojaNova(lojaId))
      if (nova === null) {
        const { data, error } = await supabase.from('lojas').select('createdAt').eq('id', lojaId).maybeSingle()
        if (cancelado) return
        if (error || !data) { setEstado('liberado'); return }
        nova = lojaEhNova(data.createdAt as string) ? '1' : '0'
        gravarMarca(chaveLojaNova(lojaId), nova)
      }
      if (nova === '0') { setEstado('liberado'); return }

      const { count, error } = await supabase
        .from('servicos').select('id', { count: 'exact', head: true }).eq('lojaId', lojaId)
      if (cancelado) return
      if (error) { setEstado('liberado'); return }
      if ((count ?? 0) > 0) {
        gravarMarca(chavePortaoOk(lojaId))
        setEstado('liberado')
        return
      }
      setEstado('portao')
    }

    verificar()
    return () => { cancelado = true }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lojaId])

  const concluir = () => {
    gravarMarca(chavePortaoOk(lojaId))
    setEstado('liberado')
  }

  return { estado, concluir }
}
