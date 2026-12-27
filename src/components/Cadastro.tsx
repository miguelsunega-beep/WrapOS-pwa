import { useEffect, useState, FormEvent } from 'react'
import { Film, Loader2, CheckCircle2, MailCheck } from 'lucide-react'
import { PasswordInput } from './PasswordInput'
import { useAuth } from '../hooks/useAuth'
import { SENHA_REGRA_TEXTO, traduzirErroSenha, validarSenha } from '../lib/senha'
import { supabase } from '../lib/supabase'
import { limparCodigo } from '../lib/assinatura'

type Status = 'formulario' | 'verifique_email' | 'sucesso'

/**
 * Cadastro self-serve: cliente cria a própria loja+conta sem ninguém do lado
 * WrapOS ver ou definir a senha. `nome_loja`/`nome_usuario` vão como metadata
 * pro `supabase.auth.signUp()` — a trigger `handle_novo_usuario()` (migration
 * 023) lê esse metadata e provisiona `lojas`+`usuarios` (role OWNER)
 * automaticamente. O código (`codigo_teste`, opcional, vem pronto no link
 * `/cadastro?codigo=...`) define os dias de teste grátis (migration 031).
 */
export function Cadastro() {
  const { signUp } = useAuth()
  const [nomeLoja, setNomeLoja] = useState('')
  const [nomeUsuario, setNomeUsuario] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [confirmarSenha, setConfirmarSenha] = useState('')
  const [codigo, setCodigo] = useState(() => limparCodigo(new URLSearchParams(window.location.search).get('codigo') ?? ''))
  const [diasDoCodigo, setDiasDoCodigo] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<Status>('formulario')

  const inputCls = 'w-full bg-surface-700 border border-ui-border rounded-lg px-3 py-2.5 text-sm text-ui-text placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors'

  // Código que veio no link ou acabou de ser digitado: já mostra quantos dias ele dá
  useEffect(() => {
    setDiasDoCodigo(null)
    if (codigo.length < 3) return
    let vivo = true
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('ver_codigo_teste', { p_codigo: codigo })
      if (vivo && typeof data === 'number') setDiasDoCodigo(data)
    }, 400)
    return () => { vivo = false; clearTimeout(t) }
  }, [codigo])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const erroSenha = validarSenha(senha)
    if (erroSenha) {
      setError(erroSenha)
      return
    }
    if (senha !== confirmarSenha) {
      setError('As senhas não coincidem.')
      return
    }

    setSubmitting(true)
    if (codigo) {
      const { data, error: erroCodigo } = await supabase.rpc('ver_codigo_teste', { p_codigo: codigo })
      if (erroCodigo || typeof data !== 'number') {
        setSubmitting(false)
        setError(erroCodigo
          ? 'Não deu pra conferir o código agora. Tente de novo em instantes.'
          : 'Esse código não vale mais ou está errado. Confira ou deixe o campo vazio.')
        return
      }
    }
    const { error: err, session } = await signUp(email, senha, {
      nome_loja: nomeLoja.trim(),
      nome_usuario: nomeUsuario.trim(),
      ...(codigo ? { codigo_teste: codigo } : {}),
    })
    setSubmitting(false)

    if (err) {
      setError(
        /already registered|already exists|user already/i.test(err)
          ? 'Este email já está cadastrado. Faça login ou recupere sua senha.'
          : traduzirErroSenha(err) ?? 'Não foi possível criar sua conta. Tente novamente em instantes.'
      )
      return
    }

    if (session) {
      // Confirmação de email desabilitada no projeto: signUp já deixou o
      // usuário logado. Manda pra "/" — ProtectedRoute já acha a linha de
      // usuarios (criada pela trigger na mesma transação) e libera o app.
      setStatus('sucesso')
      setTimeout(() => { window.location.href = '/' }, 2000)
    } else {
      setStatus('verifique_email')
    }
  }

  return (
    <div className="min-h-app bg-surface-900 flex flex-col items-center justify-center p-6">
      <div className="flex items-center gap-2.5 mb-8">
        <div className="w-10 h-10 bg-accent rounded-xl flex items-center justify-center shrink-0">
          <Film size={20} className="text-white" />
        </div>
        <div className="flex items-baseline gap-0.5">
          <span className="text-2xl font-bold font-display text-ui-text tracking-tight">Wrap</span>
          <span className="text-2xl font-bold font-display text-accent tracking-tight">OS</span>
        </div>
      </div>

      <div className="w-full max-w-sm bg-surface-800 border border-ui-border rounded-xl p-6 sm:p-7">
        {status === 'verifique_email' && (
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-4 bg-accent/10 rounded-xl flex items-center justify-center">
              <MailCheck size={22} className="text-accent" />
            </div>
            <h1 className="text-lg font-semibold text-ui-text mb-1">Confira seu email</h1>
            <p className="text-gray-500 text-sm mb-6">
              Enviamos um link de confirmação para <span className="text-ui-text">{email}</span>. Confirme o email e depois faça login normalmente.
            </p>
            <a
              href="/"
              className="block w-full py-2.5 text-sm font-medium bg-accent text-white rounded-lg hover:opacity-90 transition-all"
            >
              Voltar para login
            </a>
          </div>
        )}

        {status === 'sucesso' && (
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-4 bg-emerald-500/10 rounded-xl flex items-center justify-center">
              <CheckCircle2 size={22} className="text-emerald-400" />
            </div>
            <h1 className="text-lg font-semibold text-ui-text mb-1">Conta criada!</h1>
            <p className="text-gray-500 text-sm">Entrando na sua loja...</p>
          </div>
        )}

        {status === 'formulario' && (
          <>
            <h1 className="text-lg font-semibold text-ui-text mb-1">Criar conta</h1>
            <p className="text-gray-500 text-sm mb-6">Teste o WrapOS de graça, sem cartão</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1.5">Nome da loja</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={nomeLoja}
                  onChange={e => setNomeLoja(e.target.value)}
                  placeholder="Ex: Wrap Premium Envelopamentos"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1.5">Seu nome</label>
                <input
                  type="text"
                  required
                  value={nomeUsuario}
                  onChange={e => setNomeUsuario(e.target.value)}
                  placeholder="Seu nome completo"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1.5">Senha</label>
                <PasswordInput
                  required
                  value={senha}
                  onChange={e => setSenha(e.target.value)}
                  placeholder="Crie uma senha"
                  className={inputCls}
                />
                <p className="mt-1.5 text-[11px] text-gray-500">{SENHA_REGRA_TEXTO}</p>
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1.5">Confirmar senha</label>
                <PasswordInput
                  required
                  value={confirmarSenha}
                  onChange={e => setConfirmarSenha(e.target.value)}
                  placeholder="Repita a senha"
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs text-gray-500 mb-1.5" htmlFor="codigo-teste">Código (se você recebeu um)</label>
                <input
                  id="codigo-teste"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  value={codigo}
                  onChange={e => setCodigo(limparCodigo(e.target.value))}
                  placeholder="Ex: LOJA30"
                  className={inputCls}
                />
                <p className={`mt-1.5 text-[13px] ${diasDoCodigo ? 'font-semibold text-emerald-400' : 'text-gray-500'}`}>
                  {diasDoCodigo ? `${diasDoCodigo} dias grátis pra testar tudo.` : 'Sem código, você testa tudo por 15 dias.'}
                </p>
              </div>

              {error && <p className="text-xs text-red-400">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-medium bg-accent text-white rounded-lg hover:opacity-90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting && <Loader2 size={14} className="animate-spin" />}
                Criar conta
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-ui-border text-center">
              <a href="/" className="text-xs text-gray-500 hover:text-accent transition-colors">
                Já tem conta? Entrar
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
