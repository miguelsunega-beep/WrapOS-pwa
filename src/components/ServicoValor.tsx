import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import type { PrecoSugerido } from '../lib/sugestoes'
import { reaisCurto as reais } from '../lib/dinheiro'
import type { Servico } from '../types'

interface Item { servicoId: string; valor: string }

interface Props {
  /** Já na ordem do mais feito pro menos feito. */
  servicos:     Servico[]
  itens:        Item[]
  onTocar:      (s: Servico) => void
  onValor:      (servicoId: string, valor: string) => void
  precosDe:     (s: Servico) => PrecoSugerido[]
  somando:      boolean
  /** Sem isso, um serviço só (agenda). */
  onSomar?:     () => void
  /** Quem não vê valores escolhe só o serviço. */
  semValor?:    boolean
}

const VISIVEIS = 6

/** Serviço em botões (os mais feitos da loja primeiro) e o valor com os preços de costume pra tocar. */
export function ServicoValor({ servicos, itens, onTocar, onValor, precosDe, somando, onSomar, semValor }: Props) {
  const [pediuTodos, setPediuTodos] = useState(false)
  // Um "Mais 2" ocuparia o lugar dos próprios dois: aí mostra tudo de uma vez
  const todos = pediuTodos || servicos.length <= VISIVEIS + 2
  // Escolhido que está fora dos 6 primeiros continua à vista
  const mostrados = todos ? servicos : servicos.filter((s, i) => i < VISIVEIS || itens.some(x => x.servicoId === s.id))
  const escolhendo = itens.length === 0 || somando

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(escolhendo ? mostrados : servicos.filter(s => itens.some(i => i.servicoId === s.id))).map(s => {
          const marcado = itens.some(i => i.servicoId === s.id)
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={marcado}
              onClick={() => onTocar(s)}
              className={`min-h-[44px] px-3.5 rounded-[12px] border-2 inline-flex items-center gap-1.5 text-[14px] font-bold text-left transition-colors ${
                marcado ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text active:bg-surface-600 md:hover:border-gray-500'}`}
            >
              {marcado && <Check size={15} strokeWidth={2.6} className="shrink-0" />}
              {s.nome}
            </button>
          )
        })}
        {escolhendo && !todos && servicos.length > mostrados.length && (
          <button
            type="button"
            onClick={() => setPediuTodos(true)}
            className="min-h-[44px] px-3.5 rounded-[12px] border-2 border-dashed border-ui-border text-[14px] font-bold text-gray-500"
          >
            Mais {servicos.length - mostrados.length}
          </button>
        )}
      </div>

      {!semValor && itens.map(i => {
        const s = servicos.find(x => x.id === i.servicoId)
        if (!s) return null
        const precos = precosDe(s)
        return (
          <div key={i.servicoId} className="space-y-2">
            {itens.length > 1 && <p className="text-[13px] font-semibold text-gray-500">{s.nome}</p>}
            <div className="flex items-center gap-2">
              <label className="relative flex-1 min-w-0 max-w-[170px]">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[15px] font-bold text-gray-500 pointer-events-none">R$</span>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Valor"
                  aria-label={`Valor de ${s.nome}`}
                  value={i.valor}
                  onChange={e => onValor(i.servicoId, e.target.value.replace(/[^\d.,]/g, ''))}
                  className="w-full h-12 rounded-[12px] border-2 border-ui-border bg-surface-700 pl-11 pr-3 text-[17px] font-extrabold text-ui-text placeholder-gray-600 placeholder:font-medium focus:border-accent outline-none"
                />
              </label>
              {precos.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0 -mr-4 pr-4 md:mr-0 md:pr-0">
                  {precos.map(p => (
                    <button
                      key={p.valor}
                      type="button"
                      onClick={() => onValor(i.servicoId, String(p.valor).replace('.', ','))}
                      className={`h-12 px-3 rounded-[12px] border shrink-0 text-[14px] font-bold leading-tight transition-colors ${
                        Number(i.valor.replace(',', '.')) === p.valor ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text active:bg-surface-600'}`}
                    >
                      {reais(p.valor)}
                      {p.origem !== 'costume' && (
                        <span className="block text-[11px] font-semibold text-gray-500">{p.origem === 'ultima' ? 'última vez' : 'tabela'}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })}

      {onSomar && itens.length > 0 && !somando && servicos.length > itens.length && (
        <button type="button" onClick={onSomar} className="min-h-[40px] -ml-1 px-1 inline-flex items-center gap-1.5 text-[14px] font-bold text-accent">
          <Plus size={16} strokeWidth={2.4} /> Somar outro serviço
        </button>
      )}
    </div>
  )
}
