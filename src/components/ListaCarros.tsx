import { MessageCircle } from 'lucide-react'
import { Placa } from './Placa'
import { PASSO_LABEL, type Passo } from '../lib/proximoPasso'
import type { CarroNaLoja } from '../hooks/useCarrosNaLoja'
import type { EtapaPatio } from '../lib/patioEtapa'

export const ETAPA: Record<EtapaPatio, { label: string; cor: string }> = {
  aguardando: { label: 'Aguardando',   cor: 'var(--wrap-ambar)' },
  execucao:   { label: 'Em execução',  cor: 'var(--wrap-accent)' },
  concluido:  { label: 'Pronto',       cor: 'var(--wrap-ok)' },
}

/** Botão do próximo passo: verde cheio pra terminar, azul claro pra andar. */
export function BotaoPasso({ passo, onClick, className = '' }: { passo: Passo; onClick: () => void; className?: string }) {
  const verde = passo === 'concluir'
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); onClick() }}
      className={`h-11 px-4 rounded-[12px] text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-opacity active:opacity-70 ${
        verde ? '' : passo === 'entregar' ? 'bg-accent text-white' : 'bg-accent/10 text-accent'} ${className}`}
      style={verde ? { background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' } : undefined}
    >
      {PASSO_LABEL[passo]}
    </button>
  )
}

interface Props {
  carros:   CarroNaLoja[]
  podeDar:  (p: Passo) => boolean
  onAndar:  (c: CarroNaLoja) => void
  onAbrir:  (c: CarroNaLoja) => void
  /** Pátio do celular: já separado por etapa, então a cor vai na lateral e sobra linha pro cliente e o serviço. */
  porEtapa?: boolean
}

/**
 * Um carro por linha: placa, carro, o que está sendo feito, prazo e o botão do
 * próximo passo. O botão já diz em que etapa ele está; a bolinha repete na cor.
 */
export function ListaCarros({ carros, podeDar, onAndar, onAbrir, porEtapa }: Props) {
  return (
    <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
      {carros.map(c => {
        const etapa = ETAPA[c.etapa]
        return (
          <div key={c.os.id} className="relative flex items-center gap-3 pl-3.5 pr-3 py-3">
            {(c.atrasado || porEtapa) && <span className={`absolute left-0 top-0 bottom-0 ${porEtapa ? 'w-1' : 'w-[3px]'}`} style={{ background: c.atrasado ? 'var(--wrap-danger)' : etapa.cor }} />}
            <button type="button" onClick={() => onAbrir(c)} className="flex-1 min-w-0 grid grid-cols-[78px_minmax(0,1fr)] items-center gap-3 text-left">
              <Placa placa={c.placa} />
              <span className="min-w-0">
                <span className="line-clamp-2 text-[15px] font-extrabold leading-tight text-ui-text">{c.carro}</span>
                {/* Pronto: importa quem vem buscar. Nas outras etapas, o que está sendo feito. */}
                <span className="block text-[13px] text-gray-500 truncate mt-0.5">
                  {c.etapa === 'concluido' ? c.cliente : c.servico || 'Escolher o serviço'}
                  <span className="max-md:hidden">{c.etapa === 'concluido' ? c.servico && ` · ${c.servico}` : c.cliente && ` · ${c.cliente}`}</span>
                </span>
                {porEtapa && <span className="block text-[13px] text-gray-500 truncate">{c.etapa === 'concluido' ? c.servico : c.cliente}</span>}
                {(!porEtapa || c.prazo) && <span className="flex items-center gap-1.5 text-[12px] font-semibold min-w-0" title={etapa.label}>
                  {!porEtapa && <span className="w-2 h-2 rounded-full shrink-0" style={{ background: etapa.cor }} />}
                  <span className={`truncate ${c.atrasado ? 'font-bold text-red-400' : c.prazo === 'falta receber' ? 'font-bold text-amber-400' : 'text-gray-500'}`}>
                    {c.prazo || etapa.label.toLowerCase()}
                  </span>
                </span>}
              </span>
            </button>
            {c.avisar && (
              <a
                href={c.avisar} target="_blank" rel="noopener noreferrer"
                aria-label={`Avisar ${c.cliente} no WhatsApp que o carro está pronto`} title="Avisar no WhatsApp"
                className="w-11 h-11 -mx-2 rounded-[12px] flex items-center justify-center shrink-0 active:bg-surface-600"
                style={{ color: 'var(--wrap-ok)' }}
              >
                <MessageCircle size={21} />
              </a>
            )}
            {podeDar(c.passo) && <BotaoPasso passo={c.passo} onClick={() => onAndar(c)} />}
          </div>
        )
      })}
    </div>
  )
}
