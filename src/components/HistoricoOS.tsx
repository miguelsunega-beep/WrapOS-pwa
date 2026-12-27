import { ChevronDown, History } from 'lucide-react'
import { useChecklist } from '../hooks/useChecklist'
import { useHistoricoOS } from '../hooks/useHistorico'
import { fmtDate } from '../hooks/useOrdemServico'
import type { OrdemServico } from '../types'
import { MiniAvatar, AntesDepois } from './HistoricoPecas'

/** Linha do tempo da OS (só no computador). Quem grava é o banco (migration 029). */
export function HistoricoOS({ os }: { os: OrdemServico }) {
  const checklist = useChecklist(os.id)
  const assinatura = JSON.stringify([
    os.status, os.valorTotal, os.servicos, os.materiaisUsados, os.dataSaidaPrevista,
    os.instaladorId, os.statusPagamento, os.entregue, checklist?.alteradoEm ?? checklist?.feitoEm,
  ])
  const h = useHistoricoOS(os.id, assinatura)
  // OS de antes do histórico existir: fecha a linha do tempo com a data de abertura
  const mostraAbertura = !h.temAbertura && (h.tudo || h.total <= 4)

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <p className="text-[13px] font-semibold text-gray-500 flex items-center gap-1.5">
          <History size={12} /> Histórico desta OS
        </p>
        <span className="text-[11px] text-gray-500">Ninguém edita nem apaga</span>
      </div>

      {h.carregando ? (
        <p className="text-[12px] text-gray-500">Carregando…</p>
      ) : (
        <>
          <ol className="relative">
            {h.eventos.map((e, i) => {
              const ultimo = !mostraAbertura && i === h.eventos.length - 1
              return (
                <li key={e.id} className="relative flex gap-3 pb-3.5 last:pb-0">
                  {!ultimo && (
                    <span className="absolute left-[11px] top-7 bottom-0 w-px" style={{ background: 'var(--wrap-border)' }} />
                  )}
                  <MiniAvatar nome={e.quem} />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-[13px] leading-snug" style={{ color: e.grave ? 'var(--wrap-danger)' : 'var(--wrap-text)' }}>
                      {e.texto}<AntesDepois antes={e.antes} depois={e.depois} />
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">{e.quem} · {e.quando}</p>
                  </div>
                </li>
              )
            })}
            {mostraAbertura && (
              <li className="relative flex gap-3">
                <span className="w-6 h-6 rounded-full shrink-0 flex items-center justify-center" style={{ background: 'var(--wrap-surface2)' }}>
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--wrap-muted)' }} />
                </span>
                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-[13px] text-gray-500 leading-snug">OS aberta em {fmtDate(os.dataCriacao)}</p>
                  <p className="text-[11px] text-gray-500 mt-0.5">Antes de o histórico começar a contar (16/12/2026)</p>
                </div>
              </li>
            )}
          </ol>
          {h.total > 4 && (
            <button
              onClick={() => h.setTudo(t => !t)}
              className="mt-3 inline-flex items-center gap-1 text-[12px] font-semibold"
              style={{ color: 'var(--wrap-accent)' }}
            >
              <ChevronDown size={14} className={h.tudo ? 'rotate-180' : ''} />
              {h.tudo ? 'Mostrar menos' : `Ver tudo (${h.total})`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
