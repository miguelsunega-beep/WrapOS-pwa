import { FORMAS_PAGAMENTO } from '../hooks/useOrdemServico'
import type { useRecebimento } from '../hooks/useRecebimento'
import { formatarPercentual } from '../lib/maquininha'
import { reais } from '../lib/orcamento'

interface Props {
  rec: ReturnType<typeof useRecebimento>
  selectCls: string
}

/**
 * Forma de pagamento recebida + (se a loja configurou a maquininha) parcelas,
 * quem paga a taxa e o resumo: taxa e quanto cai na conta.
 */
export function CampoRecebimento({ rec, selectCls }: Props) {
  const { configurada, forma, setForma, parcelas, setParcelas, repassar, setRepassar, ehCredito, ehCartao, parcelasMax, calculado: c } = rec

  return (
    <div className="space-y-2.5">
      <div className={configurada && ehCredito ? 'grid grid-cols-[minmax(0,1fr)_120px] gap-2' : ''}>
        <select value={forma} onChange={e => setForma(e.target.value)} aria-label="Forma de pagamento recebida" className={selectCls}>
          {FORMAS_PAGAMENTO.map(fp => <option className="bg-surface-700 text-ui-text" key={fp}>{fp}</option>)}
        </select>
        {configurada && ehCredito && (
          <select value={parcelas} onChange={e => setParcelas(Number(e.target.value))} aria-label="Parcelas" className={selectCls}>
            {Array.from({ length: parcelasMax }, (_, i) => i + 1).map(n => (
              <option className="bg-surface-700 text-ui-text" key={n} value={n}>{n === 1 ? 'À vista' : `${n}x`}</option>
            ))}
          </select>
        )}
      </div>

      {configurada && c.percentual > 0 && (
        <>
          <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
            <span className="text-[13px] text-ui-text">Cliente paga a taxa</span>
            <span className="relative inline-flex">
              <input type="checkbox" checked={repassar} onChange={e => setRepassar(e.target.checked)} className="peer sr-only" />
              <span className="w-10 h-6 rounded-full bg-surface-500 peer-checked:bg-accent transition-colors" />
              <span className="absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
            </span>
          </label>

          <div className="rounded-xl border border-ui-border bg-surface-600 px-3.5 py-3 space-y-2 text-[13px]">
            {c.repassado && (
              <div className="flex justify-between gap-3 font-bold text-ui-text">
                <span>Cobrar no cartão</span>
                <span className="text-right tabular-nums whitespace-nowrap">
                  {reais(c.valorCobrado)}
                  {c.parcelas > 1 && <span className="block text-[12px] font-semibold text-gray-500">{c.parcelas}x de {reais(c.valorParcela)}</span>}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-3 text-gray-500">
              <span>Taxa da maquininha <span className="whitespace-nowrap">({formatarPercentual(c.percentual)})</span></span>
              <span className="tabular-nums whitespace-nowrap" style={{ color: 'var(--wrap-danger)' }}>− {reais(c.taxa)}</span>
            </div>
            <div className="flex justify-between gap-3 font-bold" style={{ color: 'var(--wrap-ok)' }}>
              <span>Cai na conta</span>
              <span className="tabular-nums whitespace-nowrap">{reais(c.liquido)}</span>
            </div>
          </div>
        </>
      )}

      {configurada && ehCartao && c.percentual === 0 && (
        <p className="text-[12px] text-gray-500">Sem taxa cadastrada pra {c.rotulo.toLowerCase()}. Dá pra preencher em Configurações → Maquininha.</p>
      )}
    </div>
  )
}
