import { ReactNode, useRef, useEffect } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import { TelaCheia } from './TelaCheia'
import { DocumentoEscalado } from './DocumentoOrcamento'
import { VeiculoMarcaModeloSelect } from './VeiculoMarcaModeloSelect'
import { useIsMobile } from '../hooks/useBreakpoint'
import { CORES_VEICULO_OS } from '../hooks/useOrdemServico'
import type { useOrcamentoEditor } from '../hooks/useOrcamentoEditor'
import {
  ATALHOS_PAGAMENTO, ATALHOS_PRAZO, OPCOES_VALIDADE, reais, reaisCurto, type DadosLojaDocumento,
} from '../lib/orcamento'

interface OrcamentoEditorProps {
  aberta: boolean
  titulo: string
  editor: ReturnType<typeof useOrcamentoEditor>
  loja: DadosLojaDocumento
  cor: string
  salvando: boolean
  onFechar: () => void
  onSalvar: () => void
}

const inputCls =
  'w-full bg-surface-700 border border-ui-border rounded-xl px-3 py-2.5 text-[14px] text-ui-text placeholder-gray-500 focus:border-accent/60 outline-none transition-colors'
const labelCls = 'block text-[12px] font-semibold text-gray-500 mb-1.5'

function Secao({ numero, titulo, dica, children }: { numero: number; titulo: string; dica?: string; children: ReactNode }) {
  return (
    <section className="bg-surface-700 border border-ui-border rounded-2xl p-4 md:p-5">
      <div className="flex items-center gap-2.5 mb-3.5">
        <span
          className="w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-extrabold text-white shrink-0"
          style={{ background: 'var(--wrap-accent)' }}
        >
          {numero}
        </span>
        <h3 className="text-[15px] font-extrabold text-ui-text">{titulo}</h3>
        {dica && <span className="text-[12px] text-gray-500 ml-auto">{dica}</span>}
      </div>
      <div className="space-y-3.5">{children}</div>
    </section>
  )
}

function Chip({ ativo, onClick, children }: { ativo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 h-9 rounded-full text-[13px] font-semibold border transition-all ${
        ativo ? 'text-white border-transparent' : 'bg-surface-600 text-ui-text border-ui-border hover:border-gray-400'
      }`}
      style={ativo ? { background: 'var(--wrap-accent)' } : undefined}
    >
      {ativo && <Check size={13} strokeWidth={3} />}
      {children}
    </button>
  )
}

/** Formulário do orçamento. No computador, a folha do orçamento vai se montando ao lado. */
export function OrcamentoEditor({ aberta, titulo, editor, loja, cor, salvando, onFechar, onSalvar }: OrcamentoEditorProps) {
  const isMobile = useIsMobile()
  const {
    form, set,
    sugestoes, buscaAberta, setBuscaAberta, escolherCliente, digitarNome,
    carrosDoCliente, escolherCarro,
    servicos, temServico, alternarServico, editarItem, removerItem,
    novoServico, setNovoServico, adicionarServicoNovo,
    alternarPagamento, pagamentoTem,
    totais, previa,
  } = editor

  const buscaRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const fechar = (e: MouseEvent) => {
      if (buscaRef.current && !buscaRef.current.contains(e.target as Node)) setBuscaAberta(false)
    }
    document.addEventListener('mousedown', fechar)
    return () => document.removeEventListener('mousedown', fechar)
  }, [setBuscaAberta])

  const botaoSalvar = (
    <button
      onClick={onSalvar}
      disabled={salvando}
      className="h-11 px-5 rounded-xl text-[15px] font-bold text-white whitespace-nowrap transition-opacity disabled:opacity-60"
      style={{ background: 'var(--wrap-accent)' }}
    >
      {salvando ? 'Salvando…' : isMobile ? 'Salvar e ver' : 'Salvar orçamento'}
    </button>
  )

  const total = (
    <div className="min-w-0">
      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Total</p>
      <p className="text-[20px] font-extrabold text-ui-text leading-tight tabular-nums">{reais(totais.total)}</p>
      {totais.desconto > 0 && (
        <p className="text-[12px] font-semibold" style={{ color: 'var(--wrap-ok)' }}>desconto de {reais(totais.desconto)}</p>
      )}
    </div>
  )

  const formulario = (
    <div className="space-y-3 p-3 md:p-5 pb-8">
      {/* ── 1. Cliente ── */}
      <Secao numero={1} titulo="Cliente">
        <div className="relative" ref={buscaRef}>
          <label className={labelCls}>Nome</label>
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            <input
              value={form.clienteNome}
              onChange={e => digitarNome(e.target.value)}
              onFocus={() => setBuscaAberta(true)}
              placeholder="Quem pediu o orçamento"
              className={`${inputCls} pl-9`}
              autoComplete="off"
            />
          </div>
          {buscaAberta && sugestoes.length > 0 && (
            <div className="absolute z-20 left-0 right-0 top-full mt-1 bg-surface-700 border border-ui-border rounded-xl shadow-2xl overflow-hidden">
              <p className="px-3 pt-2 pb-1 text-[11px] font-semibold text-gray-500">Já é cliente?</p>
              {sugestoes.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onMouseDown={e => { e.preventDefault(); escolherCliente(c.id) }}
                  className="w-full text-left px-3 py-2.5 hover:bg-surface-600 border-t border-ui-border transition-colors"
                >
                  <p className="text-[14px] font-semibold text-ui-text">{c.nome}</p>
                  {c.telefone && <p className="text-[12px] text-gray-500">{c.telefone}</p>}
                </button>
              ))}
            </div>
          )}
          {form.clienteId && (
            <p className="mt-1.5 text-[12px] font-semibold flex items-center gap-1" style={{ color: 'var(--wrap-ok)' }}>
              <Check size={13} strokeWidth={3} /> Cliente cadastrado{form.clienteTelefone ? ` · ${form.clienteTelefone}` : ''}
            </p>
          )}
        </div>
        {!form.clienteId && (
          <div>
            <label className={labelCls}>WhatsApp <span className="font-normal text-gray-500">(opcional)</span></label>
            <input
              value={form.clienteTelefone}
              onChange={e => set('clienteTelefone', e.target.value)}
              placeholder="(11) 99999-0000"
              inputMode="tel"
              className={inputCls}
            />
          </div>
        )}
      </Secao>

      {/* ── 2. Carro ── */}
      <Secao numero={2} titulo="Carro" dica="opcional">
        {carrosDoCliente.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {carrosDoCliente.map(v => (
              <Chip key={v.id} ativo={form.veiculoId === v.id} onClick={() => escolherCarro(v.id)}>
                {[v.marca, v.modelo].filter(Boolean).join(' ')}{v.placa ? ` · ${v.placa}` : ''}
              </Chip>
            ))}
            <Chip ativo={!form.veiculoId} onClick={() => escolherCarro('')}>Outro carro</Chip>
          </div>
        )}
        {!form.veiculoId && (
          <>
            <VeiculoMarcaModeloSelect
              marca={form.marca}
              modelo={form.modelo}
              onChangeMarca={m => set('marca', m)}
              onChangeModelo={m => set('modelo', m)}
            />
            <div>
              <label className={labelCls}>Cor</label>
              <div className="flex flex-wrap gap-2">
                {CORES_VEICULO_OS.map(c => (
                  <button
                    key={c.nome}
                    type="button"
                    onClick={() => set('cor', form.cor === c.nome ? '' : c.nome)}
                    title={c.nome}
                    aria-label={c.nome}
                    className={`w-8 h-8 rounded-full border-2 transition-transform ${form.cor === c.nome ? 'scale-110' : 'border-transparent'}`}
                    style={{ background: c.hex, borderColor: form.cor === c.nome ? 'var(--wrap-accent)' : 'rgba(0,0,0,0.12)', boxShadow: form.cor === c.nome ? '0 0 0 2px var(--wrap-surface) inset' : undefined }}
                  />
                ))}
              </div>
              {form.cor && <p className="mt-1.5 text-[12px] text-gray-500">{form.cor}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-[340px]">
              <div>
                <label className={labelCls}>Ano</label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={form.ano}
                  onChange={e => set('ano', e.target.value.slice(0, 4))}
                  placeholder="Ex.: 2022"
                  className={`${inputCls} tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Placa</label>
                <input
                  value={form.placa}
                  onChange={e => set('placa', e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8))}
                  placeholder="ABC1D23"
                  className={`${inputCls} font-placa tracking-widest`}
                />
              </div>
            </div>
          </>
        )}
      </Secao>

      {/* ── 3. Serviços ── */}
      <Secao numero={3} titulo="Serviços">
        {servicos.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {servicos.map(s => (
              <Chip key={s.id} ativo={temServico(s.id)} onClick={() => alternarServico(s.id)}>
                {s.nome}
              </Chip>
            ))}
          </div>
        )}

        {form.itens.length > 0 && (
          <div className="space-y-2.5">
            {form.itens.map((item, n) => (
              <div key={`${item.servicoId}-${n}`} className="rounded-xl border border-ui-border bg-surface-600 p-3">
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="text-[12px] font-extrabold tabular-nums" style={{ color: 'var(--wrap-accent)' }}>
                    {String(n + 1).padStart(2, '0')}
                  </span>
                  <p className="flex-1 text-[14px] font-bold text-ui-text truncate">{item.nome}</p>
                  <button
                    type="button"
                    onClick={() => removerItem(n)}
                    aria-label={`Tirar ${item.nome}`}
                    className="w-8 h-8 -mr-1 rounded-lg flex items-center justify-center text-gray-500 hover:text-red-400"
                  >
                    <X size={16} />
                  </button>
                </div>
                <div className="grid grid-cols-[120px_minmax(0,1fr)] gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-gray-500 pointer-events-none">R$</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="0.01"
                      value={item.valor || ''}
                      onChange={e => editarItem(n, { valor: Number(e.target.value) || 0 })}
                      placeholder="0"
                      aria-label={`Valor de ${item.nome}`}
                      className={`${inputCls} pl-9 tabular-nums font-semibold`}
                    />
                  </div>
                  <input
                    value={item.detalhe ?? ''}
                    onChange={e => editarItem(n, { detalhe: e.target.value })}
                    placeholder="Detalhe (opcional)"
                    aria-label={`Detalhe de ${item.nome}`}
                    className={inputCls}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <input
            value={novoServico}
            onChange={e => setNovoServico(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarServicoNovo() } }}
            placeholder={servicos.length ? 'Outro serviço (ex.: Remoção de película)' : 'Nome do serviço (ex.: PPF Full)'}
            className={inputCls}
          />
          <button
            type="button"
            onClick={adicionarServicoNovo}
            disabled={!novoServico.trim()}
            className="h-[42px] px-3.5 rounded-xl bg-surface-600 border border-ui-border text-[13px] font-bold text-ui-text flex items-center gap-1 shrink-0 disabled:opacity-40"
          >
            <Plus size={15} /> Adicionar
          </button>
        </div>
        {novoServico.trim() && (
          <p className="text-[12px] text-gray-500 -mt-1.5">Ele também entra na sua lista de serviços, pra virar OS depois.</p>
        )}
      </Secao>

      {/* ── 4. Valores e condições ── */}
      <Secao numero={4} titulo="Valores e condições">
        <div>
          <label className={labelCls}>Desconto</label>
          <div className="flex gap-2">
            <div className="flex p-[3px] rounded-xl bg-surface-500 shrink-0">
              {(['valor', 'percentual'] as const).map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => set('descontoTipo', t)}
                  className={`w-12 h-9 rounded-[10px] text-[14px] font-bold transition-colors ${form.descontoTipo === t ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-500'}`}
                >
                  {t === 'valor' ? 'R$' : '%'}
                </button>
              ))}
            </div>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={form.descontoTipo === 'percentual' ? 100 : undefined}
              step="0.01"
              value={form.descontoValor || ''}
              onChange={e => set('descontoValor', Number(e.target.value) || 0)}
              placeholder="Sem desconto"
              className={`${inputCls} tabular-nums`}
            />
          </div>
          {totais.desconto > 0 && (
            <p className="mt-1.5 text-[12px] text-gray-500">
              {reaisCurto(totais.subtotal)} − {reaisCurto(totais.desconto)} = <b className="text-ui-text">{reaisCurto(totais.total)}</b>
            </p>
          )}
        </div>

        <div>
          <label className={labelCls}>Prazo de execução</label>
          <div className="flex flex-wrap gap-2 mb-2">
            {ATALHOS_PRAZO.map(p => (
              <Chip key={p} ativo={form.prazoExecucao === p} onClick={() => set('prazoExecucao', form.prazoExecucao === p ? '' : p)}>{p}</Chip>
            ))}
          </div>
          <input
            value={form.prazoExecucao}
            onChange={e => set('prazoExecucao', e.target.value)}
            placeholder="Ou escreva: ex. 4 dias úteis após a entrada do carro"
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>Condições de pagamento</label>
          <div className="flex flex-wrap gap-2 mb-2">
            {ATALHOS_PAGAMENTO.map(p => (
              <Chip key={p} ativo={pagamentoTem(p)} onClick={() => alternarPagamento(p)}>{p}</Chip>
            ))}
          </div>
          <textarea
            value={form.condicoesPagamento}
            onChange={e => set('condicoesPagamento', e.target.value)}
            rows={2}
            placeholder="Ou escreva do seu jeito"
            className={`${inputCls} resize-none`}
          />
        </div>

        <div>
          <label className={labelCls}>Validade do orçamento</label>
          <div className="grid grid-cols-3 gap-0.5 p-[3px] rounded-xl bg-surface-500">
            {OPCOES_VALIDADE.map(d => (
              <button
                key={d}
                type="button"
                onClick={() => set('validadeDias', d)}
                className={`h-9 rounded-[10px] text-[14px] font-bold transition-colors ${form.validadeDias === d ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-500'}`}
              >
                {d} dias
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={labelCls}>Observações <span className="font-normal text-gray-500">(opcional)</span></label>
          <textarea
            value={form.observacoes}
            onChange={e => set('observacoes', e.target.value)}
            rows={3}
            placeholder="Garantia do fabricante, cuidados, o que não está incluso..."
            className={`${inputCls} resize-none`}
          />
        </div>
      </Secao>
    </div>
  )

  return (
    <TelaCheia
      aberta={aberta}
      onFechar={onFechar}
      titulo={<h2 className="text-[16px] md:text-[17px] font-extrabold text-ui-text truncate">{titulo}</h2>}
      acoes={
        <>
          <div className="text-right mr-2">
            <p className="text-[18px] font-extrabold text-ui-text leading-none tabular-nums">{reais(totais.total)}</p>
            <p className="text-[12px] font-semibold mt-1" style={{ color: totais.desconto > 0 ? 'var(--wrap-ok)' : 'var(--wrap-muted)' }}>
              {totais.desconto > 0 ? `com desconto de ${reaisCurto(totais.desconto)}` : 'total do orçamento'}
            </p>
          </div>
          {botaoSalvar}
        </>
      }
      rodape={isMobile ? <div className="flex items-center justify-between gap-3">{total}{botaoSalvar}</div> : undefined}
    >
      {isMobile ? formulario : (
        <div className="h-full grid grid-cols-[minmax(0,540px)_minmax(0,1fr)]">
          <div className="h-full overflow-y-auto border-r" style={{ borderColor: 'var(--wrap-border)' }}>{formulario}</div>
          <div className="h-full overflow-y-auto px-8 py-6" style={{ background: 'var(--wrap-coluna, var(--wrap-bg))' }}>
            <p className="max-w-[794px] mx-auto mb-3 text-[12px] font-semibold text-gray-500">
              Prévia: é assim que o cliente recebe
            </p>
            <DocumentoEscalado className="max-w-[794px] mx-auto" orcamento={previa} loja={loja} cor={cor} />
          </div>
        </div>
      )}
    </TelaCheia>
  )
}
