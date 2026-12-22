import { useState } from 'react'
import {
  Check, ChevronRight, Clock, Copy, KeyRound, Loader2, MessageCircle, ShieldCheck, UserPlus, UserX,
} from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'
import { PainelPermissoes } from './PainelPermissoes'
import {
  iniciais, linkDoConvite, linkWhatsApp, mensagemConvite, useAcessos,
  type Acesso, type ConvitePendente,
} from '../hooks/useAcessos'
import { MODELOS, nomeDoAcesso, type Permissao } from '../lib/permissoes'

function ChipAcesso({ nome }: { nome: string }) {
  const dono = nome === 'Dono'
  return (
    <span
      className="shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold"
      style={dono
        ? { background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.12)', color: 'var(--wrap-accent)' }
        : { background: 'var(--wrap-surface2)', color: 'var(--wrap-text)' }}
    >
      {nome}
    </span>
  )
}

function Avatar({ nome, apagado }: { nome: string; apagado?: boolean }) {
  return (
    <div
      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[13px] font-bold"
      style={apagado
        ? { background: 'var(--wrap-surface2)', color: 'var(--wrap-muted)' }
        : { background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.14)', color: 'var(--wrap-accent)' }}
    >
      {iniciais(nome)}
    </div>
  )
}

const tituloSecao = 'text-[11px] font-semibold uppercase tracking-widest text-gray-500 mb-2 flex items-center gap-1.5'
const caixa = 'rounded-[14px] border border-ui-border bg-surface-700 divide-y divide-ui-border overflow-hidden'
const inputCls = 'w-full bg-surface-700 border border-ui-border rounded-[10px] px-3 py-2.5 text-sm text-ui-text placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors'
const labelCls = 'block text-[12px] font-semibold text-gray-500 mb-1.5'

function SeletorInstalador({ valor, onChange, opcoes }: {
  valor: string | null; onChange: (id: string | null) => void; opcoes: { id: string; nome: string }[]
}) {
  if (opcoes.length === 0) return null
  return (
    <div>
      <label className={labelCls}>É um dos instaladores da equipe? <span className="font-normal">(opcional)</span></label>
      <select value={valor ?? ''} onChange={e => onChange(e.target.value || null)} className={inputCls}>
        <option value="">Não está na lista</option>
        {opcoes.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
      </select>
      <p className="text-[11.5px] text-gray-500 mt-1">Liga o login dele ao cadastro de instalador que você já tem (comissão e carga da equipe).</p>
    </div>
  )
}

export function AcessosEquipe() {
  const a = useAcessos()

  // ── Convite ──
  const [convidarAberto, setConvidarAberto] = useState(false)
  const [nome, setNome] = useState('')
  const PADRAO = MODELOS.find(m => m.id === 'atendente')!.permissoes
  const [permissoes, setPermissoes] = useState<Permissao[]>(PADRAO)
  const [instaladorId, setInstaladorId] = useState<string | null>(null)
  const [pronto, setPronto] = useState<ConvitePendente | null>(null)

  const abrirConvite = () => { setNome(''); setPermissoes([...PADRAO]); setInstaladorId(null); setPronto(null); setConvidarAberto(true) }
  const gerar = async () => {
    const c = await a.criarConvite(nome, permissoes, instaladorId)
    if (c) setPronto(c)
  }

  // ── Detalhe de um acesso ──
  const [aberto, setAberto] = useState<Acesso | null>(null)
  const [edPermissoes, setEdPermissoes] = useState<Permissao[]>([])
  const [edInstalador, setEdInstalador] = useState<string | null>(null)
  const [confirmarTirar, setConfirmarTirar] = useState(false)
  const [senha, setSenha] = useState<'nada' | 'mandando' | 'mandado'>('nada')

  const abrirAcesso = (ac: Acesso) => {
    setAberto(ac); setEdPermissoes([...ac.permissoes]); setEdInstalador(ac.instaladorId); setConfirmarTirar(false); setSenha('nada')
  }
  const mudouAcesso = aberto && (
    edPermissoes.join() !== aberto.permissoes.join() || edInstalador !== aberto.instaladorId)

  const linhaConvite = (c: ConvitePendente) => {
    const vencido = c.dias <= 0
    return (
      <div key={c.id} className="p-3.5 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: 'var(--wrap-surface2)', color: 'var(--wrap-muted)' }}>
            <Clock size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold text-ui-text truncate">{c.nome}</p>
            <p className="text-[12px]" style={{ color: vencido ? 'var(--wrap-danger)' : 'var(--wrap-muted)' }}>
              {vencido ? 'Convite vencido' : c.dias === 1 ? 'Ainda não aceitou · vence amanhã' : `Ainda não aceitou · vence em ${c.dias} dias`}
            </p>
          </div>
          <ChipAcesso nome={c.nomeAcesso} />
        </div>
        <div className="flex gap-2">
          {!vencido && (
            <>
              <a
                href={linkWhatsApp(mensagemConvite(c.nome, a.nomeLoja, c.token))}
                target="_blank" rel="noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-[13px] font-semibold bg-surface-600 border border-ui-border text-ui-text"
              >
                <MessageCircle size={15} /> WhatsApp
              </a>
              <button onClick={() => a.copiarLink(c.token)} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-[10px] text-[13px] font-semibold bg-surface-600 border border-ui-border text-ui-text">
                <Copy size={15} /> Copiar link
              </button>
            </>
          )}
          <button onClick={() => a.cancelarConvite(c.id)} className={`${vencido ? 'flex-1' : ''} inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[10px] text-[13px] font-semibold`} style={{ color: 'var(--wrap-danger)' }}>
            {vencido ? 'Apagar convite' : 'Cancelar'}
          </button>
        </div>
      </div>
    )
  }

  if (a.carregando) {
    return <div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-accent" /></div>
  }

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Como funciona + convidar */}
      <div className="rounded-[14px] p-4 md:p-5 flex flex-col md:flex-row md:items-center gap-4" style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.06)', border: '1px solid rgb(var(--wrap-accent-rgb) / 0.18)' }}>
        <div className="flex items-start gap-3 flex-1">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.14)', color: 'var(--wrap-accent)' }}>
            <KeyRound size={19} />
          </div>
          <div>
            <p className="text-[14px] font-bold text-ui-text">Cada pessoa com o próprio login</p>
            <p className="text-[12.5px] text-gray-500 mt-0.5">
              Você convida, escolhe o que cada um pode fazer e tira o acesso quando quiser. Ninguém fica sabendo a senha de ninguém.
            </p>
          </div>
        </div>
        <Button onClick={abrirConvite} size="lg" className="max-md:w-full shrink-0"><UserPlus size={16} /> Convidar pessoa</Button>
      </div>

      {/* Na loja */}
      <section>
        <p className={tituloSecao}><ShieldCheck size={12} /> Na loja · {a.ativos.length}</p>
        <div className={caixa}>
          {a.ativos.map(ac => {
            const inst = a.nomeInstalador(ac.instaladorId)
            const clicavel = !ac.dono
            const conteudo = (
              <>
                <Avatar nome={ac.nome} />
                <div className="min-w-0 flex-1 text-left">
                  <p className="text-[14px] font-bold text-ui-text truncate">
                    {ac.nome}{ac.voce && <span className="font-medium text-gray-500"> (você)</span>}
                  </p>
                  <p className="text-[12px] text-gray-500 truncate">{ac.email}{inst ? ` · instalador ${inst}` : ''}</p>
                </div>
                <ChipAcesso nome={ac.nomeAcesso} />
                {clicavel && <ChevronRight size={17} className="shrink-0" style={{ color: 'var(--wrap-muted)' }} />}
              </>
            )
            return clicavel ? (
              <button key={ac.id} onClick={() => abrirAcesso(ac)} className="w-full p-3.5 flex items-center gap-3 hover:bg-surface-600 transition-colors">{conteudo}</button>
            ) : (
              <div key={ac.id} className="p-3.5 flex items-center gap-3">{conteudo}</div>
            )
          })}
          {a.ativos.length === 1 && (
            <div className="p-4 text-center text-[12.5px] text-gray-500">Só você por enquanto. Convide quem trabalha com você.</div>
          )}
        </div>
      </section>

      {/* Convites */}
      {a.convites.length > 0 && (
        <section>
          <p className={tituloSecao}><Clock size={12} /> Convites enviados · {a.convites.length}</p>
          <div className={caixa}>{a.convites.map(linhaConvite)}</div>
        </section>
      )}

      {/* Sem acesso */}
      {a.desativados.length > 0 && (
        <section>
          <p className={tituloSecao}><UserX size={12} /> Sem acesso · {a.desativados.length}</p>
          <div className={caixa}>
            {a.desativados.map(ac => (
              <button key={ac.id} onClick={() => abrirAcesso(ac)} className="w-full p-3.5 flex items-center gap-3 hover:bg-surface-600 transition-colors text-left">
                <Avatar nome={ac.nome} apagado />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-bold text-gray-500 truncate">{ac.nome}</p>
                  <p className="text-[12px] text-gray-500 truncate">Acesso tirado · era {ac.nomeAcesso}</p>
                </div>
                <ChevronRight size={17} className="shrink-0" style={{ color: 'var(--wrap-muted)' }} />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ── Convidar ── */}
      <Modal isOpen={convidarAberto} onClose={() => setConvidarAberto(false)} title={pronto ? 'Convite pronto' : 'Convidar pessoa'} size="md">
        {!pronto ? (
          <div className="space-y-4">
            <div>
              <label className={labelCls}>Nome</label>
              <input value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: Rafael Souza" className={inputCls} autoFocus />
            </div>
            <div>
              <label className={labelCls}>O que ele pode fazer no sistema?</label>
              <PainelPermissoes valor={permissoes} onChange={setPermissoes} />
            </div>
            <SeletorInstalador valor={instaladorId} onChange={setInstaladorId} opcoes={a.instaladoresLivres()} />
            <div className="flex justify-end gap-2 pt-3 border-t border-ui-border">
              <Button variant="secondary" onClick={() => setConvidarAberto(false)}>Cancelar</Button>
              <Button onClick={gerar} disabled={!nome.trim() || a.salvando}>
                {a.salvando ? <Loader2 size={15} className="animate-spin" /> : <UserPlus size={15} />} Gerar convite
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--wrap-ok)' }}>
                <Check size={22} strokeWidth={2.6} />
              </div>
              <p className="text-[14px] text-ui-text pt-0.5">
                Manda esse link pro <b>{pronto.nome.split(' ')[0]}</b>. Ele cria o e-mail e a senha dele e já entra na loja {pronto.nomeAcesso === 'Personalizado'
                  ? 'com as permissões que você escolheu' : <>como <b>{pronto.nomeAcesso}</b></>}.
              </p>
            </div>
            <div className="rounded-[10px] px-3 py-2.5 text-[13px] font-medium break-all" style={{ background: 'var(--wrap-surface2)', border: '1px solid var(--wrap-border)', color: 'var(--wrap-text)' }}>
              {linkDoConvite(pronto.token)}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <a
                href={linkWhatsApp(mensagemConvite(pronto.nome, a.nomeLoja, pronto.token))}
                target="_blank" rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 h-11 rounded-[10px] text-[14px] font-bold text-white"
                style={{ background: '#1faa59' }}
              >
                <MessageCircle size={17} /> Enviar no WhatsApp
              </a>
              <Button variant="secondary" size="lg" onClick={() => a.copiarLink(pronto.token)}><Copy size={16} /> Copiar link</Button>
            </div>
            <p className="text-[12px] text-gray-500 text-center">O link vale 7 dias e só pode ser usado uma vez.</p>
            <div className="flex justify-end pt-3 border-t border-ui-border">
              <Button variant="secondary" onClick={() => setConvidarAberto(false)}>Fechar</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ── Detalhe do acesso ── */}
      <Modal isOpen={!!aberto} onClose={() => setAberto(null)} title={aberto?.nome ?? ''} size="md">
        {aberto && !confirmarTirar && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <Avatar nome={aberto.nome} apagado={!aberto.ativo} />
              <div className="min-w-0">
                <p className="text-[13px] text-ui-text truncate">{aberto.email}</p>
                <p className="text-[12px] text-gray-500">
                  {aberto.ativo ? 'Na loja' : 'Sem acesso'} desde {aberto.desde.split('-').reverse().join('/')}
                </p>
              </div>
            </div>

            {aberto.ativo ? (
              <>
                <div>
                  <label className={labelCls}>O que ele pode fazer · <span className="text-ui-text">{nomeDoAcesso(false, edPermissoes)}</span></label>
                  <PainelPermissoes valor={edPermissoes} onChange={setEdPermissoes} />
                </div>
                <SeletorInstalador valor={edInstalador} onChange={setEdInstalador} opcoes={a.instaladoresLivres(aberto.instaladorId)} />
                <div className="rounded-xl border border-ui-border p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-ui-text">Esqueceu a senha?</p>
                    <p className="text-[12px] text-gray-500">
                      {senha === 'mandado'
                        ? `Link mandado pra ${aberto.email}. Peça pra ${aberto.nome.split(' ')[0]} abrir o email (olhe o spam também).`
                        : `Mande um link pro email de ${aberto.nome.split(' ')[0]} criar uma senha nova. Você não vê nem escolhe a senha.`}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    disabled={senha !== 'nada'}
                    onClick={async () => {
                      setSenha('mandando')
                      setSenha(await a.mandarLinkSenha(aberto) ? 'mandado' : 'nada')
                    }}
                  >
                    {senha === 'mandando' ? <Loader2 size={15} className="animate-spin" />
                      : senha === 'mandado' ? <Check size={15} /> : <KeyRound size={15} />}
                    {senha === 'mandado' ? 'Link mandado' : 'Mandar link de senha'}
                  </Button>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2 pt-3 border-t border-ui-border">
                  <Button variant="danger" onClick={() => setConfirmarTirar(true)}><UserX size={15} /> Tirar acesso</Button>
                  <Button
                    disabled={!mudouAcesso || a.salvando}
                    onClick={async () => {
                      if (await a.alterarAcesso(aberto, { permissoes: edPermissoes, instaladorId: edInstalador })) setAberto(null)
                    }}
                  >Salvar</Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-[13px] text-gray-500">
                  {aberto.nome.split(' ')[0]} não entra mais no sistema. O que ele fez continua registrado com o nome dele.
                </p>
                <div className="flex justify-end gap-2 pt-3 border-t border-ui-border">
                  <Button variant="secondary" onClick={() => setAberto(null)}>Fechar</Button>
                  <Button
                    disabled={a.salvando}
                    onClick={async () => { if (await a.alterarAcesso(aberto, { ativo: true })) setAberto(null) }}
                  >Devolver acesso ({aberto.nomeAcesso})</Button>
                </div>
              </>
            )}
          </div>
        )}
        {aberto && confirmarTirar && (
          <div className="space-y-4">
            <p className="text-[15px] font-bold text-ui-text">Tirar o acesso de {aberto.nome.split(' ')[0]}?</p>
            <ul className="space-y-1.5 text-[13px] text-gray-500">
              <li>• Ele sai do sistema na hora, em qualquer celular ou computador.</li>
              <li>• Tudo que ele fez continua registrado com o nome dele.</li>
              <li>• Dá pra devolver o acesso depois, se precisar.</li>
            </ul>
            <div className="flex justify-end gap-2 pt-3 border-t border-ui-border">
              <Button variant="secondary" onClick={() => setConfirmarTirar(false)}>Voltar</Button>
              <Button
                variant="danger"
                disabled={a.salvando}
                onClick={async () => { if (await a.alterarAcesso(aberto, { ativo: false })) setAberto(null) }}
              ><UserX size={15} /> Tirar acesso</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
