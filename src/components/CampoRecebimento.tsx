import { Banknote, Check, CreditCard, QrCode, type LucideIcon } from 'lucide-react'
import type { useRecebimento } from '../hooks/useRecebimento'
import { formatarPercentual } from '../lib/maquininha'
import { reais } from '../lib/orcamento'

interface Props {
  rec: ReturnType<typeof useRecebimento>
  /** Mostra também "Ainda não pagou" (na conclusão). Sem isto, só as formas de pagar. */
  naoPagou?: { marcado: boolean; onChange: (naoPagou: boolean) => void }
}

const OPCOES: { valor: string; label: string; icon: LucideIcon }[] = [
  { valor: 'PIX',               label: 'PIX',       icon: QrCode     },
  { valor: 'Dinheiro',          label: 'Dinheiro',  icon: Banknote   },
  { valor: 'Cartão de Débito',  label: 'Débito',    icon: CreditCard },
  { valor: 'Cartão de Crédito', label: 'Crédito',   icon: CreditCard },
  { valor: 'Parcelado',         label: 'Parcelado', icon: CreditCard },
]

const opcaoCls = (ativa: boolean) =>
  `min-h-[48px] px-3 rounded-[12px] border-2 flex items-center gap-2 text-[15px] font-bold text-left transition-colors ${
    ativa ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text active:bg-surface-600 md:hover:border-gray-500'}`

/**
 * Como o cliente pagou, em botões (um toque; nada vem marcado se a OS não
 * tinha forma prevista) e, se a loja configurou a maquininha, parcelas, quem
 * paga a taxa e quanto cai na conta.
 */
export function CampoRecebimento({ rec, naoPagou }: Props) {
  const { configurada, forma, setForma, parcelas, setParcelas, repassar, setRepassar, ehCredito, ehCartao, parcelasMax, calculado: c } = rec
  const pago = !naoPagou?.marcado
  // Com a maquininha configurada, "Crédito" já pergunta as parcelas: o "Parcelado" sobra
  const opcoes = OPCOES.filter(o => o.valor !== 'Parcelado' || !configurada || forma === 'Parcelado')

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Como o cliente pagou" className="grid grid-cols-2 gap-2">
        {opcoes.map(o => {
          const ativa = pago && forma === o.valor
          return (
            <button
              key={o.valor}
              type="button"
              role="radio"
              aria-checked={ativa}
              onClick={() => { naoPagou?.onChange(false); setForma(o.valor) }}
              className={opcaoCls(ativa)}
            >
              <o.icon size={18} strokeWidth={1.9} className="shrink-0" />
              <span className="flex-1">{o.label}</span>
              {ativa && <Check size={16} strokeWidth={2.6} className="shrink-0" />}
            </button>
          )
        })}
        {naoPagou && (
          <button
            type="button"
            role="radio"
            aria-checked={naoPagou.marcado}
            onClick={() => naoPagou.onChange(true)}
            className={`min-h-[48px] px-3 rounded-[12px] border-2 flex items-center gap-2 text-[15px] font-bold text-left transition-colors ${
              opcoes.length % 2 === 0 ? 'col-span-2' : ''} ${
              naoPagou.marcado ? 'border-amber-500/60 bg-amber-500/10 text-amber-400' : 'border-ui-border bg-surface-700 text-ui-text active:bg-surface-600 md:hover:border-gray-500'}`}
          >
            <span className="flex-1">Ainda não pagou</span>
            {naoPagou.marcado && <Check size={16} strokeWidth={2.6} className="shrink-0" />}
          </button>
        )}
      </div>

      {pago && configurada && ehCredito && (
        <div>
          <p className="text-[13px] font-semibold text-gray-500 mb-1.5">Em quantas vezes?</p>
          <div role="radiogroup" aria-label="Parcelas" className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5">
            {Array.from({ length: parcelasMax }, (_, i) => i + 1).map(n => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={parcelas === n}
                onClick={() => setParcelas(n)}
                className={`h-11 min-w-[48px] px-3 rounded-[11px] border text-[14px] font-bold shrink-0 transition-colors ${
                  parcelas === n ? 'bg-accent border-accent text-white' : 'bg-surface-700 border-ui-border text-ui-text'}`}
              >
                {n === 1 ? 'À vista' : `${n}x`}
              </button>
            ))}
          </div>
        </div>
      )}

      {pago && configurada && c.percentual > 0 && (
        <>
          <label className="flex items-center justify-between gap-3 min-h-[44px] cursor-pointer select-none">
            <span className="text-[14px] font-medium text-ui-text">Cliente paga a taxa</span>
            <Chave ligada={repassar} onChange={setRepassar} />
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

      {pago && configurada && ehCartao && c.percentual === 0 && (
        <p className="text-[12px] text-gray-500">Sem taxa cadastrada pra {c.rotulo.toLowerCase()}. Dá pra preencher em Configurações → Maquininha.</p>
      )}
    </div>
  )
}

/** Chave liga/desliga (usar dentro de um <label>). */
export function Chave({ ligada, onChange }: { ligada: boolean; onChange: (v: boolean) => void }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" role="switch" checked={ligada} onChange={e => onChange(e.target.checked)} className="peer sr-only" />
      <span className="w-12 h-7 rounded-full bg-surface-500 peer-checked:bg-accent transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40" />
      <span className="absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
    </span>
  )
}
