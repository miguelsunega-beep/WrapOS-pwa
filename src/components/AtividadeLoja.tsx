import {
  Banknote, ClipboardList, FileText, KeyRound, Loader2, Lock, Package, Search, User,
} from 'lucide-react'
import { useAtividadeLoja, PERIODOS, type EventoNaTela } from '../hooks/useHistorico'
import { TIPOS_HISTORICO, type TipoHistorico } from '../lib/historico'
import { MiniAvatar, AntesDepois } from './HistoricoPecas'

/** Equipe → Atividade (só o dono, só no computador). Quem grava é o banco (migration 029). */

const ICONE: Record<TipoHistorico, typeof ClipboardList> = {
  os: ClipboardList, dinheiro: Banknote, orcamento: FileText, cliente: User, estoque: Package, acesso: KeyRound,
}

function corDoIcone(e: EventoNaTela) {
  if (e.grave) return 'var(--wrap-danger)'
  if (e.tipo === 'dinheiro') return 'var(--wrap-ok)'
  if (e.tipo === 'acesso') return 'var(--wrap-ambar)'
  return 'var(--wrap-accent)'
}

const campo = 'bg-surface-700 border border-ui-border rounded-[10px] px-3 py-2 text-sm text-ui-text focus:outline-none'

export function AtividadeLoja() {
  const a = useAtividadeLoja()

  const chip = (ativo: boolean) => ativo
    ? { backgroundColor: 'rgb(var(--wrap-accent-fundo-rgb) / 0.12)', color: 'var(--wrap-accent)', border: '1px solid rgb(var(--wrap-accent-rgb) / 0.30)' }
    : { color: 'var(--wrap-muted)', border: '1px solid var(--wrap-border)' }

  return (
    <div className="space-y-4 max-w-5xl">
      {/* Filtros */}
      <div className="rounded-[14px] border border-ui-border bg-surface-800 p-4 space-y-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex-1 min-w-[240px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={a.busca} onChange={e => a.setBusca(e.target.value)}
              placeholder="Buscar por OS, cliente, placa ou pessoa…"
              className={`${campo} w-full pl-9 placeholder-gray-500`}
            />
          </div>
          <select value={a.pessoa} onChange={e => a.setPessoa(e.target.value)} className={`${campo} w-52`} aria-label="Pessoa">
            <option value="">Todo mundo</option>
            {a.pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
          <div className="flex items-center gap-1 p-1 rounded-[10px] bg-surface-700 border border-ui-border">
            {PERIODOS.map(p => (
              <button
                key={p.id} onClick={() => a.setPeriodo(p.id)}
                className="px-2.5 py-1 rounded-lg text-[12px] font-semibold transition-colors"
                style={a.periodo === p.id
                  ? { background: 'var(--wrap-surface)', color: 'var(--wrap-text)', boxShadow: '0 1px 2px rgba(0,0,0,.08)' }
                  : { color: 'var(--wrap-muted)' }}
              >{p.nome}</button>
            ))}
          </div>
        </div>
        {a.periodo === 'datas' && (
          <div className="flex items-center gap-2 text-[13px] text-gray-500">
            De <input type="date" value={a.de} onChange={e => a.setDe(e.target.value)} className={campo} />
            até <input type="date" value={a.ate} onChange={e => a.setAte(e.target.value)} className={campo} />
          </div>
        )}
        <div className="flex items-center gap-1.5 flex-wrap">
          {TIPOS_HISTORICO.map(t => (
            <button key={t.id} onClick={() => a.setTipo(t.id)} className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium transition-all" style={chip(a.tipo === t.id)}>
              {t.nome}
            </button>
          ))}
          {!a.carregando && (
            <span className="ml-auto text-[12px] text-gray-500">
              {a.total}{a.temMais ? '+' : ''} {a.total === 1 ? 'ação' : 'ações'}
            </span>
          )}
        </div>
      </div>

      {/* Lista por dia */}
      {a.carregando ? (
        <div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-accent" /></div>
      ) : a.porDia.length === 0 ? (
        <div className="rounded-[14px] border border-ui-border bg-surface-800 py-12 px-6 text-center">
          <p className="text-[14px] font-semibold text-ui-text">Nada registrado nesse período</p>
          <p className="text-[12.5px] text-gray-500 mt-1">O histórico começou a contar em 16/12/2026. Tente outro período ou tire algum filtro.</p>
        </div>
      ) : (
        a.porDia.map(g => (
          <section key={g.dia}>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-500 mb-2">
              {g.titulo} · {g.eventos.length}
            </p>
            <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
              {g.eventos.map(e => {
                const Icone = ICONE[e.tipo] ?? ClipboardList
                const temLink = e.alvoTipo === 'os' && !!e.alvoId && !!e.alvoRotulo
                const mostraAlvo = !!e.alvoRotulo && (e.alvoTipo === 'os' || e.alvoTipo === 'orcamento')
                return (
                  <div
                    key={e.id}
                    className="grid items-center gap-4 px-4 py-3 hover:bg-surface-700 transition-colors"
                    style={{ gridTemplateColumns: '48px 190px 1fr auto' }}
                  >
                    <span className="text-[13px] font-semibold tabular-nums text-gray-500">{e.hora}</span>
                    <span className="flex items-center gap-2 min-w-0">
                      <MiniAvatar nome={e.quem} />
                      <span className="text-[13px] font-semibold text-ui-text truncate">{e.quem}</span>
                    </span>
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'var(--wrap-surface2)', color: corDoIcone(e) }}>
                        <Icone size={14} />
                      </span>
                      <span className="text-[13px] leading-snug min-w-0" style={{ color: e.grave ? 'var(--wrap-danger)' : 'var(--wrap-text)' }}>
                        {e.texto}<AntesDepois antes={e.antes} depois={e.depois} />
                        {e.detalhe && <span className="block text-[11.5px] text-gray-500 truncate">{e.detalhe}</span>}
                      </span>
                    </span>
                    {mostraAlvo ? (
                      temLink ? (
                        <button
                          onClick={() => a.abrirAlvo(e)}
                          className="px-2.5 py-1 rounded-lg text-[12px] font-semibold whitespace-nowrap hover:opacity-80"
                          style={{ color: 'var(--wrap-accent)', background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.08)' }}
                        >
                          {e.alvoRotulo} →
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg text-[12px] font-semibold whitespace-nowrap text-gray-500" style={{ background: 'var(--wrap-surface2)' }}>
                          {e.alvoRotulo}
                        </span>
                      )
                    ) : <span />}
                  </div>
                )
              })}
            </div>
          </section>
        ))
      )}

      {!a.carregando && (
        <div className="flex items-center justify-between gap-4 pt-1">
          <p className="text-[12px] text-gray-500 flex items-center gap-1.5">
            <Lock size={13} /> Fica guardado por 12 meses. Ninguém consegue editar nem apagar. Só você vê esta tela.
          </p>
          {a.temMais && (
            <button
              onClick={a.carregarMais} disabled={a.carregandoMais}
              className="shrink-0 text-[12.5px] font-semibold px-3 py-1.5 rounded-lg border border-ui-border text-ui-text bg-surface-800 disabled:opacity-60"
            >
              {a.carregandoMais ? 'Carregando…' : 'Carregar mais antigos'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
