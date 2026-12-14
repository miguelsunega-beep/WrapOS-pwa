import { Check, ChevronRight, PartyPopper, X } from 'lucide-react'
import type { PassoChecklist, PassoId } from '../hooks/useBoasVindas'

interface ChecklistInicioProps {
  passos: PassoChecklist[]
  feitos: number
  total: number
  proximo: PassoId | null
  tudoPronto: boolean
  onFechar: () => void
}

/** Card "Comece por aqui" no topo do Início, pra loja nova. */
export function ChecklistInicio({ passos, feitos, total, proximo, tudoPronto, onFechar }: ChecklistInicioProps) {
  if (tudoPronto) {
    return (
      <section
        className="rounded-[14px] p-4 md:p-5 flex items-center gap-3.5"
        style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }}
      >
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: 'color-mix(in srgb, var(--wrap-ok) 14%, transparent)' }}
        >
          <PartyPopper size={18} style={{ color: 'var(--wrap-ok)' }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold" style={{ color: 'var(--wrap-text)' }}>Sua loja está pronta!</p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--wrap-muted)' }}>
            Serviços, cliente e OS no lugar. Daqui pra frente é só usar.
          </p>
        </div>
        <button
          onClick={onFechar}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors hover:bg-[var(--wrap-surface2)]"
          style={{ border: '1px solid var(--wrap-border2)', color: 'var(--wrap-text)' }}
        >
          Fechar
        </button>
      </section>
    )
  }

  const pct = Math.round((feitos / total) * 100)

  return (
    <section
      className="rounded-[14px] overflow-hidden"
      style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }}
      aria-label="Comece por aqui"
    >
      {/* Cabeçalho */}
      <div className="px-4 md:px-5 pt-4 pb-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--wrap-accent)' }}>
              Comece por aqui
            </p>
            <h2 className="text-[15px] font-bold mt-0.5" style={{ color: 'var(--wrap-text)' }}>
              {total - feitos === 1 ? 'Falta 1 passo' : `Faltam ${total - feitos} passos`} pra sua loja ficar pronta
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-xs font-semibold" style={{ color: 'var(--wrap-muted)' }}>{feitos} de {total}</span>
            <button
              onClick={onFechar}
              title="Ocultar"
              aria-label="Ocultar o comece por aqui"
              className="p-1.5 rounded-lg transition-colors hover:bg-[var(--wrap-surface2)]"
              style={{ color: 'var(--wrap-muted)' }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <div className="w-full h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: 'var(--wrap-border2)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${Math.max(pct, 4)}%`, background: 'var(--wrap-accent)' }}
          />
        </div>
      </div>

      {/* Passos */}
      <ol>
        {passos.map((p, i) => {
          const ehProximo = p.id === proximo
          const conteudo = (
            <>
              <span
                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                style={
                  p.feito
                    ? { background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }
                    : ehProximo
                      ? { background: 'var(--wrap-accent)', color: '#fff' }
                      : { border: '1.5px solid var(--wrap-border2)', color: 'var(--wrap-muted)' }
                }
              >
                {p.feito ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className="flex-1 min-w-0">
                <span
                  className="block text-sm font-semibold"
                  style={{ color: p.feito ? 'var(--wrap-muted)' : 'var(--wrap-text)' }}
                >
                  {p.titulo}
                </span>
                <span className="block text-xs mt-0.5" style={{ color: p.feito ? 'var(--wrap-ok)' : 'var(--wrap-muted)' }}>
                  {p.descricao}
                </span>
              </span>
              {!p.feito && (
                ehProximo ? (
                  <span
                    className="flex items-center gap-0.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 text-white"
                    style={{ background: 'var(--wrap-accent)' }}
                  >
                    {p.cta} <ChevronRight size={13} />
                  </span>
                ) : (
                  <ChevronRight size={16} className="shrink-0" style={{ color: 'var(--wrap-muted)' }} />
                )
              )}
            </>
          )

          const base = 'w-full flex items-center gap-3 px-4 md:px-5 py-3 text-left'
          return (
            <li key={p.id} style={{ borderTop: '1px solid var(--wrap-border)' }}>
              {p.feito ? (
                <div className={base}>{conteudo}</div>
              ) : (
                <button
                  onClick={p.acao}
                  className={`${base} transition-colors hover:bg-[var(--wrap-surface2)]`}
                  style={ehProximo ? { background: 'rgb(var(--wrap-accent-rgb) / 0.05)' } : undefined}
                >
                  {conteudo}
                </button>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
