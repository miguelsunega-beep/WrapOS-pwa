import { ReactNode, useState } from 'react'
import {
  ArrowDownRight, ArrowUpRight, ChevronDown, ChevronRight, Clock, Download, Eye, EyeOff, Minus, Plus, Trash2,
} from 'lucide-react'
import { Relatorios } from '../pages/Relatorios'
import type { useFinanceiro } from '../hooks/useFinanceiro'

interface FinanceiroMobileProps {
  fin:       ReturnType<typeof useFinanceiro>
  /** Gráfico dos últimos 6 meses — no celular ele mora na aba Relatórios. */
  grafico:   ReactNode
  onNovo:    (tipo: 'entrada' | 'saida') => void
  onExcluir: (id: string) => void
  /** Ausente = a pessoa não abre OS. */
  onAbrirOS?: (osId: string) => void
}

const ABAS = [
  { key: 'lancamentos', label: 'Lançamentos' },
  { key: 'relatorios',  label: 'Relatórios'  },
] as const

/** Financeiro no celular. Toda a conta vem pronta do useFinanceiro; aqui é só desenho. */
export function FinanceiroMobile({ fin, grafico, onNovo, onExcluir, onAbrirOS }: FinanceiroMobileProps) {
  const [aReceberAberto, setAReceberAberto] = useState(false)
  const [linhaAberta, setLinhaAberta]       = useState<string | null>(null)

  const oculto = fin.kpisOcultos ? 'blur-md select-none pointer-events-none' : ''
  const naLista = fin.aba === 'lancamentos'
  const pendentes = fin.ordensPendentes.length

  return (
    <div className="pb-6">
      <div className="px-4 pt-3.5 space-y-3">

        {/* Título + mês + ações */}
        <div className="flex items-start gap-1">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-ui-text">Financeiro</h1>
            {naLista && (
              <label className="relative inline-flex items-center text-accent">
                <select
                  value={fin.mesSel}
                  onChange={e => fin.setMesSel(e.target.value)}
                  aria-label="Mês"
                  className="appearance-none bg-transparent h-8 pr-6 font-bold cursor-pointer"
                >
                  {fin.meses.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
                <ChevronDown size={17} strokeWidth={2.2} className="absolute right-0 pointer-events-none" />
              </label>
            )}
          </div>
          {naLista && (
            <>
              <button
                onClick={() => fin.setKpisOcultos(o => !o)}
                aria-label={fin.kpisOcultos ? 'Mostrar valores' : 'Ocultar valores'}
                className="w-11 h-11 flex items-center justify-center text-gray-400"
              >
                {fin.kpisOcultos ? <EyeOff size={22} strokeWidth={1.8} /> : <Eye size={22} strokeWidth={1.8} />}
              </button>
              <button
                onClick={fin.exportarCsv}
                aria-label="Exportar planilha"
                className="w-11 h-11 -mr-2 flex items-center justify-center text-gray-400"
              >
                <Download size={22} strokeWidth={1.8} />
              </button>
            </>
          )}
        </div>

        {/* Lançamentos | Relatórios */}
        <div className="grid grid-cols-2 gap-0.5 p-[3px] rounded-[13px] bg-surface-500">
          {ABAS.map(a => (
            <button
              key={a.key}
              onClick={() => fin.setAba(a.key)}
              className={`h-[38px] rounded-[10px] text-[14px] font-bold transition-colors ${
                fin.aba === a.key ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-400'
              }`}
            >
              {a.label}
            </button>
          ))}
        </div>

        {naLista && (
          <>
            {/* Números do mês */}
            <div className="grid grid-cols-2 gap-2.5">
              {fin.kpisFinanceiro.map(k => (
                <div key={k.label} className="rounded-[14px] bg-surface-700 border border-ui-border shadow-card px-3.5 py-3 min-w-0">
                  <p className={`flex items-center gap-1.5 text-[13px] font-semibold ${
                    k.label === 'Receita Bruta' ? 'text-emerald-400' : k.label === 'Despesas' ? 'text-red-400' : 'text-gray-400'
                  }`}>
                    {k.label === 'Receita Bruta' && <ArrowUpRight size={16} strokeWidth={2.4} />}
                    {k.label === 'Despesas'      && <ArrowDownRight size={16} strokeWidth={2.4} />}
                    {k.label}
                  </p>
                  <p className={`mt-0.5 text-[22px] font-extrabold tracking-tight leading-snug truncate ${
                    k.value < 0 ? 'text-red-400' : 'text-ui-text'
                  } ${oculto}`}>
                    {k.valueStr}
                  </p>
                </div>
              ))}
            </div>

            {/* A receber */}
            {fin.aReceber > 0 && (
              <div className="rounded-[14px] bg-amber-500/15 text-amber-400 overflow-hidden">
                <button
                  onClick={() => setAReceberAberto(v => !v)}
                  aria-expanded={aReceberAberto}
                  className="w-full flex items-center gap-3 pl-3.5 pr-3 py-2.5 text-left"
                >
                  <Clock size={22} className="shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-bold leading-snug">A receber</span>
                    <span className="block text-[13px] font-medium">
                      {pendentes} {pendentes === 1 ? 'OS entregue sem pagar' : 'OS entregues sem pagar'}
                    </span>
                  </span>
                  <span className={`text-lg font-extrabold whitespace-nowrap ${oculto}`}>{fin.aReceberStr}</span>
                  <ChevronRight size={18} strokeWidth={2.2} className={`shrink-0 transition-transform ${aReceberAberto ? 'rotate-90' : ''}`} />
                </button>

                {aReceberAberto && (
                  <div className="px-3.5 pb-3 space-y-3">
                    {fin.ordensPendentes.map(os => (
                      <div key={os.id} className="flex items-center gap-3 pt-3 border-t border-amber-500/20">
                        <button
                          onClick={() => onAbrirOS?.(os.id)}
                          disabled={!onAbrirOS}
                          className="flex-1 min-w-0 min-h-[44px] text-left text-ui-text"
                        >
                          <span className="flex items-center gap-1 text-[14px] font-bold">
                            <span className="truncate">{os.clienteNome}</span>
                            {onAbrirOS && <ChevronRight size={15} className="shrink-0 text-gray-500" />}
                          </span>
                          <span className={`block text-[13px] font-medium ${oculto}`}>OS {os.numero}, {os.valorFormatado}</span>
                        </button>
                        <button
                          onClick={() => fin.confirmarRecebimentoOS(os.id)}
                          className="h-11 px-3.5 rounded-xl text-[14px] font-bold text-white shrink-0"
                          style={{ background: '#05785a' }}
                        >
                          Recebi
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Lançar */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => onNovo('entrada')}
                className="h-12 rounded-xl bg-surface-700 border border-[color:var(--wrap-border2)] flex items-center justify-center gap-2 text-[15px] font-bold text-ui-text active:bg-surface-600"
              >
                <Plus size={20} strokeWidth={2.6} className="text-emerald-400" /> Entrada
              </button>
              <button
                onClick={() => onNovo('saida')}
                className="h-12 rounded-xl bg-surface-700 border border-[color:var(--wrap-border2)] flex items-center justify-center gap-2 text-[15px] font-bold text-ui-text active:bg-surface-600"
              >
                <Minus size={20} strokeWidth={2.6} className="text-red-400" /> Saída
              </button>
            </div>

            {/* Lançamentos */}
            <div className="rounded-[14px] bg-surface-700 border border-ui-border shadow-card overflow-hidden">
              <div className="flex items-center justify-between px-3.5 pt-3 pb-2">
                <h2 className="text-[16px] font-extrabold text-ui-text">Lançamentos</h2>
                <span className="text-[13px] font-semibold text-gray-500">{fin.lancOrdenados.length} no mês</span>
              </div>

              {fin.lancOrdenados.length === 0 ? (
                <p className="px-3.5 py-10 text-center text-[14px] text-gray-500 border-t border-ui-border">
                  Nenhum lançamento neste mês.
                </p>
              ) : fin.lancOrdenados.map(l => {
                const entrada = l.tipo === 'entrada'
                const aberta  = linhaAberta === l.id
                return (
                  <div key={l.id} className="border-t border-ui-border">
                    <button
                      onClick={() => setLinhaAberta(aberta ? null : l.id)}
                      aria-expanded={aberta}
                      className="w-full grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-2.5 text-left"
                    >
                      <span className={`w-9 h-9 rounded-[10px] flex items-center justify-center ${
                        entrada ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
                      }`}>
                        {entrada ? <ArrowUpRight size={18} strokeWidth={2.2} /> : <ArrowDownRight size={18} strokeWidth={2.2} />}
                      </span>
                      <span className="min-w-0">
                        <span className={`block text-[15px] font-bold leading-snug text-ui-text ${aberta ? '' : 'truncate'}`}>{l.titulo}</span>
                        <span className={`block text-[13px] text-gray-500 ${aberta ? '' : 'truncate'}`}>{l.detalhe}</span>
                      </span>
                      <span className={`text-[15px] font-extrabold whitespace-nowrap ${entrada ? 'text-emerald-400' : 'text-red-400'}`}>
                        {l.valorFormatado}
                      </span>
                    </button>
                    {aberta && (
                      <div className="px-3.5 pb-3 flex justify-end">
                        <button
                          onClick={() => onExcluir(l.id)}
                          className="h-11 px-3.5 rounded-xl flex items-center gap-2 text-[14px] font-bold bg-red-500/10 text-red-400"
                        >
                          <Trash2 size={17} /> Excluir lançamento
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </>
        )}

        {!naLista && grafico}
      </div>

      {!naLista && <Relatorios />}
    </div>
  )
}
