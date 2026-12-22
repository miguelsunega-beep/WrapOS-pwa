import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Package, Plus, Pencil, PackagePlus, PackageMinus, Trash2, History, ChevronDown, Minus,
} from 'lucide-react'
import { Card } from '../components/Card'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import { BottomSheet } from '../components/BottomSheet'
import { CampoBusca, Filtros } from '../components/Filtros'
import type { Produto } from '../types'
import { useEstoque, unidadeExibicao } from '../hooks/useEstoque'
import type { FiltroEstoque, ProdutoEnriquecido } from '../hooks/useEstoque'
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

/** Quantidade grande, com menos e mais: quase sempre é 1 ou 2, sem abrir teclado. */
function CampoQtd({ valor, onChange, rotulo, max, passo }: { valor: string; onChange: (v: string) => void; rotulo: string; max?: number; passo: number }) {
  const n = parseFloat(valor) || 0
  const andar = (d: number) => onChange(String(Math.max(0, Math.round((n + d) * 100) / 100)))
  const botao = 'w-14 h-14 rounded-[14px] bg-surface-600 text-ui-text flex items-center justify-center shrink-0 disabled:opacity-40'
  return (
    <label className="block">
      <span className="block text-[13px] font-semibold text-gray-500 mb-1.5">{rotulo}</span>
      <span className="flex items-center gap-2.5">
        <button type="button" onClick={() => andar(-passo)} disabled={n <= passo} aria-label="Menos" className={botao}><Minus size={20} /></button>
        <input
          type="number" inputMode="decimal" min={0} step={passo < 1 ? 0.1 : 1} max={max} value={valor}
          onChange={e => onChange(e.target.value)} onFocus={e => e.target.select()} aria-label={rotulo}
          className="flex-1 min-w-0 h-14 rounded-[14px] border-2 border-ui-border bg-surface-700 text-center text-[24px] md:text-[24px] font-extrabold text-ui-text focus:border-accent outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
        />
        <button type="button" onClick={() => andar(passo)} disabled={max !== undefined && n + passo > max} aria-label="Mais" className={botao}><Plus size={20} /></button>
      </span>
    </label>
  )
}

export function Estoque() {
  const { pode } = usePerfil()
  const podeExcluir = pode('excluir')
  const {
    search, setSearch,
    filtrados, totalProdutos, filtro, setFiltro, valorTotalStr,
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

  // Aviso do Início ("3 produtos acabando") já abre filtrado
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const state = location.state as { filtro?: FiltroEstoque } | null
    if (!state?.filtro) return
    setFiltro(state.filtro)
    setSearch('')
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  /** Celular: tocar no produto abre Editar / Histórico / Excluir. */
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
    <div className="p-4 space-y-4 md:space-y-5 md:p-6">

      {/* Topo */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] md:text-xl font-extrabold text-ui-text">Estoque</h1>
          {pode('valores') && totalProdutos > 0 && <p className="text-[13px] text-gray-500">{valorTotalStr} em produtos</p>}
        </div>
        <button onClick={() => { prepararNovo(); setProdutoModal('novo') }} className="h-11 md:h-10 px-4 rounded-[12px] bg-accent text-white text-[14px] font-extrabold inline-flex items-center gap-1.5 shrink-0">
          <Plus size={17} strokeWidth={2.6} /> Novo Produto
        </button>
      </div>

      {/* Busca e filtros */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <CampoBusca valor={search} onChange={setSearch} placeholder="Produto, categoria ou fornecedor" />
        <Filtros<FiltroEstoque>
          filtro={filtro} onFiltro={setFiltro} semFiltro="todos"
          opcoes={[
            { valor: 'todos', label: 'Todos', total: totalProdutos },
            ...(criticosCount > 0 ? [{ valor: 'acabando' as const, label: 'Acabando', total: criticosCount }] : []),
          ]}
        />
      </div>

      {/* Tabela no computador, lista no celular */}
      <Card padding={false}>
        {/* Computador: tabela com Entrar/Baixar sempre à vista.
            Ordem dos botões no HTML (Editar, Entrar, Baixar, Histórico, Excluir) é a que
            o e2e usa (nth); a ordem na tela muda só pelo CSS `order`. */}
        {!isMobile && (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-ui-border">
                {['Produto', 'Categoria', 'Em estoque', 'Mín.', 'Valor Unit.', 'Status', ''].map((h) => (
                  <th key={h} className="text-left py-3 px-4 text-[12px] font-semibold text-gray-500">{h}</th>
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

        {/* Celular: uma linha por produto. Menos e mais do lado da quantidade; tocar no nome abre o resto. */}
        {isMobile && (
        <div className="divide-y divide-ui-border">
          {filtrados.length === 0 ? (
            <div className="py-10 px-4 text-center text-gray-500 text-[14px]">{search ? `Nada encontrado pra “${search.trim()}”.` : 'Nenhum produto cadastrado.'}</div>
          ) : filtrados.map((produto) => (
            <div key={produto.id} className="flex items-center gap-2 pl-3.5 pr-2.5 py-2.5">
              <button onClick={() => setMenuProduto(produto)} aria-label={`${produto.nome}: editar, histórico`} className="flex-1 min-w-0 min-h-[44px] text-left">
                <span className="line-clamp-2 text-[15px] font-bold text-ui-text leading-snug">{produto.nome}</span>
                <span className="block text-[12px] text-gray-500 truncate">
                  {produto.critico
                    ? <span className="font-bold text-red-400">acabando</span>
                    : produto.bobinaStr ?? `mínimo ${produto.minimoStr}`}
                </span>
                <BarraNivel produto={produto} className="mt-1.5 max-w-[150px]" />
              </button>
              <button onClick={() => abrirBaixa(produto)} aria-label={`Baixar ${produto.nome}`} className="w-11 h-11 rounded-[12px] bg-surface-600 text-ui-text flex items-center justify-center shrink-0"><Minus size={18} /></button>
              <span className={`w-[72px] text-center text-[15px] font-extrabold leading-tight ${produto.critico ? 'text-red-400' : 'text-ui-text'}`}>{produto.qtdStr}</span>
              <button onClick={() => abrirEntrada(produto)} aria-label={`Entrar ${produto.nome}`} className="w-11 h-11 rounded-[12px] bg-accent/10 text-accent flex items-center justify-center shrink-0"><Plus size={18} /></button>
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
                aria-label="Categoria"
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
                    aria-label="Unidade"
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

      {/* Entrada de Estoque */}
      <Modal
        isOpen={entradaProduto !== null}
        onClose={() => setEntradaProduto(null)}
        title="Entrada de Estoque"
        size="sm"
        rodape={entradaProduto && (
          <button onClick={handleRegistrarEntrada} className="w-full h-[52px] rounded-[14px] bg-accent text-white text-[16px] font-extrabold">Registrar Entrada</button>
        )}
      >
        {entradaProduto && (
          <div className="space-y-5">
            <p className="text-[16px] font-extrabold text-ui-text leading-snug">
              {entradaProduto.nome}
              <span className="block text-[13px] font-medium text-gray-500 mt-0.5">
                Tem {formatarQtdUnidade(entradaProduto.quantidade, unidadeExibicao(entradaProduto))}
                {parseFloat(entradaQtd) > 0 && <> · vai ficar com <b className="text-ui-text">{formatarQtdUnidade(entradaProduto.quantidade + parseFloat(entradaQtd), unidadeExibicao(entradaProduto))}</b></>}
              </span>
            </p>
            <CampoQtd rotulo="Quanto chegou?" valor={entradaQtd} onChange={setEntradaQtd} passo={1} />
          </div>
        )}
      </Modal>

      {/* Baixa de Estoque */}
      <Modal
        isOpen={baixaProduto !== null}
        onClose={() => setBaixaProduto(null)}
        title="Baixa de Estoque"
        size="sm"
        rodape={baixaProduto && (
          <button onClick={handleBaixa} className="w-full h-[52px] rounded-[14px] bg-accent text-white text-[16px] font-extrabold">Registrar Baixa</button>
        )}
      >
        {baixaProduto && (
          <div className="space-y-5">
            <p className="text-[16px] font-extrabold text-ui-text leading-snug">
              {baixaProduto.nome}
              <span className="block text-[13px] font-medium text-gray-500 mt-0.5">
                Tem {formatarQtdUnidade(baixaProduto.quantidade, unidadeExibicao(baixaProduto))}
                {parseFloat(baixaQtd) > 0 && parseFloat(baixaQtd) <= baixaProduto.quantidade && <> · vai ficar com <b className="text-ui-text">{formatarQtdUnidade(baixaProduto.quantidade - parseFloat(baixaQtd), unidadeExibicao(baixaProduto))}</b></>}
              </span>
            </p>
            <CampoQtd rotulo="Quanto saiu?" valor={baixaQtd} onChange={setBaixaQtd} max={baixaProduto.quantidade} passo={baixaProduto.tipoControle === 'bobina' ? 0.5 : 1} />
            <div>
              <p className="text-[13px] font-semibold text-gray-500 mb-1.5">Motivo <span className="font-medium">(se quiser)</span></p>
              <div className="flex flex-wrap gap-2 mb-2">
                {['Usei', 'Perdi ou estragou', 'Acerto de contagem'].map(m => (
                  <button key={m} type="button" aria-pressed={baixaMotivo === m} onClick={() => setBaixaMotivo(baixaMotivo === m ? '' : m)} className={`min-h-[40px] px-3 rounded-[11px] border-2 text-[13px] font-bold ${baixaMotivo === m ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text'}`}>{m}</button>
                ))}
              </div>
              <input value={baixaMotivo} onChange={e => setBaixaMotivo(e.target.value)} placeholder="Ou escreva: usado na OS 120…" aria-label="Motivo da baixa" className={inputCls} />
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
                        <th key={h} className="text-left py-2 px-2 text-[12px] font-semibold text-gray-500 sticky top-0 bg-surface-800">{h}</th>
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
