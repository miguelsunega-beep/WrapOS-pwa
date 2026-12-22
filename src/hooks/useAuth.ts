import { useEffect, useRef, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { VIEW_STATE_PREFIX } from './usePersistedViewState'

export interface Usuario {
  id: string
  authUserId: string
  nome: string
  email: string
  role: string
  lojaId: string
  /** false = o dono tirou o acesso (migration 028). Ausente = ativo. */
  ativo?: boolean
  /** Pessoa ligada a um instalador da Equipe (opcional). */
  instaladorId?: string | null
  /** O que o dono liberou (migration 028). Dono (role OWNER) ignora: tem tudo. */
  permissoes?: string[] | null
}

interface AuthResult {
  error: string | null
}

/**
 * O cadastro de quem abriu por último, guardado no aparelho: o app abre direto
 * com ele e confere com o banco em seguida (uma ida e volta a menos na abertura;
 * sem internet, a tela não vira mais "conta não vinculada"). Não dá acesso a
 * nada: quem decide o que cada pessoa lê e grava são as regras do banco.
 */
const CHAVE_CADASTRO = 'wrapos_cadastro'
function lerCadastro(authUserId: string): Usuario | null {
  try {
    const u = JSON.parse(localStorage.getItem(CHAVE_CADASTRO) ?? 'null') as Usuario | null
    return u?.authUserId === authUserId && u.lojaId ? u : null
  } catch { return null }
}
function guardarCadastro(u: Usuario | null) {
  try {
    if (u) localStorage.setItem(CHAVE_CADASTRO, JSON.stringify(u))
    else localStorage.removeItem(CHAVE_CADASTRO)
  } catch { /* navegação privada: abre como antes, esperando o banco */ }
}
const chaveCadastro = (u: Usuario | null) =>
  JSON.stringify([u?.role, u?.ativo, u?.permissoes, u?.lojaId, u?.instaladorId, u?.nome])

/** Disparado quando o próprio cadastro muda (ex.: nome): todo useAuth relê. */
export const EVENTO_USUARIO_MUDOU = 'wrapos:usuario-mudou'

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [loading, setLoading] = useState(true)

  // authUserId cujo `usuario` já foi (ou está sendo) carregado. O supabase-js
  // emite SIGNED_IN toda vez que a aba volta a ficar visível e TOKEN_REFRESHED
  // a cada renovação de token — sempre com o MESMO usuário. Se esses eventos
  // ligassem `loading`, o ProtectedRoute desmontaria o app inteiro (perdendo
  // o estado das telas e refazendo todos os fetches). Só um usuário diferente
  // (login novo, logout, troca de conta) refaz o fetch com loading.
  const authUserIdAtual = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    let mounted = true

    async function fetchUsuario(authUser: User) {
      const { data, error } = await supabase
        .from('usuarios')
        .select('*')
        .eq('authUserId', authUser.id)
        .maybeSingle()

      // Falhou a internet: segue com o cadastro guardado (se houver)
      if (!mounted || error) return
      guardarCadastro((data as Usuario | null) ?? null)
      setUsuario(atual => (data && chaveCadastro(atual) === chaveCadastro(data as Usuario) ? atual : (data ?? null)))
    }

    function aplicarSessao(session: Session | null) {
      const novoId = session?.user?.id ?? null
      setUser(session?.user ?? null)
      if (novoId === authUserIdAtual.current) return
      authUserIdAtual.current = novoId

      if (session?.user) {
        const guardado = lerCadastro(session.user.id)
        if (guardado) setUsuario(guardado)
        setLoading(!guardado)
        fetchUsuario(session.user).finally(() => {
          if (mounted && authUserIdAtual.current === novoId) setLoading(false)
        })
      } else {
        setUsuario(null)
        setLoading(false)
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) aplicarSessao(session)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) aplicarSessao(session)
    })

    // Acessos (migration 028): quando o app volta pra frente, relê o próprio
    // cadastro em silêncio. Se o dono mudou as permissões ou tirou o acesso,
    // a tela já obedece; se nada mudou, não troca o objeto (nada re-renderiza).
    async function revalidarAcesso() {
      if (document.visibilityState !== 'visible') return
      await relerCadastro()
    }
    // Nome alterado pela própria pessoa (MeuNomeModal): relê na hora
    async function relerCadastro() {
      if (!authUserIdAtual.current) return
      const { data } = await supabase
        .from('usuarios').select('*').eq('authUserId', authUserIdAtual.current).maybeSingle()
      if (!mounted || !data) return
      guardarCadastro(data as Usuario)
      setUsuario(atual => (chaveCadastro(atual) === chaveCadastro(data as Usuario) ? atual : (data as Usuario)))
    }
    document.addEventListener('visibilitychange', revalidarAcesso)
    window.addEventListener(EVENTO_USUARIO_MUDOU, relerCadastro)

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
      document.removeEventListener('visibilitychange', revalidarAcesso)
      window.removeEventListener(EVENTO_USUARIO_MUDOU, relerCadastro)
    }
  }, [])

  async function signIn(email: string, password: string): Promise<AuthResult> {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error?.message ?? null }
  }

  /**
   * `metadata` vira `raw_user_meta_data` em auth.users — é o que a trigger
   * `handle_novo_usuario()` (migration 023) lê pra provisionar `lojas`/
   * `usuarios` automaticamente (chaves `nome_loja`/`nome_usuario`, usadas
   * pela tela de Cadastro). `session` no retorno diz se a confirmação de
   * email está desabilitada no projeto: vem preenchida quando o Supabase já
   * loga o usuário no próprio signUp, `null` quando ele precisa confirmar o
   * email antes — Cadastro.tsx decide a mensagem pós-cadastro com isso, sem
   * precisar saber esse toggle de antemão.
   */
  async function signUp(
    email: string,
    password: string,
    metadata?: Record<string, string>,
  ): Promise<AuthResult & { session: Session | null }> {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      ...(metadata ? { options: { data: metadata } } : {}),
    })
    return { error: error?.message ?? null, session: data?.session ?? null }
  }

  async function signOut() {
    await supabase.auth.signOut()
    guardarCadastro(null)
    sessionStorage.removeItem('wrapos_perfil_ativo')
    for (const k of Object.keys(sessionStorage)) {
      if (k.startsWith(VIEW_STATE_PREFIX)) sessionStorage.removeItem(k)
    }
    window.location.href = '/'
  }

  return { user, usuario, loading, signIn, signUp, signOut }
}
