import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { Filtros } from '../components/Filtros'
import { GraficoMeses } from '../components/GraficoMeses'
import { ListaBarras, type ItemBarra } from '../components/ListaBarras'
import { usePerfil } from '../context/PerfilContext'
import { useRelatorios } from '../hooks/useRelatorios'
import { PERIODO_LABEL, type Periodo } from '../lib/periodo'

const CARTAO = 'rounded-[14px] bg-surface-700 border border-ui-border shadow-card p-4 md:p-5 break-inside-avoid'

function Bloco({ titulo, lado, children, className = '' }: { titulo: string; lado?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${CARTAO} ${className}`}>
      <div className="flex items-baseline justify-between gap-3 mb-3.5">
        <h2 className="text-[16px] font-extrabold text-ui-text">{titulo}</h2>
        {lado && <p className="text-[13px] font-semibold text-gray-500 text-right">{lado}</p>}
      </div>
      {children}
    </section>
  )
}

/** Mostra os 5 primeiros e abre o resto. */
function Ranking({ itens, vazio }: { itens: ItemBarra[]; vazio: string }) {
  const [todos, setTodos] = useState(false)
  if (itens.length === 0) return <p className="text-[14px] text-gray-500">{vazio}</p>
  return (
    <>
      <ListaBarras itens={todos ? itens : itens.slice(0, 5)} />
      {!todos && itens.length > 5 && (
        <button type="button" onClick={() => setTodos(true)} className="mt-3 -mb-1 min-h-[44px] text-[14px] font-bold text-accent print:hidden">
          Ver os {itens.length}
        </button>
      )}
    </>
  )
}

/** Tudo de uma vez, sem abas: dinheiro, serviços, despesas, clientes, dias e equipe do período escolhido. */
export function Relatorios() {
  const r = useRelatorios()
  const { podeAbrir } = usePerfil()
  const navigate = useNavigate()
  const abrirCliente = podeAbrir('/clientes') ? (id: string) => navigate('/clientes', { state: { openClienteId: id } }) : undefined

  return (
    <div className="space-y-3 md:space-y-5">
      <div className="print:hidden">
        <Filtros
          opcoes={(Object.keys(PERIODO_LABEL) as Periodo[]).map(p => ({ valor: p, label: PERIODO_LABEL[p] }))}
          filtro={r.periodo}
          onFiltro={r.setPeriodo}
        />
      </div>
      <div className="hidden print:block">
        <p className="text-[20px] font-extrabold text-ui-text">{r.nomeLoja}</p>
        <p className="text-[14px] text-gray-500">Relatório de {r.deAte}</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 print:grid-cols-4 gap-2.5 md:gap-4">
        {r.numeros.map(n => (
          <div key={n.label} className="rounded-[14px] bg-surface-700 border border-ui-border shadow-card px-3.5 py-3 md:p-4 min-w-0">
            <p className="text-[13px] md:text-[14px] font-semibold text-gray-400">{n.label}</p>
            <p className={`mt-0.5 md:mt-1 text-[22px] md:text-[26px] font-extrabold tracking-tight leading-snug truncate ${n.negativo ? 'text-red-400' : 'text-ui-text'}`}>{n.valor}</p>
            {n.comparacao ? (
              <p className={`text-[13px] font-bold ${n.comparacao.bom ? 'text-emerald-400' : 'text-red-400'}`}>
                {n.comparacao.pct === 0 ? 'igual' : `${n.comparacao.pct > 0 ? '▲' : '▼'} ${Math.abs(n.comparacao.pct)}%`}
              </p>
            ) : n.detalhe && <p className="text-[13px] text-gray-500">{n.detalhe}</p>}
          </div>
        ))}
      </div>
      {r.numeros.some(n => n.comparacao) && (
        <p className="text-[13px] text-gray-500 !mt-2">▲ a mais, ▼ a menos {r.antes}.</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-3 md:gap-5 items-start">
        <Bloco titulo="Mês a mês"><GraficoMeses meses={r.meses} /></Bloco>

        <Bloco titulo="Serviços que mais renderam">
          <Ranking itens={r.servicos} vazio="Nenhum serviço concluído no período." />
        </Bloco>

        <Bloco titulo="Clientes" lado={r.vieram > 0 ? `${r.vieram} ${r.vieram === 1 ? 'veio' : 'vieram'}: ${r.novos} ${r.novos === 1 ? 'novo' : 'novos'}, ${r.deVolta} de volta` : undefined}>
          {r.jaVieram >= 5 && (
            <p className="text-[14px] text-ui-text mb-3">
              De cada 100 que já vieram, <b>{r.pctVolta} voltaram</b> pra fazer outro serviço <span className="text-gray-500">({r.voltam} de {r.jaVieram})</span>.
            </p>
          )}
          {r.top.length === 0 ? <p className="text-[14px] text-gray-500">Nenhum cliente atendido no período.</p> : (
            <ol className="-mx-2">
              {r.top.map((c, i) => (
                <li key={c.id}>
                  <button type="button" onClick={() => abrirCliente?.(c.id)} disabled={!abrirCliente} className="w-full min-h-[48px] px-2 rounded-[10px] flex items-center gap-3 text-left md:enabled:hover:bg-surface-600 active:bg-surface-600">
                    <span className="w-5 text-[14px] font-extrabold text-gray-500">{i + 1}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[14px] font-bold text-ui-text truncate">{c.nome}</span>
                      <span className="block text-[13px] text-gray-500">{c.detalhe}</span>
                    </span>
                    <span className="text-[14px] font-extrabold text-ui-text whitespace-nowrap tabular-nums">{c.valorStr}</span>
                    {abrirCliente && <ChevronRight size={16} className="text-gray-600 shrink-0 print:hidden" />}
                  </button>
                </li>
              ))}
            </ol>
          )}
          {r.praChamar > 0 && abrirCliente && (
            <button type="button" onClick={() => navigate('/clientes', { state: { filtro: 'chamar' } })} className="mt-2 w-full min-h-[48px] px-3.5 rounded-[12px] bg-accent/10 flex items-center justify-between gap-3 text-left text-[14px] font-bold text-accent print:hidden">
              {r.praChamar} {r.praChamar === 1 ? 'cliente sumiu' : 'clientes sumiram'} há mais de 30 dias. Ver quem chamar <ChevronRight size={17} className="shrink-0" />
            </button>
          )}
        </Bloco>

        <div className="space-y-3 md:space-y-5">
          {r.despesas.length > 0 && <Bloco titulo="Pra onde foi o dinheiro"><Ranking itens={r.despesas} vazio="" /></Bloco>}
          {r.semana.total > 0 && (
            <Bloco titulo="Dias da semana" lado={r.semana.resumo}>
              <div className="grid grid-cols-7 gap-2">
                {r.semana.dias.map(d => (
                  <div key={d.nome} className="flex flex-col items-center" aria-label={`${d.nome}: ${d.n} ${d.n === 1 ? 'carro' : 'carros'}`}>
                    <span className={`text-[13px] font-extrabold tabular-nums ${d.cheio ? 'text-ui-text' : 'text-gray-500'}`}>{d.n}</span>
                    <div className="w-full h-16 mt-1 flex items-end justify-center border-b border-ui-border">
                      <span className={`w-full max-w-[24px] rounded-t-[4px] ${d.cheio ? '' : 'opacity-40'}`} style={{ height: `${d.pct}%`, minHeight: d.n > 0 ? 3 : 0, background: 'var(--wrap-accent)' }} />
                    </div>
                    <span className={`mt-1.5 text-[12px] ${d.cheio ? 'font-extrabold text-ui-text' : 'font-semibold text-gray-500'}`}>{d.curto}</span>
                  </div>
                ))}
              </div>
            </Bloco>
          )}
          {r.equipe.length > 0 && <Bloco titulo="Equipe"><Ranking itens={r.equipe} vazio="" /></Bloco>}
        </div>
      </div>
    </div>
  )
}
