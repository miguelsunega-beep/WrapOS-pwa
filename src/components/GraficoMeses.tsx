import { useState } from 'react'
import { reaisInteiro } from '../lib/dinheiro'
import type { MesDoGrafico } from '../hooks/useRelatorios'

/** "20 mil", "4 mil", "800" */
const curto = (v: number) => (v >= 1000 ? `${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : String(Math.round(v)))

/** Topo redondo pra régua: 18.040 vira 20.000. */
function teto(v: number): number {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= v)!
}

/**
 * Entrou e saiu nos últimos 6 meses. O mês escolhido (tocar ou passar o mouse)
 * aparece com os números por extenso em cima: nada depende só da cor.
 */
export function GraficoMeses({ meses }: { meses: MesDoGrafico[] }) {
  const [sel, setSel] = useState(meses.length - 1)
  const m = meses[sel] ?? meses[meses.length - 1]
  const topo = teto(Math.max(...meses.flatMap(x => [x.entrou, x.saiu])))
  const sobrou = m.entrou - m.saiu

  return (
    <div>
      <dl className="grid grid-cols-3 gap-2 mb-4" aria-live="polite">
        {[
          { nome: 'Entrou', v: m.entrou, cor: 'var(--graf-entrou)' },
          { nome: 'Saiu',   v: m.saiu,   cor: 'var(--graf-saiu)'   },
          { nome: 'Sobrou', v: sobrou,   cor: ''                   },
        ].map(x => (
          <div key={x.nome}>
            <dt className="flex items-center gap-1.5 text-[13px] font-semibold text-gray-500">
              {x.cor && <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: x.cor }} />}{x.nome}
            </dt>
            <dd className={`text-[17px] md:text-[18px] font-extrabold tracking-tight ${x.v < 0 ? 'text-red-400' : 'text-ui-text'}`}>{reaisInteiro(x.v)}</dd>
          </div>
        ))}
      </dl>

      <div className="relative h-[150px] md:h-[180px] ml-11">
        {[1, 0.5, 0].map(f => (
          <div key={f} className="absolute inset-x-0 border-t border-ui-border" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute right-full mr-2 -translate-y-1/2 text-[11px] font-semibold text-gray-500 whitespace-nowrap tabular-nums">{curto(topo * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${meses.length}, minmax(0, 1fr))` }}>
          {meses.map((x, i) => (
            <button
              key={x.chave}
              type="button"
              aria-pressed={i === sel}
              aria-label={`${x.nome}: entrou ${reaisInteiro(x.entrou)}, saiu ${reaisInteiro(x.saiu)}`}
              onClick={() => setSel(i)}
              onPointerEnter={e => { if (e.pointerType === 'mouse') setSel(i) }}
              className={`relative flex items-end justify-center gap-[2px] rounded-t-[8px] transition-colors ${i === sel ? 'bg-accent/10' : ''}`}
            >
              {[{ v: x.entrou, cor: 'var(--graf-entrou)' }, { v: x.saiu, cor: 'var(--graf-saiu)' }].map(b => (
                <span key={b.cor} className="w-[34%] max-w-[22px] rounded-t-[4px]" style={{ height: `${(b.v / topo) * 100}%`, minHeight: b.v > 0 ? 2 : 0, background: b.cor }} />
              ))}
            </button>
          ))}
        </div>
      </div>
      <div className="grid ml-11 mt-1.5" style={{ gridTemplateColumns: `repeat(${meses.length}, minmax(0, 1fr))` }} aria-hidden>
        {meses.map((x, i) => (
          <span key={x.chave} className={`text-center text-[13px] ${i === sel ? 'font-extrabold text-ui-text' : 'font-semibold text-gray-500'}`}>{x.mes}</span>
        ))}
      </div>
    </div>
  )
}
