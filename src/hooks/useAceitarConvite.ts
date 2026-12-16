import { useEffect, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { traduzirErroSenha, validarSenha } from '../lib/senha'
import { nomeDoAcesso, normalizar, type Permissao } from '../lib/permissoes'

export type SituacaoConvite = 'carregando' | 'valido' | 'vencido' | 'usado' | 'cancelado' | 'inexistente'

export interface DadosConvite {
  nomeLoja:   string
  nome:       string
  permissoes: Permissao[]
  nomeAcesso: string
}

/**
 * /convite/:token — o funcionário abre o link que o dono mandou e cria a conta
 * dele. A conta é criada pelo signUp normal com o token no metadata; a trigger
 * handle_novo_usuario() (migration 028) confere o convite e cria a linha em
 * `usuarios` já na loja e no perfil certos, na mesma transação.
 */
export function useAceitarConvite(token: string) {
  const { signUp, signOut, user, loading: carregandoSessao } = useAuth()

  const [situacao, setSituacao] = useState<SituacaoConvite>('carregando')
  const [convite, setConvite]   = useState<DadosConvite | null>(null)

  const [nome, setNome]   = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [erro, setErro]   = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [pronto, setPronto] = useState(false)
  /** Só se o projeto voltar a pedir confirmação de e-mail: aí ele confirma e entra pelo login. */
  const [confirmarEmail, setConfirmarEmail] = useState(false)

  useEffect(() => {
    let vivo = true
    supabase.rpc('ver_convite', { p_token: token }).then(({ data, error }) => {
      if (!vivo) return
      const linha = Array.isArray(data) ? data[0] : data
      if (error || !linha) { setSituacao('inexistente'); return }
      const permissoes = normalizar(linha.permissoes as string[] | null)
      setConvite({
        nomeLoja: String(linha.loja_nome ?? ''), nome: String(linha.nome ?? ''),
        permissoes, nomeAcesso: nomeDoAcesso(false, permissoes),
      })
      setNome(String(linha.nome ?? ''))
      const s = String(linha.situacao)
      setSituacao(s === 'valido' || s === 'vencido' || s === 'usado' || s === 'cancelado' ? s : 'inexistente')
    })
    return () => { vivo = false }
  }, [token])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    if (!nome.trim()) { setErro('Coloque seu nome.'); return }
    const erroSenha = validarSenha(senha)
    if (erroSenha) { setErro(erroSenha); return }
    if (senha !== confirmar) { setErro('As senhas não coincidem.'); return }

    setEnviando(true)
    const { error, session } = await signUp(email.trim(), senha, { convite: token, nome_usuario: nome.trim() })
    setEnviando(false)

    if (error) {
      if (/already registered|already exists|user already/i.test(error)) {
        setErro('Esse e-mail já tem conta no WrapOS. Use outro e-mail.')
      } else if (/database error/i.test(error)) {
        setErro('Esse convite não vale mais. Peça um novo pro responsável da loja.')
      } else {
        setErro(traduzirErroSenha(error) ?? 'Não deu pra criar sua conta. Tente de novo em instantes.')
      }
      return
    }
    setPronto(true)
    if (!session) { setConfirmarEmail(true); return }
    // Confirmação de e-mail desligada no projeto: o signUp já deixa logado
    setTimeout(() => { window.location.href = '/' }, 1800)
  }

  return {
    situacao, convite,
    jaLogado: !carregandoSessao && !!user && !pronto && !enviando,
    emailLogado: user?.email ?? null,
    sair: signOut,
    nome, setNome, email, setEmail, senha, setSenha, confirmar, setConfirmar,
    erro, enviando, pronto, confirmarEmail, enviar,
  }
}
