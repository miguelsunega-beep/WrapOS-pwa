import { CreditCard } from 'lucide-react'
import { Card } from './Card'
import { Button } from './Button'
import { useMaquininhaForm } from '../hooks/useMaquininhaForm'
import { PARCELAS, formatarPercentual } from '../lib/maquininha'
import { reais } from '../lib/orcamento'

interface Props {
  inputCls: string
  labelCls: string
}

function CampoPct({ valor, onChange, label, inputCls, labelCls }: {
  valor: string; onChange: (v: string) => void; label: string; inputCls: string; labelCls: string
}) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      <div className="relative">
        <input
          value={valor}
          onChange={e => onChange(e.target.value)}
          inputMode="decimal"
          placeholder="0"
          aria-label={`Taxa ${label}`}
          className={`${inputCls} pr-7 tabular-nums`}
        />
        <span className="absolute right-2.5 top-1/2 -translate-y-[calc(50%-2px)] text-[12px] text-gray-500 pointer-events-none">%</span>
      </div>
    </div>
  )
}

/** Configurações → Maquininha: taxas da loja e quem paga a taxa. */
export function CartaoMaquininha({ inputCls, labelCls }: Props) {
  const { form, setCampo, setParcela, setRepassar, setParcelasMax, alterado, configurada, exemplo, salvar } = useMaquininhaForm()

  return (
    <div id="maquininha" className="scroll-mt-20">
      <Card>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
            <CreditCard size={15} className="text-accent" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ui-text">Maquininha de cartão</h2>
            <p className="text-[11px] text-gray-600">
              Copie as taxas do app da sua maquininha (já com a antecipação, se você recebe na hora). Ao receber uma OS no cartão, o WrapOS lança a taxa sozinho no Financeiro.
            </p>
          </div>
        </div>

        {/* Quem paga */}
        <div className="mb-5">
          <p className={labelCls}>Quem paga a taxa?</p>
          <div className="mt-1.5 grid grid-cols-2 gap-0.5 p-[3px] rounded-xl bg-surface-500 max-w-[360px]">
            {[
              { v: false, t: 'A loja' },
              { v: true,  t: 'O cliente' },
            ].map(o => (
              <button
                key={o.t}
                type="button"
                onClick={() => setRepassar(o.v)}
                className={`h-9 rounded-[10px] text-[13px] font-bold transition-colors ${form.repassar === o.v ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-500'}`}
              >
                {o.t}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-gray-500">
            {form.repassar
              ? 'O preço no cartão sobe pra você receber o valor cheio. O orçamento já mostra o valor no cartão.'
              : 'O cliente paga o mesmo preço em qualquer forma; a taxa sai do valor que você recebe.'}
          </p>
        </div>

        {/* À vista */}
        <div className="grid grid-cols-3 gap-3 max-w-[480px]">
          <CampoPct label="Pix" valor={form.pix} onChange={v => setCampo('pix', v)} inputCls={inputCls} labelCls={labelCls} />
          <CampoPct label="Débito" valor={form.debito} onChange={v => setCampo('debito', v)} inputCls={inputCls} labelCls={labelCls} />
          <CampoPct label="Crédito 1x" valor={form.creditoVista} onChange={v => setCampo('creditoVista', v)} inputCls={inputCls} labelCls={labelCls} />
        </div>

        {/* Parcelado */}
        <p className={`${labelCls} mt-5`}>Crédito parcelado</p>
        <div className="mt-1 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {PARCELAS.map(n => (
            <CampoPct key={n} label={`${n}x`} valor={form.parcelado[String(n)] ?? ''} onChange={v => setParcela(n, v)} inputCls={inputCls} labelCls={labelCls} />
          ))}
        </div>

        <div className="mt-5 flex flex-col md:flex-row md:items-end gap-4">
          <div className="w-full md:w-48">
            <label className={labelCls}>Parcela em até</label>
            <select value={form.parcelasMax} onChange={e => setParcelasMax(Number(e.target.value))} className={inputCls}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map(n => (
                <option key={n} value={n} className="bg-surface-700 text-ui-text">{n === 1 ? 'Só à vista' : `${n}x`}</option>
              ))}
            </select>
          </div>

          {exemplo && exemplo.percentual > 0 && (
            <div className="flex-1 rounded-xl border border-ui-border bg-surface-600 px-3.5 py-2.5 text-[12.5px] text-gray-500">
              <b className="text-ui-text">Exemplo:</b> venda de R$ 1.000 no {exemplo.rotulo.toLowerCase()} ({formatarPercentual(exemplo.percentual)})
              {exemplo.repassado
                ? <> → cliente paga <b className="text-ui-text">{reais(exemplo.valorCobrado)}</b>{exemplo.parcelas > 1 && <> ({exemplo.parcelas}x de {reais(exemplo.valorParcela)})</>}, cai na conta <b style={{ color: 'var(--wrap-ok)' }}>{reais(exemplo.liquido)}</b></>
                : <> → taxa <b style={{ color: 'var(--wrap-danger)' }}>{reais(exemplo.taxa)}</b>, cai na conta <b style={{ color: 'var(--wrap-ok)' }}>{reais(exemplo.liquido)}</b></>}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-3">
          {!configurada && <span className="text-[12px] text-gray-500 mr-auto">Sem taxa preenchida, nada muda no recebimento.</span>}
          <Button size="sm" onClick={salvar} disabled={!alterado} className="w-full md:w-auto">Salvar taxas</Button>
        </div>
      </Card>
    </div>
  )
}
