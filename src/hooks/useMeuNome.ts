import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { usePerfil } from '../context/PerfilContext'
import { EVENTO_USUARIO_MUDOU } from './useAuth'
import { avisarNomesMudaram } from './useNomesDaEquipe'

/** "Seu nome" em Configurações: a própria pessoa muda como aparece (RPC alterar_meu_nome, migration 030). */
export function useMeuNome() {
  const { usuario } = usePerfil()
  const [nome, setNome] = useState(usuario.nome)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => { setNome(usuario.nome) }, [usuario.nome])

  const limpo = nome.replace(/\s+/g, ' ').trim()
  const erro = limpo.length < 2 ? 'Coloque pelo menos 2 letras.'
    : limpo.length > 60 ? 'No máximo 60 letras.' : null
  const mudou = limpo !== usuario.nome
  const podeSalvar = mudou && !erro && !salvando

  async function salvar() {
    if (!podeSalvar) return
    setSalvando(true)
    const { error } = await supabase.rpc('alterar_meu_nome', { p_nome: limpo })
    setSalvando(false)
    if (error) {
      toast.error(/2 a 60/.test(error.message) ? 'O nome precisa ter de 2 a 60 letras.' : 'Não foi possível salvar agora. Tente de novo.')
      return
    }
    window.dispatchEvent(new Event(EVENTO_USUARIO_MUDOU))
    avisarNomesMudaram()
    toast.success('Nome atualizado.')
  }

  return { nome, setNome, erro: mudou ? erro : null, podeSalvar, salvando, salvar, email: usuario.email }
}
