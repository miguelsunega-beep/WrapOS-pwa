import { useParams } from 'react-router-dom'
import { Check, CheckCircle2, Film, Link2Off, Loader2, MailCheck, X } from 'lucide-react'
import { PasswordInput } from './PasswordInput'
import { useAceitarConvite } from '../hooks/useAceitarConvite'
import { infoPermissao } from '../lib/permissoes'
import { SENHA_REGRA_TEXTO } from '../lib/senha'

const inputCls = 'w-full bg-surface-700 border border-ui-border rounded-[10px] px-3 py-2.5 text-sm text-ui-text placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors'
const labelCls = 'block text-xs font-medium text-gray-500 mb-1.5'

const MOTIVO: Record<string, { titulo: string; texto: string }> = {
  vencido:     { titulo: 'Esse convite venceu',          texto: 'O link valia 7 dias. Peça um novo pro responsável da loja.' },
  usado:       { titulo: 'Esse convite já foi usado',     texto: 'Se a conta é sua, é só entrar com seu e-mail e senha.' },
  cancelado:   { titulo: 'Esse convite foi cancelado',    texto: 'Fale com o responsável da loja se precisar de acesso.' },
  inexistente: { titulo: 'Convite não encontrado',        texto: 'Confira se o link chegou inteiro, ou peça um novo pro responsável da loja.' },
}

/** /convite/:token — o funcionário cria a conta dele dentro da loja que o convidou. */
export function AceitarConvite() {
  const { token = '' } = useParams()
  const c = useAceitarConvite(token)
  // O que a pessoa vai poder fazer, em linhas curtas (o pátio é de todo mundo)
  const pode = c.convite ? ['Ver o pátio e avançar a etapa dos carros', ...c.convite.permissoes.map(p => infoPermissao(p).nome)] : []
  // Financeiro exige "ver valores", então sem valores também não tem financeiro
  const naoVe = !c.convite ? null
    : !c.convite.permissoes.includes('valores') ? 'Não vê preços nem o Financeiro'
    : !c.convite.permissoes.includes('financeiro') ? 'Não vê o Financeiro'
    : null

  return (
    <div className="min-h-app bg-surface-900 flex flex-col items-center justify-center p-5 py-8">
      <div className="flex items-center gap-2.5 mb-6">
        <div className="w-9 h-9 bg-accent rounded-xl flex items-center justify-center shrink-0">
          <Film size={18} className="text-white" />
        </div>
        <div className="flex items-baseline gap-0.5">
          <span className="text-xl font-bold font-display text-ui-text tracking-tight">Wrap</span>
          <span className="text-xl font-bold font-display text-accent tracking-tight">OS</span>
        </div>
      </div>

      <div className="w-full max-w-sm bg-surface-800 border border-ui-border rounded-2xl p-6">
        {c.situacao === 'carregando' && (
          <div className="flex justify-center py-10"><Loader2 size={22} className="animate-spin text-accent" /></div>
        )}

        {c.situacao !== 'carregando' && c.situacao !== 'valido' && !c.pronto && (
          <div className="text-center">
            <div className="w-12 h-12 mx-auto mb-4 bg-surface-600 rounded-xl flex items-center justify-center">
              <Link2Off size={22} className="text-gray-500" />
            </div>
            <h1 className="text-lg font-bold text-ui-text mb-1.5">{MOTIVO[c.situacao].titulo}</h1>
            <p className="text-gray-500 text-sm mb-6">{MOTIVO[c.situacao].texto}</p>
            <a href="/" className="block w-full py-2.5 text-sm font-semibold bg-accent text-white rounded-xl">Ir pro login</a>
          </div>
        )}

        {c.pronto && (
          <div className="text-center py-2">
            <div className="w-12 h-12 mx-auto mb-4 bg-emerald-500/10 rounded-xl flex items-center justify-center">
              {c.confirmarEmail ? <MailCheck size={22} className="text-accent" /> : <CheckCircle2 size={22} className="text-emerald-400" />}
            </div>
            <h1 className="text-lg font-bold text-ui-text mb-1">{c.confirmarEmail ? 'Confira seu e-mail' : 'Pronto, você está na equipe!'}</h1>
            <p className="text-gray-500 text-sm">
              {c.confirmarEmail
                ? 'Mandamos um link de confirmação. Depois de confirmar, é só entrar com seu e-mail e senha.'
                : `Entrando na ${c.convite?.nomeLoja ?? 'loja'}...`}
            </p>
          </div>
        )}

        {c.situacao === 'valido' && c.convite && !c.pronto && (
          c.jaLogado ? (
            <div className="text-center">
              <h1 className="text-lg font-bold text-ui-text mb-1.5">Você já está conectado</h1>
              <p className="text-gray-500 text-sm mb-1">
                Este aparelho está com a conta <span className="text-ui-text font-medium break-all">{c.emailLogado}</span>.
              </p>
              <p className="text-gray-500 text-sm mb-6">O convite é pra outra pessoa criar a conta dela. Se for você mesmo, saia e continue.</p>
              <button onClick={c.sair} className="w-full py-2.5 text-sm font-semibold bg-accent text-white rounded-xl mb-2">Sair e continuar</button>
              <a href="/" className="block w-full py-2.5 text-sm font-semibold text-gray-500">Voltar pro sistema</a>
            </div>
          ) : (
            <>
              <p className="text-[12px] font-semibold uppercase tracking-widest text-gray-500">Convite</p>
              <h1 className="text-[19px] font-extrabold text-ui-text leading-snug mt-1">
                A {c.convite.nomeLoja} te chamou pra equipe
              </h1>

              <div className="mt-4 rounded-[12px] p-3.5" style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.06)', border: '1px solid rgb(var(--wrap-accent-rgb) / 0.18)' }}>
                <p className="text-[13px] text-ui-text">
                  {c.convite.nomeAcesso === 'Personalizado' ? 'No sistema, você vai poder:' : <>Você vai entrar como <b>{c.convite.nomeAcesso}</b>. Vai poder:</>}
                </p>
                <div className="mt-2 space-y-1">
                  {pode.map(f => (
                    <p key={f} className="flex items-start gap-1.5 text-[12.5px] text-ui-text">
                      <Check size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--wrap-ok)' }} /> {f}
                    </p>
                  ))}
                  {naoVe && (
                    <p className="flex items-start gap-1.5 text-[12.5px] text-gray-500">
                      <X size={13} className="mt-0.5 shrink-0" /> {naoVe}
                    </p>
                  )}
                </div>
              </div>

              <form onSubmit={c.enviar} className="space-y-3.5 mt-5">
                <div>
                  <label className={labelCls}>Seu nome</label>
                  <input required value={c.nome} onChange={e => c.setNome(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Seu e-mail</label>
                  <input type="email" required value={c.email} onChange={e => c.setEmail(e.target.value)} placeholder="voce@exemplo.com" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Crie uma senha</label>
                  <PasswordInput required value={c.senha} onChange={e => c.setSenha(e.target.value)} placeholder="Sua senha" className={inputCls} />
                  <p className="mt-1.5 text-[11px] text-gray-500">{SENHA_REGRA_TEXTO}</p>
                </div>
                <div>
                  <label className={labelCls}>Confirmar senha</label>
                  <PasswordInput required value={c.confirmar} onChange={e => c.setConfirmar(e.target.value)} placeholder="Repita a senha" className={inputCls} />
                </div>

                {c.erro && <p className="text-[13px] text-red-400">{c.erro}</p>}

                <button
                  type="submit"
                  disabled={c.enviando}
                  className="w-full flex items-center justify-center gap-2 py-3 text-[15px] font-bold bg-accent text-white rounded-xl disabled:opacity-50"
                >
                  {c.enviando && <Loader2 size={15} className="animate-spin" />}
                  Entrar na equipe
                </button>
                <p className="text-[11.5px] text-gray-500 text-center">A senha é só sua. Nem o dono da loja fica sabendo.</p>
              </form>
            </>
          )
        )}
      </div>
    </div>
  )
}
