import { type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, Package, Plus } from 'lucide-react'
import { usePerfil } from '../context/PerfilContext'
import { useHome } from '../hooks/useHome'
import { useCarrosNaLoja, type CarroNaLoja } from '../hooks/useCarrosNaLoja'
import { useIsMobile } from '../hooks/useBreakpoint'
import { KpiCard } from '../components/KpiCard'
import { ListaCarros } from '../components/ListaCarros'
import { LinhaAgenda } from '../components/LinhaAgenda'
import { useAbrirEntrada } from '../context/JanelaEntrada'
import { ConcluirOSModal } from '../components/ConcluirOSModal'
import { EntregarModal } from '../components/EntregarModal'
import { ChecklistInicio } from '../components/ChecklistInicio'
import { EscolherServicos } from '../components/EscolherServicos'
import { Modal } from '../components/Modal'
import { useBoasVindas } from '../hooks/useBoasVindas'

/** Cartão inteiro clicável (não dá pra usar <button>: tem outro botão dentro). Sem ação = cartão comum. */
function cartaoClicavel(acao: (() => void) | undefined) {
  if (!acao) return {}
  return {
    role: 'button',
    tabIndex: 0,
    onClick: acao,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget) return
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); acao() }
    },
  }
}
const CLICAVEL = 'cursor-pointer transition-[transform,background-color] active:scale-[0.99] hover:!bg-[var(--wrap-surface2)]'
const CARTAO = 'rounded-[14px] bg-surface-800 border border-ui-border'

/** Título de cada bloco do Início, com o atalho pra tela completa. */
function Titulo({ children, total, acao, onAcao }: { children: string; total?: number; acao?: string; onAcao?: () => void }) {
  return (
    <div className="flex items-center justify-between min-h-[32px] mb-1.5">
      <h2 className="text-[16px] font-extrabold text-ui-text">
        {children}{total !== undefined && total > 0 && <span className="ml-1.5 text-gray-500 font-bold">{total}</span>}
      </h2>
      {acao && onAcao && (
        <button onClick={onAcao} className="min-h-[44px] -my-2 -mr-2 px-2 text-[14px] font-bold text-accent">{acao}</button>
      )}
    </div>
  )
}

export function Home() {
  const { pode, podeAbrir } = usePerfil()
  const h = useHome()
  const loja = useCarrosNaLoja()
  const boasVindas = useBoasVindas()
  const isMobile = useIsMobile()
  const navigate = useNavigate()

  const abrirEntrada = useAbrirEntrada()

  const acaoMeta  = h.metaVazia ? undefined : h.irParaEquipe ? () => h.irParaEquipe!('metas') : h.irParaFinanceiro
  const acaoCarga = h.irParaEquipe ? () => h.irParaEquipe!('equipe') : undefined

  const abrirOS = (c: CarroNaLoja) =>
    podeAbrir('/ordens') ? navigate('/ordens', { state: { openOSId: c.os.id } }) : navigate('/patio')
  const andar = (c: CarroNaLoja) => { if (loja.andar(c)) abrirOS(c) }

  const barraMeta = (
    <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--wrap-border2)' }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${h.progresso}%`, background: 'var(--wrap-accent)' }} />
    </div>
  )

  const blocoLoja = (
    <section aria-label="Na loja agora">
      <Titulo total={loja.carros.length} acao={loja.carros.length > 0 ? 'Ver pátio' : undefined} onAcao={() => navigate('/patio')}>Na loja agora</Titulo>
      {loja.carros.length > 0 ? (
        <ListaCarros carros={loja.carros.slice(0, 6)} podeDar={loja.podeDar} onAndar={andar} onAbrir={abrirOS} />
      ) : (
        <div className={`${CARTAO} flex items-center justify-between gap-3 px-4 py-4`}>
          <p className="text-[14px] text-gray-500">Nenhum carro na loja.</p>
          {pode('entrada') && (
            <button onClick={() => abrirEntrada({ modo: 'entrada' })} className="h-11 px-4 rounded-[12px] bg-accent text-white text-[14px] font-extrabold inline-flex items-center gap-1.5 shrink-0">
              <Plus size={17} strokeWidth={2.6} /> Dar entrada
            </button>
          )}
        </div>
      )}
      {loja.carros.length > 6 && (
        <button onClick={() => navigate('/patio')} className="w-full min-h-[44px] text-[14px] font-bold text-accent">Ver os {loja.carros.length} carros</button>
      )}
    </section>
  )

  const blocoAgenda = (
    <section aria-label="Agenda">
      <Titulo acao={h.irParaAgendamento ? 'Ver agenda' : undefined} onAcao={h.irParaAgendamento}>{h.agenda[0]?.ehHoje ? 'Faltam chegar hoje' : 'Próximo agendamento'}</Titulo>
      <div className={`${CARTAO} divide-y divide-ui-border overflow-hidden`}>
        {h.agenda.length === 0 && <p className="px-4 py-4 text-[14px] text-gray-500">Ninguém agendado.</p>}
        {h.agenda.slice(0, 4).map(item => (
          <LinhaAgenda
            key={item.id}
            horario={item.horario}
            legenda={item.passou ? 'passou' : item.diaLabel}
            alerta={item.passou}
            carro={item.carro}
            detalhe={[item.cliente, item.servicoNome].filter(Boolean).join(' · ')}
            onAbrir={h.abrirAgendamento ? () => h.abrirAgendamento!(item.id) : undefined}
            onChegou={item.ehHoje && pode('entrada') ? () => abrirEntrada({ modo: 'entrada', agendamentoId: item.id }) : undefined}
          />
        ))}
      </div>
    </section>
  )

  const blocoEstoque = h.estoqueBaixo && (
    <button onClick={h.irParaEstoque} className={`${CARTAO} ${CLICAVEL} w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3 text-left`}>
      <Package size={19} className="text-amber-400 shrink-0" />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-bold text-ui-text">{h.estoqueBaixo.total === 1 ? '1 produto acabando' : `${h.estoqueBaixo.total} produtos acabando`}</span>
        <span className="block text-[13px] text-gray-500 truncate">{h.estoqueBaixo.nomes}</span>
      </span>
      <ChevronRight size={18} className="text-gray-500 shrink-0" />
    </button>
  )

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* ── Topo ─────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 max-md:!-mb-1">
        <div>
          <h1 className="sr-only">Início</h1>
          <p className="text-2xl max-md:text-[22px] font-extrabold font-display text-ui-text">{h.saudacao}</p>
          <p className="text-[14px] mt-0.5 first-letter:uppercase text-gray-500">{h.dataHojeLabel}</p>
        </div>
      </div>

      {/* ── Comece por aqui (loja nova) ───────────────────────── */}
      {boasVindas.mostrarChecklist && (
        <ChecklistInicio
          passos={boasVindas.passos}
          feitos={boasVindas.feitos}
          total={boasVindas.total}
          proximo={boasVindas.proximo}
          tudoPronto={boasVindas.tudoPronto}
          onFechar={boasVindas.fecharChecklist}
        />
      )}

      {isMobile ? (
        <>
          {blocoLoja}
          {blocoAgenda}

          {/* Dinheiro: hoje e o mês, com a meta junto */}
          {h.resumo ? (
            <section aria-label="Dinheiro">
              <Titulo acao="Ver caixa" onAcao={h.irParaFinanceiro}>Dinheiro</Titulo>
              <div className="grid grid-cols-2 gap-2.5">
                <button onClick={h.irParaFinanceiro} className={`${CARTAO} p-3.5 text-left active:scale-[0.99] transition-transform`}>
                  <span className="block text-[13px] font-semibold text-gray-500">Hoje</span>
                  <span className="block text-[22px] font-extrabold text-ui-text leading-tight mt-0.5">{h.resumo.hojeStr}</span>
                  <span className="block text-[13px] text-gray-500 mt-1">ontem {h.resumo.ontemStr}</span>
                </button>
                <button onClick={h.metaVazia ? h.irParaMetas : h.irParaFinanceiro} className={`${CARTAO} p-3.5 text-left active:scale-[0.99] transition-transform`}>
                  <span className="block text-[13px] font-semibold text-gray-500 first-letter:uppercase">{h.resumo.mesNome}</span>
                  <span className="block text-[22px] font-extrabold text-ui-text leading-tight mt-0.5">{h.faturamentoMesStr}</span>
                  {h.metaVazia
                    ? <span className="block text-[13px] font-bold text-accent mt-1">Definir meta</span>
                    : <span className="block mt-2">{barraMeta}<span className="block text-[13px] text-gray-500 mt-1">{h.progresso}% de {h.metaMesStr}</span></span>}
                </button>
              </div>
            </section>
          ) : h.concluidasHoje > 0 && (
            <p className="text-[14px] text-gray-500">{h.concluidasHoje === 1 ? '1 OS concluída hoje' : `${h.concluidasHoje} OS concluídas hoje`}.</p>
          )}

          {blocoEstoque}
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6">
          <div className="space-y-6 min-w-0">
            <section aria-label="Hoje em números">
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                {h.kpis.map(k => <KpiCard key={k.label} {...k} />)}
              </div>
            </section>
            {blocoLoja}
          </div>

          <div className="space-y-6">
            {blocoAgenda}

            {/* Meta do mês — sempre visível pro dono (gerente não vê o faturamento) */}
            {h.mostrarMeta && (
              <div {...cartaoClicavel(acaoMeta)} className={`${CARTAO} p-4 ${acaoMeta ? CLICAVEL : ''}`}>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[14px] font-bold text-ui-text">Meta do mês</p>
                  {!h.metaVazia && <span className="text-[13px] font-extrabold text-ui-text">{h.progresso}%</span>}
                </div>
                {h.metaVazia ? (
                  <button onClick={h.irParaMetas} className="text-[14px] font-bold text-accent">Configurar agora</button>
                ) : (
                  <>
                    {barraMeta}
                    <p className="text-[13px] text-gray-500 mt-2">
                      {h.faturamentoMesStr} de {h.metaMesStr}. Faltam {h.faltamStr} em {h.diasRestantes} dia{h.diasRestantes !== 1 ? 's' : ''}.
                    </p>
                  </>
                )}
              </div>
            )}

            {blocoEstoque}

            {/* Carga da equipe: só com 2 pessoas ou mais (com uma só, é sempre 100%) */}
            {h.equipe.length > 1 && (
              <div {...cartaoClicavel(acaoCarga)} className={`${CARTAO} p-4 ${acaoCarga ? CLICAVEL : ''}`}>
                <p className="text-[14px] font-bold text-ui-text mb-3">Carga da equipe</p>
                <div className="space-y-3">
                  {h.equipe.map(m => (
                    <div key={m.id} className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[12px] font-bold bg-accent/10 text-accent">{m.iniciais}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-[13px] font-semibold truncate text-ui-text">{m.nome.split(' ')[0]}</p>
                          <p className="text-[12px] shrink-0 ml-1 text-gray-500">{m.ativo} {m.ativo === 1 ? 'carro' : 'carros'}</p>
                        </div>
                        <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--wrap-border2)' }}>
                          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${m.maxAtivo > 0 ? Math.round((m.ativo / m.maxAtivo) * 100) : 0}%`, background: 'var(--wrap-accent)' }} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConcluirOSModal os={loja.concluindo} onClose={loja.fecharConcluir} />
      <EntregarModal os={loja.entregando} onClose={loja.fecharEntregar} />

      <Modal
        isOpen={boasVindas.servicosOpen}
        onClose={boasVindas.fecharServicos}
        title="Quais serviços sua loja faz?"
        size="lg"
      >
        <EscolherServicos
          onConcluido={boasVindas.fecharServicos}
          classeLista="overflow-y-auto pr-2 -mr-2 max-h-[calc(100dvh_-_17rem_-_var(--safe-top)_-_var(--safe-bottom))] md:max-h-[58vh]"
        />
      </Modal>
    </div>
  )
}
