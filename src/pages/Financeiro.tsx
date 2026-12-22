import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight, ArrowDownRight,
  Plus, Trash2, BarChart2, Eye, EyeOff,
  ChevronDown, ChevronUp, Download,
} from 'lucide-react'
import { Card } from '../components/Card'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts'
import { Relatorios } from './Relatorios'
import { FinanceiroMobile } from '../components/FinanceiroMobile'
import { ReceberPagamentoModal } from '../components/ReceberPagamentoModal'
import { useFinanceiro } from '../hooks/useFinanceiro'
import { useIsMobile } from '../hooks/useBreakpoint'
import { usePerfil } from '../context/PerfilContext'

export function Financeiro() {
  const fin = useFinanceiro()
  const {
    meses, mesSel, setMesSel,
    aba, setAba,
    kpisOcultos, setKpisOcultos,
    kpisFinanceiro,
    aReceber, aReceberStr,
    chartData,
    gridColor, tickColor, tooltipBg, tooltipBrd, tooltipLabel, tooltipItem, fmt,
    lancOrdenados,
    exportarCsv,
    deletarLancamentoById,
    form, setForm,
    categorias,
    FORMAS_PAGAMENTO,
    setTipo,
    salvarLancamento,
    resetForm,
    ordensPendentes,
    confirmarRecebimentoOS,
  } = fin
  const isMobile = useIsMobile()
  const { podeAbrir } = usePerfil()

  const [aReceberExpandido, setAReceberExpandido] = useState(false)
  const [modalOpen,   setModalOpen]  = useState(false)
  const [confirmar,   setConfirmar]  = useState<string | null>(null)

  const handleSalvar = () => {
    if (!salvarLancamento()) return false
    setModalOpen(false)
  }

  const closeModal = () => { setModalOpen(false); resetForm() }

  const abrirNovo = (tipo: 'entrada' | 'saida') => {
    resetForm()
    setTipo(tipo)
    setModalOpen(true)
  }

  // Atalho "Lançar no caixa" do botão "+" do celular
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const state = location.state as { novoLancamento?: boolean } | null
    if (!state?.novoLancamento) return
    setAba('lancamentos')
    abrirNovo('entrada')
    // Consome o atalho: sem isso, recarregar a página abriria o formulário de novo.
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  const abrirOS = podeAbrir('/ordens') ? (osId: string) => navigate('/ordens', { state: { openOSId: osId } }) : undefined

  const handleDelete = () => {
    if (!confirmar) return
    deletarLancamentoById(confirmar)
    setConfirmar(null)
  }

  const inputCls = 'w-full bg-surface-700 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text placeholder-gray-500 focus:outline-none focus:border-accent/50 transition-colors'
  const labelCls = 'block text-xs font-medium text-gray-400 mb-1.5'

  // ── Pedaços usados no computador e no celular ─────────────────
  const grafico = (
    <Card>
      <div className="flex items-start justify-between mb-5">
        <div>
          <h2 className="text-sm font-semibold text-ui-text">Fluxo de Caixa — Últimos 6 Meses</h2>
          <p className="text-gray-600 text-xs mt-0.5">Receita vs. Despesas</p>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={chartData} barSize={18} barGap={4} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis dataKey="mes" tick={{ fill: tickColor, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fill: tickColor, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => `R$${(v / 1000).toFixed(0)}k`}
            width={46}
          />
          <Tooltip
            contentStyle={{ background: tooltipBg, border: `1px solid ${tooltipBrd}`, borderRadius: 10 }}
            labelStyle={{ color: tooltipLabel, fontSize: 11 }}
            itemStyle={{ color: tooltipItem, fontSize: 12 }}
            formatter={(v: number) => fmt(v)}
          />
          <Legend wrapperStyle={{ fontSize: 11, color: '#6b7280' }} />
          <Bar dataKey="receita" name="Receita" fill="#10b981" radius={[4, 4, 0, 0]} />
          <Bar dataKey="despesa" name="Despesas" fill="#E94560" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  )

  const modais = (
    <>
      {/* Receber OS com a taxa da maquininha (só abre se a loja configurou) */}
      <ReceberPagamentoModal os={fin.recebendoOS} onClose={fin.fecharRecebimento} />
      {/* Modal Novo Lançamento */}
      <Modal isOpen={modalOpen} onClose={closeModal} title="Novo Lançamento" size="md">
        <div className="space-y-4">
          {/* Tipo toggle */}
          <div>
            <label className={labelCls}>Tipo</label>
            <div className="grid grid-cols-2 gap-2">
              {(['entrada', 'saida'] as const).map(t => (
                <button
                  key={t}
                  onClick={() => setTipo(t)}
                  className={`py-2 rounded-lg text-sm font-medium border transition-all ${
                    form.tipo === t
                      ? t === 'entrada'
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                        : 'bg-red-500/15 border-red-500/40 text-red-400'
                      : 'border-ui-border text-gray-500 hover:text-gray-300'
                  }`}
                >
                  {t === 'entrada' ? '▲ Entrada' : '▼ Saída'}
                </button>
              ))}
            </div>
          </div>

          {/* Categoria */}
          <div>
            <label className={labelCls}>Categoria</label>
            <select
              value={form.categoria}
              onChange={e => setForm(p => ({ ...p, categoria: e.target.value }))}
              className={inputCls}
            >
              {categorias.map(c => <option key={c}>{c}</option>)}
            </select>
          </div>

          {/* Descrição */}
          <div>
            <label className={labelCls}>Descrição <span className="text-accent">*</span></label>
            <input
              value={form.descricao}
              onChange={e => setForm(p => ({ ...p, descricao: e.target.value }))}
              placeholder="Ex: Pagamento OS #1090 — João Silva"
              className={inputCls}
            />
          </div>

          {/* Valor + Data */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Valor (R$) <span className="text-accent">*</span></label>
              <input
                type="number"
                min={0}
                step={0.01}
                value={form.valor}
                onChange={e => setForm(p => ({ ...p, valor: e.target.value }))}
                placeholder="0,00"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Data</label>
              <input
                type="date"
                value={form.data}
                onChange={e => setForm(p => ({ ...p, data: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>

          {/* Forma de pagamento */}
          <div>
            <label className={labelCls}>Forma de Pagamento</label>
            <select
              value={form.formaPagamento}
              onChange={e => setForm(p => ({ ...p, formaPagamento: e.target.value }))}
              className={inputCls}
            >
              {FORMAS_PAGAMENTO.map(f => <option key={f}>{f}</option>)}
            </select>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-1 border-t border-ui-border">
            <Button variant="secondary" onClick={closeModal}>Cancelar</Button>
            <ActionButton onClick={handleSalvar}>Salvar Lançamento</ActionButton>
          </div>
        </div>
      </Modal>

      {/* Delete confirm modal */}
      <Modal isOpen={!!confirmar} onClose={() => setConfirmar(null)} title="Excluir Lançamento" size="sm">
        <p className="text-sm text-gray-400 mb-5">
          Tem certeza que deseja excluir este lançamento? Essa ação não pode ser desfeita.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setConfirmar(null)}>Cancelar</Button>
          <Button variant="danger" onClick={handleDelete}>Excluir</Button>
        </div>
      </Modal>
    </>
  )

  if (isMobile) {
    return (
      <>
        <FinanceiroMobile fin={fin} grafico={grafico} onNovo={abrirNovo} onExcluir={setConfirmar} onAbrirOS={abrirOS} />
        {modais}
      </>
    )
  }

  return (
    <div>
      {/* Header — always visible */}
      <div className="p-6 pb-0">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-xl font-bold text-ui-text">Financeiro</h1>
            <p className="text-gray-500 text-xs mt-0.5">Receitas, despesas e fluxo de caixa</p>
          </div>
          {aba === 'lancamentos' && (
            <div className="flex items-center gap-2">
              <select
                value={mesSel}
                onChange={e => setMesSel(e.target.value)}
                className="bg-surface-700 border border-ui-border text-sm text-gray-400 rounded-lg px-3 py-2 focus:border-accent/50 transition-colors"
              >
                {meses.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
              <Button variant="secondary" onClick={exportarCsv}>
                <Download size={15} />
                Exportar CSV
              </Button>
              <Button onClick={() => setModalOpen(true)}>
                <Plus size={15} />
                Novo Lançamento
              </Button>
            </div>
          )}
        </div>

        {/* Tab switcher */}
        <div className="flex gap-1 border-b border-ui-border">
          {([
            { key: 'lancamentos' as const, label: 'Lançamentos' },
            { key: 'relatorios'  as const, label: 'Relatórios'  },
          ]).map(tab => (
            <button
              key={tab.key}
              onClick={() => setAba(tab.key)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors -mb-px ${
                aba === tab.key
                  ? 'border-accent text-accent'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              {tab.key === 'relatorios' && <BarChart2 size={14} />}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Relatórios tab */}
      {aba === 'relatorios' && <Relatorios />}

      {/* Lançamentos tab */}
      {aba === 'lancamentos' && (
      <div className="p-6 space-y-5">

      {/* KPIs */}
      <div>
        {/* Barra de privacidade — olho discreto acima dos KPIs */}
        <div className="flex justify-end mb-2">
          <button
            onClick={() => setKpisOcultos(o => !o)}
            className="flex items-center gap-1.5 text-[11px] text-gray-500 hover:text-gray-300 transition-colors px-2 py-1 rounded-lg hover:bg-surface-600/40"
            title={kpisOcultos ? 'Mostrar valores' : 'Ocultar valores'}
          >
            {kpisOcultos ? <EyeOff size={13} /> : <Eye size={13} />}
            {kpisOcultos ? 'Mostrar valores' : 'Ocultar valores'}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-4">
          {kpisFinanceiro.map(item => {
            const Icon = item.icon
            return (
              <Card key={item.label}>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[11px] text-gray-500 font-medium uppercase tracking-wider">{item.label}</p>
                    <p
                      className={`text-2xl font-bold mt-2 transition-all duration-200 ${item.value < 0 ? 'text-red-400' : 'text-ui-text'} ${
                        kpisOcultos ? 'blur-md select-none pointer-events-none' : ''
                      }`}
                    >
                      {item.valueStr}
                    </p>
                    <p className="text-[11px] text-gray-600 mt-1.5">{item.subtitle}</p>
                  </div>
                  <div className={`w-9 h-9 ${item.bg} rounded-xl flex items-center justify-center shrink-0`}>
                    <Icon size={17} className={item.color} />
                  </div>
                </div>
              </Card>
            )
          })}
        </div>

        {aReceber > 0 && (
          <div className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/8 overflow-hidden transition-all duration-300">
            <div
              className="flex items-center justify-between px-4 py-3 cursor-pointer select-none hover:bg-amber-500/5 transition-colors"
              onClick={() => setAReceberExpandido(!aReceberExpandido)}
            >
              <div className="flex items-center gap-2">
                <ArrowDownRight size={15} className="text-amber-400" />
                <div>
                  <p className="text-xs font-semibold text-amber-400 flex items-center gap-1">
                    A Receber
                    {aReceberExpandido ? <ChevronUp size={14} className="opacity-75" /> : <ChevronDown size={14} className="opacity-75" />}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5">valores entregues e ainda não recebidos</p>
                </div>
              </div>
              <p className={`text-lg font-bold text-amber-400 ${kpisOcultos ? 'blur-md select-none pointer-events-none' : ''}`}>
                {aReceberStr}
              </p>
            </div>

            {aReceberExpandido && (
              <div className="border-t border-amber-500/15 divide-y divide-amber-500/10 px-4 pb-2 max-h-60 overflow-y-auto">
                {ordensPendentes.map(os => (
                  <div key={os.id} className="py-2.5 flex items-center justify-between text-xs text-gray-300">
                    <button onClick={() => abrirOS?.(os.id)} disabled={!abrirOS} className="text-left enabled:hover:underline">
                      <p className="font-semibold text-amber-400/90">OS #{os.numero}</p>
                      <p className="text-gray-500 text-[11px] mt-0.5">{os.clienteNome}</p>
                    </button>
                    <div className="flex items-center gap-4">
                      <span className={`font-bold ${kpisOcultos ? 'blur-sm select-none pointer-events-none' : ''}`}>
                        {os.valorFormatado}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          confirmarRecebimentoOS(os.id)
                        }}
                        className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/20 transition-all cursor-pointer"
                      >
                        Confirmar recebimento
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Chart */}
      {grafico}

      {/* Lançamentos */}
      <Card padding={false}>
        <div className="px-5 py-4 border-b border-ui-border flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ui-text">Lançamentos do Mês</h2>
          <span className="text-xs text-gray-500">{lancOrdenados.length} registro{lancOrdenados.length !== 1 ? 's' : ''}</span>
        </div>
        {lancOrdenados.length === 0 ? (
          <div className="px-5 py-10 text-center text-gray-600 text-sm">
            Nenhum lançamento neste mês.
          </div>
        ) : (
          <div className="divide-y divide-ui-border">
            {lancOrdenados.map(l => (
              <div key={l.id} className="group px-5 py-3.5 flex items-center gap-4 hover:bg-surface-600/40 transition-colors">
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${l.tipo === 'entrada' ? 'bg-emerald-500/10' : 'bg-red-500/10'}`}>
                  {l.tipo === 'entrada'
                    ? <ArrowUpRight size={14} className="text-emerald-400" />
                    : <ArrowDownRight size={14} className="text-red-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-300 truncate">{l.descricao}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    {l.dataFmt} · {l.categoria} · {l.formaPagamento}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className={`text-sm font-bold ${l.tipo === 'entrada' ? 'text-emerald-400' : 'text-red-400'}`}>
                      {l.valorFormatado}
                    </p>
                    <Badge
                      label={l.tipo === 'entrada' ? 'Receita' : 'Despesa'}
                      variant={l.tipo === 'entrada' ? 'success' : 'danger'}
                    />
                  </div>
                  <button
                    onClick={() => setConfirmar(l.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition-all"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      </div>
      )}

      {modais}
    </div>
  )
}
