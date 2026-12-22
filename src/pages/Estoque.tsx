import { useState } from 'react'
import {
  Package, AlertTriangle, Plus, Pencil, PackagePlus, PackageMinus, Trash2,
  Search, History, ChevronDown, MoreHorizontal, Minus,
} from 'lucide-react'
import { Card } from '../components/Card'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import { BottomSheet } from '../components/BottomSheet'
import type { Produto } from '../types'
import { useEstoque, unidadeExibicao } from '../hooks/useEstoque'
import type { ProdutoEnriquecido } from '../hooks/useEstoque'
import { useIsMobile } from '../hooks/useBreakpoint'
import { usePerfil } from '../context/PerfilContext'
import { formatarQtdUnidade } from '../lib/estoqueFormato'
import type { NivelEstoque } from '../lib/estoqueFormato'

const COR_NIVEL: Record<NivelEstoque, string> = {
  critico: 'var(--wrap-danger)',
  baixo:   'var(--wrap-ambar)',
  ok:      'var(--wrap-ok)',
}

/** Barrinha de nível: quanto sobrou da bobina, ou onde está em relação ao mínimo. */
function BarraNivel({ produto, className = '' }: { produto: ProdutoEnriquecido; className?: string }) {
  return (
    <div className={`h-1.5 rounded-full overflow-hidden ${className}`} style={{ background: 'var(--wrap-border2)' }}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${Math.max(produto.nivelPct * 100, produto.quantidade > 0 ? 4 : 0)}%`, background: COR_NIVEL[produto.nivel] }}
      />
    </div>
  )
}

export function Estoque() {
  const podeExcluir = usePerfil().pode('excluir')
  const {
    search, setSearch,
    filtrados,
    kpisEstoque,
    criticosCount,
    CATEGORIAS,
    UNIDADES,
    form, setForm,
    isRolo,
    custoPorMetroStr,
    prepararNovo,
    prepararEditar,
    salvarProduto,
    registrarEntrada,
    registrarBaixa,
    deletarProdutoById,
    historicoProduto,
    historicoItens,
    historicoCarregando,
    historicoPodeExpandir,
    abrirHistorico,
    fecharHistorico,
    expandirHistorico,
    nomeAutor,
  } = useEstoque()

  const [produtoModal, setProdutoModal] = useState<'novo' | 'editar' | null>(null)

  const [baixaProduto, setBaixaProduto] = useState<Produto | null>(null)
  const [baixaQtd,     setBaixaQtd]     = useState('1')
  const [baixaMotivo,  setBaixaMotivo]  = useState('')

  const [entradaProduto, setEntradaProduto] = useState<Produto | null>(null)
  const [entradaQtd,     setEntradaQtd]     = useState('1')

  const [deletarId, setDeletarId] = useState<string | null>(null)

  const isMobile = useIsMobile()
  /** Celular: "⋯" de um produto abre Editar / Histórico / Excluir. */
  const [menuProduto, setMenuProduto] = useState<ProdutoEnriquecido | null>(null)

  const abrirBaixa = (p: Produto) => {
    setBaixaProduto(p)
    setBaixaQtd('1')
    setBaixaMotivo('')
  }

  const abrirEntrada = (p: Produto) => {
    setEntradaProduto(p)
    setEntradaQtd('1')
  }

  const handleSalvarProduto = () => {
    if (!salvarProduto()) return false
    setProdutoModal(null)
  }

  const handleRegistrarEntrada = () => {
    if (!entradaProduto) return
    if (registrarEntrada(entradaProduto, entradaQtd)) setEntradaProduto(null)
  }

  const handleBaixa = () => {
    if (!baixaProduto) return
    if (registrarBaixa(baixaProduto, baixaQtd, baixaMotivo)) setBaixaProduto(null)
  }

  const handleDeletar = () => {
    if (!deletarId) return
    deletarProdutoById(deletarId)
    setDeletarId(null)
  }

  const inputCls = 'w-full bg-surface-700 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
  const labelCls = 'block text-xs font-medium text-gray-400 mb-1.5'
  // Editar um produto nunca muda a quantidade em estoque (ver comentário em
  // useEstoque.ts/salvarProduto) — os dois campos que representariam isso
  // (Metragem do rolo / Qtd. Inicial) ficam travados só na edição; mudar
  // quantidade depois da criação é sempre via Entrada/Baixa (que geram
  // histórico) ou consumo em OS.
  const editandoProduto = produtoModal === 'editar'

  return (
    <div className="p-4 space-y-5 md:p-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-ui-text">Estoque</h1>
          <p className="text-gray-500 text-xs mt-0.5">Controle de materiais e insumos</p>
        </div>
        <Button onClick={() => { prepararNovo(); setProdutoModal('novo') }}>
          <Plus size={15} />
          Novo Produto
        </Button>
      </div>

      {/* KPIs: 2 por linha no celular */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpisEstoque.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.label} className="min-w-0 [&>div]:h-full">
              <Card>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] text-gray-500 font-medium uppercase tracking-wider">{item.label}</p>
                    <p className={`text-2xl font-bold mt-1.5 ${item.color}`}>{item.value}</p>
                  </div>
                  <div className={`max-md:hidden w-9 h-9 ${item.bg} rounded-xl flex items-center justify-center shrink-0`}>
                    <Icon size={17} className={item.color} />
                  </div>
                </div>
              </Card>
            </div>
          )
        })}
      </div>

      {/* Critical alert */}
      {criticosCount > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 flex items-center gap-3">
          <AlertTriangle size={16} className="text-amber-400 shrink-0" />
          <p className="text-sm text-amber-400">
            <span className="font-semibold">{criticosCount} {criticosCount === 1 ? 'item' : 'itens'}</span>{' '}
            com estoque abaixo do mínimo — faça um pedido de reposição.
          </p>
        </div>
      )}

      {/* Tabela Desktop / Cards Mobile */}
      <Card padding={false}>
        <div className="px-4 md:px-5 py-4 border-b border-ui-border flex flex-col md:flex-row md:items-center gap-3">
          <h2 className="text-sm font-semibold text-ui-text shrink-0">Produtos em Estoque</h2>
          <div className="relative flex-1 w-full md:max-w-xs md:ml-auto">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por nome, categoria..."
              className="w-full bg-surface-700 border border-ui-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-gray-300 placeholder-gray-600 focus:outline-none focus:border-accent/50 transition-colors"
            />
          </div>
        </div>

        {/* Computador: tabela com Entrar/Baixar sempre à vista.
            Ordem dos botões no HTML (Editar, Entrar, Baixar, Histórico, Excluir) é a que
            o e2e usa (nth); a ordem na tela muda só pelo CSS `order`. */}
        {!isMobile && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-ui-border">
                {['Produto', 'Categoria', 'Em estoque', 'Mín.', 'Valor Unit.', 'Status', ''].map((h) => (
                  <th key={h} className="text-left py-2.5 px-4 text-[10px] font-semibold text-gray-600 uppercase tracking-wider">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ui-border">
              {filtrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-gray-600 text-sm">
                    Nenhum produto encontrado.
                  </td>
                </tr>
              ) : filtrados.map((produto) => (
                <tr key={produto.id} className="hover:bg-[var(--wrap-surface2)] transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${produto.critico ? 'bg-red-500/10' : 'bg-surface-600'}`}>
                        <Package size={14} className={produto.critico ? 'text-red-400' : 'text-gray-500'} />
                      </div>
                      <div className="min-w-[170px]">
                        <p className="text-sm font-medium text-ui-text leading-tight">{produto.nome}</p>
                        {(produto.sku || produto.fornecedor) && (
                          <p className="text-[11px] text-gray-500 mt-0.5">{[produto.fornecedor, produto.sku].filter(Boolean).join(' · ')}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-sm text-gray-400">{produto.categoria}</td>
                  <td className="py-3.5 px-4 min-w-[150px]">
                    <div className="flex items-baseline gap-1.5">
                      <span className={`text-sm font-bold whitespace-nowrap ${produto.critico ? 'text-red-400' : 'text-ui-text'}`}>{produto.qtdStr}</span>
                      {produto.bobinaStr && <span className="text-[11px] text-gray-500 whitespace-nowrap">{produto.bobinaStr}</span>}
                    </div>
                    <BarraNivel produto={produto} className="mt-1.5 w-32" />
                  </td>
                  <td className="py-3.5 px-4 text-sm text-gray-500 whitespace-nowrap">{produto.minimoStr}</td>
                  <td className="py-3.5 px-4 text-sm font-semibold text-ui-text whitespace-nowrap">{produto.valorUnitarioStr}</td>
                  <td className="py-3.5 px-4">
                    <Badge label={produto.critico ? 'Crítico' : 'Normal'} variant={produto.critico ? 'danger' : 'success'} />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1">
                      <button onClick={() => { prepararEditar(produto); setProdutoModal('editar') }} title="Editar" aria-label="Editar" className="order-3 p-1.5 rounded-lg hover:bg-surface-500 text-gray-500 hover:text-ui-text transition-colors"><Pencil size={14} /></button>
                      <button onClick={() => abrirEntrada(produto)} className="order-1 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors whitespace-nowrap"><PackagePlus size={13} /> Entrar</button>
                      <button onClick={() => abrirBaixa(produto)} className="order-2 flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors whitespace-nowrap mr-1"><PackageMinus size={13} /> Baixar</button>
                      <button onClick={() => abrirHistorico(produto)} title="Histórico" aria-label="Histórico" className="order-4 p-1.5 rounded-lg hover:bg-blue-500/10 text-gray-500 hover:text-blue-400 transition-colors"><History size={14} /></button>
                      {podeExcluir && <button onClick={() => setDeletarId(produto.id)} title="Excluir" aria-label="Excluir" className="order-5 p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition-colors"><Trash2 size={14} /></button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}

        {/* Celular: uma linha por produto, quantidade grande + barra de nível,
            Entrar/Baixar à vista e o resto no "⋯". */}
        {isMobile && (
        <div className="divide-y divide-ui-border">
          {filtrados.length === 0 ? (
            <div className="py-10 text-center text-gray-600 text-sm">Nenhum produto encontrado.</div>
          ) : filtrados.map((produto) => (
            <div key={produto.id} className="px-4 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-ui-text leading-snug">{produto.nome}</p>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">
                    {[produto.categoria, produto.fornecedor].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-lg font-extrabold leading-tight whitespace-nowrap ${produto.critico ? 'text-red-400' : 'text-ui-text'}`}>
                    {produto.qtdStr}
                  </p>
                  <p className="text-[11px] text-gray-500 whitespace-nowrap">
                    {produto.bobinaStr ?? `mín. ${produto.minimoStr}`}
                  </p>
                </div>
              </div>
              <BarraNivel produto={produto} className="mt-2.5" />
              <div className="flex items-center gap-2 mt-3">
                <button onClick={() => abrirEntrada(produto)} className="flex-1 h-9 rounded-lg bg-emerald-500/10 text-emerald-400 text-[13px] font-semibold flex items-center justify-center gap-1.5">
                  <Plus size={15} /> Entrar
                </button>
                <button onClick={() => abrirBaixa(produto)} className="flex-1 h-9 rounded-lg bg-amber-500/10 text-amber-400 text-[13px] font-semibold flex items-center justify-center gap-1.5">
                  <Minus size={15} /> Baixar
                </button>
                <button onClick={() => setMenuProduto(produto)} aria-label={`Mais opções de ${produto.nome}`} className="w-9 h-9 rounded-lg bg-surface-600 text-gray-400 flex items-center justify-center shrink-0">
                  <MoreHorizontal size={17} />
                </button>
              </div>
            </div>
          ))}
        </div>
        )}
      </Card>

      {/* Celular: Editar / Histórico / Excluir de um produto */}
      <BottomSheet aberto={menuProduto !== null} onFechar={() => setMenuProduto(null)} titulo={menuProduto?.nome ?? ''}>
        {menuProduto && (
          <div className="space-y-1.5">
            {[
              { label: 'Editar cadastro',     icon: Pencil,  cor: 'var(--wrap-text)',   acao: () => { prepararEditar(menuProduto); setProdutoModal('editar') } },
              { label: 'Ver histórico',       icon: History, cor: 'var(--wrap-text)',   acao: () => abrirHistorico(menuProduto) },
              ...(podeExcluir ? [{ label: 'Excluir produto', icon: Trash2, cor: 'var(--wrap-danger)', acao: () => setDeletarId(menuProduto.id) }] : []),
            ].map(item => {
              const Icon = item.icon
              return (
                <button
                  key={item.label}
                  onClick={() => { setMenuProduto(null); item.acao() }}
                  className="w-full flex items-center gap-3 px-3 py-3 rounded-xl text-[15px] font-semibold bg-surface-700 border border-ui-border"
                  style={{ color: item.cor }}
                >
                  <Icon size={17} /> {item.label}
                </button>
              )
            })}
          </div>
        )}
      </BottomSheet>

      {/* Modal Novo / Editar Produto */}
      <Modal
        isOpen={produtoModal !== null}
        onClose={() => setProdutoModal(null)}
        title={produtoModal === 'novo' ? 'Novo Produto' : 'Editar Produto'}
        size="lg"
      >
        <div className="space-y-4">
          {/* Nome + SKU */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Nome <span className="text-accent">*</span></label>
              <input
                value={form.nome}
                onChange={e => setForm(p => ({ ...p, nome: e.target.value }))}
                placeholder="Ex: Filme PPF Xpel Ultimate"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>SKU</label>
              <input
                value={form.sku}
                onChange={e => setForm(p => ({ ...p, sku: e.target.value }))}
                placeholder="Ex: XPEL-ULT-60"
                className={inputCls}
              />
            </div>
          </div>

          {/* Categoria + Fornecedor */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Categoria</label>
              <select
                value={form.categoria}
                onChange={e => setForm(p => ({ ...p, categoria: e.target.value }))}
                className={inputCls}
              >
                {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Fornecedor</label>
              <input
                value={form.fornecedor}
                onChange={e => setForm(p => ({ ...p, fornecedor: e.target.value }))}
                placeholder="Ex: Xpel Brasil"
                className={inputCls}
              />
            </div>
          </div>

          {/* Rolo fields for PPF / Envelopamento */}
          {isRolo ? (
            <div className="space-y-3">
              <div
                className="px-3.5 py-2.5 rounded-xl text-xs text-gray-500"
                style={{ backgroundColor: 'rgba(52,211,153,0.06)', border: '1px solid rgba(52,211,153,0.18)' }}
              >
                Para filmes vendidos por metro, informe a metragem e o custo total do rolo. O custo por metro é calculado automaticamente.
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Metragem total do rolo (m) <span className="text-accent">*</span></label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={form.metragemRolo}
                    onChange={e => setForm(p => ({ ...p, metragemRolo: e.target.value }))}
                    placeholder="Ex: 30"
                    className={inputCls}
                    disabled={editandoProduto}
                  />
                  {editandoProduto && (
                    <p className="mt-1 text-[11px] text-gray-500">Pra mudar a metragem em estoque, use Entrada/Baixa.</p>
                  )}
                </div>
                <div>
                  <label className={labelCls}>Valor pago pelo rolo (R$) <span className="text-accent">*</span></label>
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={form.valorRolo}
                    onChange={e => setForm(p => ({ ...p, valorRolo: e.target.value }))}
                    placeholder="Ex: 3000"
                    className={inputCls}
                  />
                </div>
              </div>
              {custoPorMetroStr && (
                <div
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl"
                  style={{ backgroundColor: 'rgba(52,211,153,0.06)', border: '1px solid rgba(52,211,153,0.18)' }}
                >
                  <span className="text-xs text-gray-500">Custo por metro calculado</span>
                  <span className="text-sm font-bold" style={{ color: 'var(--wrap-ok)' }}>
                    {custoPorMetroStr}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Quantidade + Mínimo + Unidade */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>{editandoProduto ? 'Quantidade em Estoque' : 'Qtd. Inicial'}</label>
                  <input
                    type="number"
                    min={0}
                    value={form.quantidade}
                    onChange={e => setForm(p => ({ ...p, quantidade: e.target.value }))}
                    className={inputCls}
                    disabled={editandoProduto}
                  />
                  {editandoProduto && (
                    <p className="mt-1 text-[11px] text-gray-500">Pra mudar a quantidade, use Entrada/Baixa.</p>
                  )}
                </div>
                <div>
                  <label className={labelCls}>Estoque Mínimo</label>
                  <input
                    type="number"
                    min={0}
                    value={form.minimo}
                    onChange={e => setForm(p => ({ ...p, minimo: e.target.value }))}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Unidade</label>
                  <select
                    value={form.unidade}
                    onChange={e => setForm(p => ({ ...p, unidade: e.target.value }))}
                    className={inputCls}
                  >
                    {UNIDADES.map(u => <option key={u}>{u}</option>)}
                  </select>
                </div>
              </div>

              {/* Valor Unitário */}
              <div>
                <label className={labelCls}>Valor Unitário (R$) <span className="text-accent">*</span></label>
                <input
                  type="number"
                  min={0}
                  step={0.01}
                  value={form.valorUnitario}
                  onChange={e => setForm(p => ({ ...p, valorUnitario: e.target.value }))}
                  placeholder="0,00"
                  className={inputCls}
                />
              </div>
            </>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-1 border-t border-ui-border">
            <Button variant="secondary" onClick={() => setProdutoModal(null)}>Cancelar</Button>
            <ActionButton onClick={handleSalvarProduto}>
              {produtoModal === 'novo' ? 'Cadastrar Produto' : 'Salvar Alterações'}
            </ActionButton>
          </div>
        </div>
      </Modal>

      {/* Modal Entrada de Estoque */}
      <Modal
        isOpen={entradaProduto !== null}
        onClose={() => setEntradaProduto(null)}
        title="Entrada de Estoque"
        size="sm"
      >
        {entradaProduto && (
          <div className="space-y-4">
            <div className="bg-surface-700 border border-ui-border rounded-xl px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center shrink-0">
                <Package size={15} className="text-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-ui-text">{entradaProduto.nome}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Estoque atual: <span className="text-ui-text font-semibold">{formatarQtdUnidade(entradaProduto.quantidade, unidadeExibicao(entradaProduto))}</span>
                </p>
              </div>
            </div>

            <div>
              <label className={labelCls}>Quantidade a Adicionar <span className="text-accent">*</span></label>
              <input
                type="number"
                min={1}
                value={entradaQtd}
                onChange={e => setEntradaQtd(e.target.value)}
                className={inputCls}
                autoFocus
              />
            </div>

            <div className="flex justify-end gap-2 pt-1 border-t border-ui-border">
              <Button variant="secondary" onClick={() => setEntradaProduto(null)}>Cancelar</Button>
              <Button onClick={handleRegistrarEntrada}>Registrar Entrada</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Baixa de Estoque */}
      <Modal
        isOpen={baixaProduto !== null}
        onClose={() => setBaixaProduto(null)}
        title="Baixa de Estoque"
        size="sm"
      >
        {baixaProduto && (
          <div className="space-y-4">
            <div className="bg-surface-700 border border-ui-border rounded-xl px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 bg-amber-500/10 rounded-lg flex items-center justify-center shrink-0">
                <Package size={15} className="text-amber-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-ui-text">{baixaProduto.nome}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Estoque atual: <span className="text-ui-text font-semibold">{formatarQtdUnidade(baixaProduto.quantidade, unidadeExibicao(baixaProduto))}</span>
                </p>
              </div>
            </div>
            <div>
              <label className={labelCls}>Quantidade a Baixar <span className="text-accent">*</span></label>
              <input
                type="number"
                min={1}
                max={baixaProduto.quantidade}
                value={baixaQtd}
                onChange={e => setBaixaQtd(e.target.value)}
                className={inputCls}
                autoFocus
              />
            </div>
            <div>
              <label className={labelCls}>Motivo</label>
              <input
                value={baixaMotivo}
                onChange={e => setBaixaMotivo(e.target.value)}
                placeholder="Ex: Uso em OS #1087, perda, vencimento..."
                className={inputCls}
              />
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-ui-border">
              <Button variant="secondary" onClick={() => setBaixaProduto(null)}>Cancelar</Button>
              <Button variant="danger" onClick={handleBaixa}>Registrar Baixa</Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal Excluir Produto */}
      <Modal isOpen={!!deletarId} onClose={() => setDeletarId(null)} title="Excluir Produto" size="sm">
        <p className="text-sm text-gray-400 mb-5">
          Tem certeza que deseja excluir este produto? Essa ação não pode ser desfeita.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDeletarId(null)}>Cancelar</Button>
          <Button variant="danger" onClick={handleDeletar}>Excluir</Button>
        </div>
      </Modal>

      {/* Modal Histórico de Movimentação */}
      <Modal
        isOpen={historicoProduto !== null}
        onClose={fecharHistorico}
        title={`Histórico — ${historicoProduto?.nome ?? ''}`}
        size="lg"
      >
        {historicoProduto && (
          <div className="space-y-4">
            <div className="bg-surface-700 border border-ui-border rounded-xl px-4 py-3 flex items-center gap-3">
              <div className="w-8 h-8 bg-blue-500/10 rounded-lg flex items-center justify-center shrink-0">
                <History size={15} className="text-blue-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-ui-text">{historicoProduto.nome}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  Estoque atual: <span className="text-ui-text font-semibold">{formatarQtdUnidade(historicoProduto.quantidade, unidadeExibicao(historicoProduto))}</span>
                </p>
              </div>
            </div>

            {historicoCarregando ? (
              <p className="text-sm text-gray-500 text-center py-8">Carregando...</p>
            ) : historicoItens.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-8">Nenhuma movimentação neste período.</p>
            ) : (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-ui-border">
                      {['Data', 'Tipo', 'Qtd.', 'Motivo', 'Quem fez'].map(h => (
                        <th key={h} className="text-left py-2 px-2 text-[10px] font-semibold text-gray-600 uppercase tracking-wider sticky top-0 bg-surface-800">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ui-border">
                    {historicoItens.map(mov => (
                      <tr key={mov.id}>
                        <td className="py-2 px-2 text-xs text-gray-400 whitespace-nowrap">
                          {new Date(mov.createdAt).toLocaleDateString('pt-BR')}{' '}
                          <span className="text-gray-600">
                            {new Date(mov.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </td>
                        <td className="py-2 px-2">
                          <Badge
                            label={mov.tipo === 'entrada' ? 'Entrada' : mov.tipo === 'saida' ? 'Saída' : 'Ajuste'}
                            variant={mov.tipo === 'entrada' ? 'success' : mov.tipo === 'saida' ? 'warning' : 'default'}
                          />
                        </td>
                        <td className={`py-2 px-2 text-sm font-semibold whitespace-nowrap ${mov.delta > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                          {mov.delta > 0 ? '+' : ''}{formatarQtdUnidade(mov.delta, unidadeExibicao(historicoProduto))}
                        </td>
                        <td className="py-2 px-2 text-xs text-gray-500">
                          {mov.motivo || (mov.origem !== 'ajuste_manual' ? 'Consumo em OS' : '—')}
                        </td>
                        <td className="py-2 px-2 text-xs text-gray-500">{nomeAutor(mov)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {historicoPodeExpandir && !historicoCarregando && (
              <button
                onClick={expandirHistorico}
                className="w-full flex items-center justify-center gap-1.5 py-2 text-xs text-gray-500 hover:text-ui-text transition-colors"
              >
                <ChevronDown size={13} /> Ver período maior
              </button>
            )}

            <div className="flex justify-end pt-1 border-t border-ui-border">
              <Button variant="secondary" onClick={fecharHistorico}>Fechar</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
