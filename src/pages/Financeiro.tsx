import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronRight, Download, Eye, EyeOff, Minus, Plus, Printer, Trash2 } from 'lucide-react'
import { Relatorios } from './Relatorios'
import { AReceber } from '../components/AReceber'
import { Button } from '../components/Button'
import { CampoBusca, Filtros } from '../components/Filtros'
import { LancamentoModal } from '../components/LancamentoModal'
import { ListaBarras } from '../components/ListaBarras'
import { Modal } from '../components/Modal'
import { ReceberPagamentoModal } from '../components/ReceberPagamentoModal'
import { useFinanceiro, type LancamentoEnriquecido } from '../hooks/useFinanceiro'
import { useIsMobile } from '../hooks/useBreakpoint'
import { imprimir } from '../utils/imprimir'
import { usePerfil } from '../context/PerfilContext'

const POR_VEZ = 40
const CARTAO  = 'rounded-[14px] bg-surface-700 border border-ui-border shadow-card'

const ABAS = [
  { key: 'lancamentos', label: 'Lançamentos' },
  { key: 'relatorios',  label: 'Relatórios'  },
] as const

export function Financeiro() {
  const fin = useFinanceiro()
  const isMobile = useIsMobile()
  const { podeAbrir } = usePerfil()
  const location = useLocation()
  const navigate = useNavigate()

  const [lancando, setLancando]       = useState(false)
  const [excluindo, setExcluindo]     = useState<LancamentoEnriquecido | null>(null)
  const [linhaAberta, setLinhaAberta] = useState<string | null>(null)
  const [limite, setLimite]           = useState(POR_VEZ)

  const lancar = (tipo: 'entrada' | 'saida') => { fin.abrirForm(tipo); setLancando(true) }

  // Atalho "Caixa" do botão "+" do celular
  useEffect(() => {
    const state = location.state as { novoLancamento?: boolean } | null
    if (!state?.novoLancamento) return
    fin.setAba('lancamentos')
    lancar('saida')
    // Consome o atalho: sem isso, recarregar a página abriria o formulário de novo.
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  useEffect(() => { setLimite(POR_VEZ); setLinhaAberta(null) }, [fin.filtro, fin.busca, fin.mesSel])

  const abrirOS = podeAbrir('/ordens') ? (osId: string) => navigate('/ordens', { state: { openOSId: osId } }) : undefined
  const oculto  = fin.kpisOcultos ? 'blur-md select-none pointer-events-none' : ''
  const naLista = fin.aba === 'lancamentos'

  /** Lançado na mão some na hora (dá pra desfazer); o que veio de uma OS pergunta antes. */
  const excluir = (l: LancamentoEnriquecido) => { if (l.osId) setExcluindo(l); else fin.deletarLancamentoById(l.id) }

  const visiveis = fin.lista.slice(0, limite)

  // ── Pedaços ─────────────────────────────────────────────────────
  const mes = (
    <label className="relative inline-flex items-center text-accent md:rounded-[10px] md:border md:border-ui-border md:bg-surface-700 md:text-ui-text md:pl-3.5 md:pr-3">
      <select
        value={fin.mesSel}
        onChange={e => fin.setMesSel(e.target.value)}
        aria-label="Mês"
        className="appearance-none bg-transparent h-9 md:h-10 pr-6 font-bold md:text-[14px] cursor-pointer outline-none"
      >
        {fin.meses.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
      </select>
      <ChevronDown size={17} strokeWidth={2.2} className="absolute right-0 md:right-3 pointer-events-none" />
    </label>
  )

  const abas = (
    <div className="grid grid-cols-2 gap-0.5 p-[3px] rounded-[13px] bg-surface-500 md:w-[300px] print:hidden">
      {ABAS.map(a => (
        <button
          key={a.key}
          onClick={() => fin.setAba(a.key)}
          aria-pressed={fin.aba === a.key}
          className={`h-[38px] rounded-[10px] text-[14px] font-bold transition-colors ${
            fin.aba === a.key ? 'bg-surface-800 text-ui-text shadow-sm' : 'text-gray-400'}`}
        >
          {a.label}
        </button>
      ))}
    </div>
  )

  const numeros = (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-4">
      {fin.kpisFinanceiro.map(k => {
        const ligado = k.filtro !== undefined && fin.filtro === k.filtro
        const cor = k.tom === 'ok' ? 'text-emerald-400' : k.tom === 'danger' ? 'text-red-400' : 'text-gray-400'
        return (
          <button
            key={k.label}
            type="button"
            aria-pressed={k.filtro ? ligado : undefined}
            onClick={() => {
              if (k.filtro) fin.setFiltro(ligado ? 'tudo' : k.filtro)
              else if (k.label === 'Ticket médio') fin.setAba('relatorios')
              else fin.setFiltro('tudo')
            }}
            className={`${CARTAO} px-3.5 py-3 md:p-4 min-w-0 text-left transition-colors md:hover:border-gray-500 ${ligado ? '!border-accent' : ''}`}
          >
            <p className={`flex items-center gap-1.5 text-[13px] md:text-[14px] font-semibold ${cor}`}>
              {k.tom === 'ok'     && <ArrowUpRight size={16} strokeWidth={2.4} />}
              {k.tom === 'danger' && <ArrowDownRight size={16} strokeWidth={2.4} />}
              {k.label}
            </p>
            <p className={`mt-0.5 md:mt-1 text-[22px] md:text-[26px] font-extrabold tracking-tight leading-snug truncate ${k.value < 0 ? 'text-red-400' : 'text-ui-text'} ${oculto}`}>
              {k.valueStr}
            </p>
            <p className="max-md:hidden mt-1 text-[13px] text-gray-500 truncate">{k.detalhe}</p>
          </button>
        )
      })}
    </div>
  )

  const linha = (l: LancamentoEnriquecido) => {
    const entrada = l.tipo === 'entrada'
    const aberta  = linhaAberta === l.id
    const abrir   = l.osId && abrirOS ? () => abrirOS(l.osId!) : undefined
    const icone = (
      <span className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 ${entrada ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
        {entrada ? <ArrowUpRight size={18} strokeWidth={2.2} /> : <ArrowDownRight size={18} strokeWidth={2.2} />}
      </span>
    )
    const texto = (
      <span className="min-w-0">
        <span className={`block text-[15px] font-bold leading-snug text-ui-text ${aberta ? '' : 'truncate'}`}>{l.titulo}</span>
        <span className={`block text-[13px] text-gray-500 ${aberta ? '' : 'truncate'}`}>{l.detalhe}</span>
      </span>
    )
    const valor = (
      <span className={`text-[15px] font-extrabold whitespace-nowrap tabular-nums ${entrada ? 'text-emerald-400' : 'text-red-400'} ${oculto}`}>{l.valorFormatado}</span>
    )

    if (!isMobile) return (
      <div key={l.id} className="flex items-center border-t border-ui-border hover:bg-surface-600 transition-colors">
        <button
          type="button" onClick={abrir} disabled={!abrir} title={abrir ? 'Abrir a OS' : undefined}
          className="flex-1 min-w-0 grid grid-cols-[36px_minmax(0,1fr)_auto_16px] items-center gap-3 pl-4 pr-1 py-2.5 text-left"
        >
          {icone}{texto}{valor}
          {abrir ? <ChevronRight size={16} className="text-gray-600" /> : <span />}
        </button>
        <button type="button" onClick={() => excluir(l)} aria-label={`Excluir ${l.titulo}`} title="Excluir" className="w-10 h-10 mr-2 rounded-lg flex items-center justify-center text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-colors">
          <Trash2 size={16} />
        </button>
      </div>
    )

    return (
      <div key={l.id} className="border-t border-ui-border">
        <button type="button" onClick={() => setLinhaAberta(aberta ? null : l.id)} aria-expanded={aberta} className="w-full grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-2.5 text-left">
          {icone}{texto}{valor}
        </button>
        {aberta && (
          <div className="px-3.5 pb-3 flex justify-end gap-2">
            {abrir && <button type="button" onClick={abrir} className="h-11 px-4 rounded-xl text-[14px] font-bold bg-surface-600 text-ui-text">Abrir a OS</button>}
            <button type="button" onClick={() => excluir(l)} className="h-11 px-3.5 rounded-xl flex items-center gap-2 text-[14px] font-bold bg-red-500/10 text-red-400">
              <Trash2 size={17} /> Excluir
            </button>
          </div>
        )}
      </div>
    )
  }

  const lista = (
    <section className={`${CARTAO} overflow-hidden`}>
      <div className="px-3.5 md:px-4 py-3 space-y-3">
        <div className="flex items-center gap-3 max-md:flex-wrap">
          <Filtros
            opcoes={[
              { valor: 'tudo',    label: 'Tudo',   total: fin.totais.tudo    },
              { valor: 'entrada', label: 'Entrou', total: fin.totais.entrada },
              { valor: 'saida',   label: 'Saiu',   total: fin.totais.saida   },
            ]}
            filtro={fin.filtro}
            onFiltro={fin.setFiltro}
          />
          {(fin.totais.tudo > 8 || fin.busca) && (
            <CampoBusca valor={fin.busca} onChange={fin.setBusca} placeholder="Cliente, descrição ou valor" className="md:ml-auto md:max-w-[280px]" />
          )}
        </div>
      </div>
      {visiveis.map(linha)}
      {fin.lista.length === 0 && (
        <p className="px-4 py-10 text-center text-[14px] text-gray-500 border-t border-ui-border">
          {fin.busca ? `Nada com “${fin.busca.trim()}” neste mês.` : 'Nada lançado neste mês.'}
        </p>
      )}
      {fin.lista.length > limite && (
        <button type="button" onClick={() => setLimite(n => n + POR_VEZ)} className="w-full h-12 border-t border-ui-border text-[14px] font-bold text-accent">
          Ver mais {Math.min(POR_VEZ, fin.lista.length - limite)}
        </button>
      )}
    </section>
  )

  const receber = (
    <AReceber pendentes={fin.ordensPendentes} total={fin.aReceberStr} oculto={oculto} onRecebi={fin.confirmarRecebimentoOS} onAbrirOS={abrirOS} />
  )

  return (
    <div className="px-4 pt-3.5 pb-6 md:p-6 space-y-3 md:space-y-5 print:p-0">
      {/* Título, mês e ações */}
      <div className="flex items-start md:items-center gap-1 md:gap-2.5 print:hidden">
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight leading-tight text-ui-text">Financeiro</h1>
          {isMobile && naLista && mes}
        </div>
        {naLista && (
          <>
            {!isMobile && mes}
            <button
              onClick={() => fin.setKpisOcultos(o => !o)}
              aria-label={fin.kpisOcultos ? 'Mostrar valores' : 'Ocultar valores'}
              title={fin.kpisOcultos ? 'Mostrar valores' : 'Ocultar valores'}
              className="w-11 h-11 md:w-10 md:h-10 rounded-[10px] flex items-center justify-center text-gray-400 md:border md:border-ui-border md:bg-surface-700 md:hover:bg-surface-600"
            >
              {fin.kpisOcultos ? <EyeOff size={isMobile ? 22 : 18} strokeWidth={1.8} /> : <Eye size={isMobile ? 22 : 18} strokeWidth={1.8} />}
            </button>
            <button
              onClick={fin.exportarCsv}
              aria-label="Baixar planilha"
              title="Baixar planilha"
              className="w-11 h-11 max-md:-mr-2 md:w-10 md:h-10 rounded-[10px] flex items-center justify-center text-gray-400 md:border md:border-ui-border md:bg-surface-700 md:hover:bg-surface-600"
            >
              <Download size={isMobile ? 22 : 18} strokeWidth={1.8} />
            </button>
            {!isMobile && <Button onClick={() => lancar('saida')} className="h-10"><Plus size={16} strokeWidth={2.4} /> Lançar no caixa</Button>}
          </>
        )}
        {!naLista && (
          <button
            onClick={() => imprimir('imprimindo-relatorio')}
            aria-label="Imprimir ou salvar em PDF"
            title="Imprimir ou salvar em PDF"
            className="w-11 h-11 max-md:-mr-2 md:w-10 md:h-10 rounded-[10px] flex items-center justify-center text-gray-400 md:border md:border-ui-border md:bg-surface-700 md:hover:bg-surface-600"
          >
            <Printer size={isMobile ? 22 : 18} strokeWidth={1.8} />
          </button>
        )}
      </div>

      {abas}

      {!naLista ? <Relatorios /> : (
        <>
          {numeros}
          {isMobile ? (
            <>
              {receber}
              <div className="grid grid-cols-2 gap-2.5">
                <button onClick={() => lancar('saida')} className="h-12 rounded-xl bg-surface-700 border border-[color:var(--wrap-border2)] flex items-center justify-center gap-2 text-[15px] font-bold text-ui-text active:bg-surface-600">
                  <Minus size={20} strokeWidth={2.6} className="text-red-400" /> Lançar saída
                </button>
                <button onClick={() => lancar('entrada')} className="h-12 rounded-xl bg-surface-700 border border-[color:var(--wrap-border2)] flex items-center justify-center gap-2 text-[15px] font-bold text-ui-text active:bg-surface-600">
                  <Plus size={20} strokeWidth={2.6} className="text-emerald-400" /> Lançar entrada
                </button>
              </div>
              {lista}
            </>
          ) : (
            <div className={fin.ordensPendentes.length > 0 || fin.saidasPorCategoria.length > 0 ? 'grid grid-cols-[minmax(0,1fr)_360px] gap-5 items-start' : ''}>
              {lista}
              <div className="space-y-5">
                {receber}
                {fin.saidasPorCategoria.length > 0 && (
                  <section className={`${CARTAO} p-4`}>
                    <h2 className="text-[16px] font-extrabold text-ui-text mb-3">Pra onde foi</h2>
                    <ListaBarras itens={fin.saidasPorCategoria} oculto={oculto} />
                  </section>
                )}
              </div>
            </div>
          )}
        </>
      )}

      <LancamentoModal fin={fin} aberto={lancando} onClose={() => setLancando(false)} />
      <ReceberPagamentoModal os={fin.recebendoOS} onClose={fin.fecharRecebimento} />
      <Modal isOpen={excluindo !== null} onClose={() => setExcluindo(null)} title="Excluir lançamento" size="sm">
        <p className="text-[15px] text-ui-text">Esse valor veio de uma OS. Ele sai do caixa, mas a OS continua marcada como paga.</p>
        <div className="grid grid-cols-2 gap-2.5 mt-5">
          <Button variant="secondary" className="h-12" onClick={() => setExcluindo(null)}>Voltar</Button>
          <Button variant="danger" className="h-12" onClick={() => { if (excluindo) fin.deletarLancamentoById(excluindo.id); setExcluindo(null) }}>Excluir</Button>
        </div>
      </Modal>
    </div>
  )
}
