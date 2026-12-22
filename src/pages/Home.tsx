import { usePerfil } from '../context/PerfilContext'
import { useState, type KeyboardEvent } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { useHome } from '../hooks/useHome'
import { AcaoCard } from '../components/AcaoCard'
import { KpiCard } from '../components/KpiCard'
import { CheckinRapido } from '../components/CheckinRapido'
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

export function Home() {
  const podeNovaOS = usePerfil().pode('os')
  const {
    saudacao,
    dataHojeLabel,
    totalAtencao,
    acoes,
    kpis,
    mostrarMeta,
    metaVazia,
    metaMesStr,
    faturamentoMesStr,
    progresso,
    faltamStr,
    diasRestantes,
    equipe,
    proximoAgendamento,
    irParaAgendamento,
    abrirAgendamento,
    irParaEquipe,
    irParaFinanceiro,
    irParaNovaOS,
    irParaMetas,
  } = useHome()

  const boasVindas = useBoasVindas()

  // Toque em qualquer lugar do cartão abre o agendamento; sem nenhum marcado, abre a agenda
  const acaoProximo = proximoAgendamento && abrirAgendamento
    ? () => abrirAgendamento(proximoAgendamento.id)
    : irParaAgendamento
  const acaoMeta = metaVazia ? undefined : irParaEquipe ? () => irParaEquipe('metas') : irParaFinanceiro
  const acaoCarga = irParaEquipe ? () => irParaEquipe('equipe') : undefined

  const [checkinAgendamentoId, setCheckinAgendamentoId] = useState<string | null>(null)

  return (
    <div className="p-4 md:p-6 space-y-6">
      <h1 className="sr-only">Início</h1>

      {/* ── Header ──────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4 max-md:!mt-1">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1
              className="text-2xl font-bold font-display"
              style={{ color: 'var(--wrap-text)' }}
            >
              {saudacao}
            </h1>
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider bg-emerald-500/15 text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Ao vivo
            </span>
          </div>
          <p className="text-sm mt-0.5 first-letter:uppercase" style={{ color: 'var(--wrap-muted)' }}>
            {dataHojeLabel}
            {totalAtencao > 0 && (
              <> · {totalAtencao} {totalAtencao === 1 ? 'item precisa' : 'itens precisam'} de você hoje</>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {podeNovaOS && <button
            onClick={irParaNovaOS}
            className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold transition-colors hover:bg-[var(--wrap-surface2)]"
            style={{ border: '1px solid var(--wrap-border2)', color: 'var(--wrap-text)' }}
          >
            <Plus size={13} />
            Nova OS
          </button>}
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

      {/* ── 2-col grid ──────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_288px] gap-5">

        {/* ── LEFT ──────────────────────────────────────────── */}
        <div className="space-y-5 min-w-0">

          {/* Atenção */}
          {acoes.length > 0 && (
            <section>
              <p
                className="h-[15px] text-[10px] font-semibold uppercase tracking-widest mb-2.5 flex items-center gap-1.5"
                style={{ color: 'var(--wrap-muted)' }}
              >
                Precisa da sua atenção
                <span className="w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {acoes.length}
                </span>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {acoes.map(a => (
                  <AcaoCard
                    key={a.id}
                    {...a}
                    secondaryLabel={a.id === 'checkin' ? 'Dar entrada' : undefined}
                    onSecondary={a.id === 'checkin' && a.agendamentoId ? () => setCheckinAgendamentoId(a.agendamentoId!) : undefined}
                  />
                ))}
              </div>
            </section>
          )}

          {/* KPIs */}
          <section>
            <p
              className="text-[10px] font-semibold uppercase tracking-widest mb-2.5"
              style={{ color: 'var(--wrap-muted)' }}
            >
              Hoje em números
            </p>
            <div className="grid grid-cols-2 auto-rows-fr md:auto-rows-auto xl:grid-cols-4 gap-3">
              {kpis.map(k => (
                <KpiCard key={k.label} {...k} />
              ))}
            </div>
          </section>

          {/* Próximo agendamento */}
          <section
            {...cartaoClicavel(acaoProximo)}
            aria-label="Próximo agendamento"
            className={`rounded-[14px] overflow-hidden ${acaoProximo ? CLICAVEL : ''}`}
            style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }}
          >
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ borderBottom: '1px solid var(--wrap-border)' }}
            >
              <h2 className="text-sm font-semibold" style={{ color: 'var(--wrap-text)' }}>
                Próximo agendamento
              </h2>
              {irParaAgendamento && (
                <button
                  onClick={e => { e.stopPropagation(); irParaAgendamento() }}
                  className="text-xs font-medium transition-opacity hover:opacity-70 -my-3 py-3 -mr-2 px-2"
                  style={{ color: 'var(--wrap-accent)' }}
                >
                  Ver agenda →
                </button>
              )}
            </div>

            {!proximoAgendamento ? (
              <p className="py-8 text-center text-sm" style={{ color: 'var(--wrap-muted)' }}>
                Nenhum agendamento futuro.
              </p>
            ) : (
              <div className="flex gap-3 md:gap-4 px-4 py-3.5 md:px-5 md:py-4">
                <div className="flex flex-col items-start shrink-0 w-14">
                  <span
                    className="text-[11px] font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--wrap-accent)' }}
                  >
                    {proximoAgendamento.diaLabel}
                  </span>
                  <span className="text-[20px] font-medium mt-1" style={{ color: 'var(--wrap-text)' }}>
                    {proximoAgendamento.horario}
                  </span>
                </div>

                <div className="shrink-0 self-stretch" style={{ width: '0.5px', background: 'var(--wrap-border)' }} />

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold truncate" style={{ color: 'var(--wrap-text)' }}>
                    {proximoAgendamento.clienteVeiculo}
                  </p>
                  <p className="text-xs truncate mt-0.5" style={{ color: 'var(--wrap-muted)' }}>
                    {proximoAgendamento.servicoNome}
                  </p>
                  <div className="flex items-center gap-2 mt-2">
                    <span
                      className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ background: 'rgb(var(--wrap-accent-rgb) / 0.15)', color: 'var(--wrap-accent)' }}
                    >
                      {proximoAgendamento.statusLabel}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--wrap-muted)' }}>
                      Box {proximoAgendamento.box}
                    </span>
                  </div>
                </div>
                {acaoProximo && <ChevronRight size={18} className="shrink-0 self-center" style={{ color: 'var(--wrap-muted)' }} />}
              </div>
            )}
          </section>
        </div>

        {/* ── RIGHT ─────────────────────────────────────────── */}
        <div>

          {/* Spacer invisível — alinha o topo do card com as seções da coluna
              esquerda, que sempre têm um rótulo (uppercase + mb-2.5) acima do
              primeiro card. Sem isso o card fica ~26px mais alto que o resto. */}
          <p
            className="max-lg:hidden text-[10px] font-semibold uppercase tracking-widest mb-2.5 invisible"
            aria-hidden="true"
          >
            Meta do mês
          </p>

          <div className="space-y-4">
          {/* Meta do mês — sempre visível pro dono (gerente não vê o faturamento) */}
          {mostrarMeta && <div
            {...cartaoClicavel(acaoMeta)}
            className={`rounded-[14px] p-5 ${acaoMeta ? CLICAVEL : ''}`}
            style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }}
          >
            <div className="flex items-center justify-between mb-1">
              <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--wrap-muted)' }}>
                Meta do mês
              </p>
              {!metaVazia && (
                <span className="text-xs font-bold" style={{ color: 'var(--wrap-text)' }}>
                  {progresso}%
                </span>
              )}
            </div>

            {metaVazia ? (
              <div className="mt-2">
                <p className="text-sm" style={{ color: 'var(--wrap-muted)' }}>
                  Nenhuma meta configurada este mês.
                </p>
                <button
                  onClick={irParaMetas}
                  className="mt-2 text-xs font-semibold transition-opacity hover:opacity-70"
                  style={{ color: 'var(--wrap-accent)' }}
                >
                  Configurar agora →
                </button>
              </div>
            ) : (
              <>
                <p className="text-2xl font-bold mt-1" style={{ color: 'var(--wrap-text)' }}>
                  {faturamentoMesStr}
                </p>
                <p className="text-xs" style={{ color: 'var(--wrap-muted)' }}>de {metaMesStr}</p>

                <div
                  className="w-full h-1.5 rounded-full mt-3 overflow-hidden"
                  style={{ background: 'var(--wrap-border2)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${progresso}%`, background: 'var(--wrap-accent)' }}
                  />
                </div>

                <div className="flex items-center justify-between mt-2">
                  <p className="text-xs" style={{ color: 'var(--wrap-muted)' }}>
                    Faltam {faltamStr}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--wrap-muted)' }}>
                    {diasRestantes} dia{diasRestantes !== 1 ? 's' : ''} restante{diasRestantes !== 1 ? 's' : ''}
                  </p>
                </div>
              </>
            )}
          </div>}

          {/* Carga da equipe */}
          {equipe.length > 0 && (
            <div
              {...cartaoClicavel(acaoCarga)}
              className={`rounded-[14px] p-5 ${acaoCarga ? CLICAVEL : ''}`}
              style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }}
            >
              <p className="text-[10px] font-semibold uppercase tracking-widest mb-3" style={{ color: 'var(--wrap-muted)' }}>
                Carga da equipe
              </p>
              <div className="space-y-3">
                {equipe.map(m => (
                  <div key={m.id} className="flex items-center gap-2.5">
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[10px] font-bold"
                      style={{ background: 'rgb(var(--wrap-accent-rgb) / 0.18)', color: 'var(--wrap-accent)' }}
                    >
                      {m.iniciais}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-semibold truncate" style={{ color: 'var(--wrap-text)' }}>
                          {m.nome.split(' ')[0]}
                        </p>
                        <p className="text-[10px] shrink-0 ml-1" style={{ color: 'var(--wrap-muted)' }}>
                          {m.ativo} ativo{m.ativo !== 1 ? 's' : ''}
                        </p>
                      </div>
                      <div className="w-full h-1 rounded-full overflow-hidden" style={{ background: 'var(--wrap-border2)' }}>
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${m.maxAtivo > 0 ? Math.round((m.ativo / m.maxAtivo) * 100) : 0}%`,
                            background: 'var(--wrap-accent)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>

        </div>
      </div>

      <CheckinRapido
        open={checkinAgendamentoId !== null}
        onClose={() => setCheckinAgendamentoId(null)}
        agendamentoId={checkinAgendamentoId ?? undefined}
      />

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
