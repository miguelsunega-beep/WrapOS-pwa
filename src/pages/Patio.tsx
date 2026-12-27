import { useRef, useState, useMemo } from 'react'
import {
  DndContext, DragOverlay,
  MouseSensor, TouchSensor,
  useSensor, useSensors,
  useDroppable, useDraggable,
} from '@dnd-kit/core'
import type { DragStartEvent, DragEndEvent } from '@dnd-kit/core'
import { Calendar, TrendingUp, LayoutGrid, AlertTriangle, Car, Plus } from 'lucide-react'
import { OSModal } from '../components/OSModal'
import { ConcluirOSModal } from '../components/ConcluirOSModal'
import { EntregarModal } from '../components/EntregarModal'
import { useAbrirEntrada } from '../context/JanelaEntrada'
import { AbasOS } from '../components/AbasOS'
import { BotaoPasso, ETAPA, ListaCarros } from '../components/ListaCarros'
import { FichaOSTecnico } from '../components/FichaOSTecnico'
import { Placa } from '../components/Placa'
import { usePerfil } from '../context/PerfilContext'
import { useIsMobile } from '../hooks/useBreakpoint'
import { toast } from 'sonner'
import { usePatio } from '../hooks/usePatio'
import { useCarrosNaLoja, type CarroNaLoja } from '../hooks/useCarrosNaLoja'
import { nomeCarro } from '../lib/carro'
import type { EtapaPatio } from '../lib/patioEtapa'

// ── Stat chips (status bar) ───────────────────────────────────────

interface StatChipProps {
  label: string
  value: string | number
  color?: string
  icon: React.ElementType
  onClick?: () => void
}

function StatChip({ label, value, color, icon: Icon, onClick }: StatChipProps) {
  const inner = (
    <>
      <Icon size={14} className={color ? '' : 'text-gray-500'} style={color ? { color } : undefined} />
      <div>
        <p className="text-[12px] font-semibold text-gray-500">{label}</p>
        <p className={`text-[15px] font-bold leading-tight ${color ? '' : 'text-ui-text'}`} style={color ? { color } : undefined}>
          {value}
        </p>
      </div>
    </>
  )
  const base = 'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface-600 border border-ui-border w-full text-left'
  if (onClick) {
    return (
      <button onClick={onClick} className={`${base} transition-colors hover:border-gray-500 hover:bg-surface-500 cursor-pointer`}>
        {inner}
      </button>
    )
  }
  return <div className={base}>{inner}</div>
}

// ── Cartão do quadro ──────────────────────────────────────────────

interface CartaoProps {
  c:        CarroNaLoja
  podeDar:  boolean
  onAbrir:  (c: CarroNaLoja) => void
  onAndar:  (c: CarroNaLoja) => void
  /** Cópia que acompanha o mouse enquanto arrasta. */
  arrastando?: boolean
  listeners?:  React.HTMLAttributes<HTMLDivElement>
}

function CartaoCarro({ c, podeDar, onAbrir, onAndar, arrastando, listeners }: CartaoProps) {
  return (
    <div
      className="cursor-pointer select-none rounded-xl p-3.5 bg-surface-800 border transition-colors hover:border-gray-500"
      style={{
        borderColor: c.atrasado ? 'rgb(var(--tom-vermelho) / 0.45)' : 'var(--wrap-border)',
        boxShadow: arrastando ? '0 8px 24px rgba(0,0,0,0.35)' : undefined,
        touchAction: 'manipulation',
      }}
      onClick={() => onAbrir(c)}
      {...listeners}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-extrabold leading-tight text-ui-text">{c.carro}</p>
          <p className="text-[13px] text-gray-500 truncate mt-0.5">{c.servico || 'Escolher o serviço'}</p>
        </div>
        <Placa placa={c.placa} />
      </div>
      <div className="flex items-center justify-between gap-2 mt-3">
        <div className="min-w-0">
          <p className="text-[13px] text-gray-500 truncate">{c.cliente || '—'}</p>
          {c.prazo && (
            <p className={`text-[12px] font-semibold truncate ${c.atrasado ? 'text-red-400' : c.prazo === 'falta receber' ? 'text-amber-400' : 'text-gray-500'}`}>{c.prazo}</p>
          )}
        </div>
        {podeDar && <BotaoPasso passo={c.passo} onClick={() => onAndar(c)} className="!h-10 !px-3.5 !text-[13px]" />}
      </div>
    </div>
  )
}

function CartaoArrastavel(props: CartaoProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: props.c.os.id, attributes: { role: 'group', roleDescription: 'cartão que dá pra arrastar' },
  })
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined,
        opacity: isDragging ? 0 : 1,
        transition: isDragging ? undefined : 'opacity 0.15s',
      }}
      {...attributes}
    >
      <CartaoCarro {...props} listeners={listeners as React.HTMLAttributes<HTMLDivElement>} />
    </div>
  )
}

// ── Coluna do quadro ──────────────────────────────────────────────

const ETAPA_CONFIG: Record<EtapaPatio, { label: string; cor: string; corBg: string; vazio: string }> = {
  aguardando: { label: 'Aguardando',  cor: '#f59e0b', corBg: 'rgba(245,158,11,0.07)', vazio: 'Ninguém esperando' },
  execucao:   { label: 'Em execução', cor: '#3b82f6', corBg: 'rgba(59,130,246,0.07)', vazio: 'Nenhum carro sendo feito' },
  concluido:  { label: 'Prontos pra retirar', cor: '#34d399', corBg: 'rgba(52,211,153,0.07)', vazio: 'Nenhum carro pra retirar' },
}

function Coluna({ etapa, children, total }: { etapa: EtapaPatio; children: React.ReactNode; total: number }) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa })
  const { label, cor, corBg, vazio } = ETAPA_CONFIG[etapa]
  return (
    <div
      ref={setNodeRef}
      data-etapa={etapa}
      className="min-w-[268px] flex-1 flex flex-col rounded-xl shrink-0"
      style={{
        background: isOver ? corBg : 'var(--wrap-coluna)',
        border: `1px solid ${isOver ? cor : 'var(--wrap-border)'}`,
        transition: 'border-color 0.12s, background 0.12s',
        minHeight: 200,
      }}
    >
      <div className="flex items-center gap-2 px-4 py-3 shrink-0" style={{ borderBottom: '1px solid var(--wrap-border)' }}>
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: cor }} />
        <h2 className="text-[14px] font-bold text-ui-text">{label}</h2>
        <span className="ml-auto text-[13px] font-bold text-gray-500">{total}</span>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {total === 0 ? <p className="text-center text-[13px] py-8 text-gray-500">{vazio}</p> : children}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────

/** Celular: as etapas uma embaixo da outra, na ordem do quadro do computador. Sem arrastar: quem anda é o botão do carro. */
const SECOES_CELULAR: { etapa: EtapaPatio; titulo: string; curto: string }[] = [
  { etapa: 'aguardando', titulo: 'Aguardando',          curto: 'Aguardando' },
  { etapa: 'execucao',   titulo: 'Em execução',         curto: 'Em execução' },
  { etapa: 'concluido',  titulo: 'Prontos pra retirar', curto: 'Prontos' },
]

/** Quantos carros em cada etapa, de uma olhada. Tocar leva até eles. */
function ResumoEtapas({ total, atrasados, onIr }: { total: (e: EtapaPatio) => number; atrasados: (e: EtapaPatio) => number; onIr: (e: EtapaPatio) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {SECOES_CELULAR.map(({ etapa, curto }) => {
        const n = total(etapa), tarde = atrasados(etapa)
        return (
          <button
            key={etapa} type="button" disabled={n === 0} onClick={() => onIr(etapa)}
            aria-label={`${curto}: ${n} ${n === 1 ? 'carro' : 'carros'}${tarde ? `, ${tarde} atrasado${tarde > 1 ? 's' : ''}` : ''}`}
            className="relative overflow-hidden rounded-[14px] border border-ui-border bg-surface-800 px-3 pt-3.5 pb-2.5 flex flex-col items-start justify-start text-left active:bg-surface-600"
          >
            <span className="absolute inset-x-0 top-0 h-1" style={{ background: ETAPA[etapa].cor, opacity: n ? 1 : 0.3 }} />
            <span className={`block text-[24px] font-extrabold leading-none ${n ? 'text-ui-text' : 'text-gray-500'}`}>{n}</span>
            <span className="block text-[12px] font-bold text-gray-500 mt-1 whitespace-nowrap">{curto}</span>
            {tarde > 0 && <span className="block text-[12px] font-bold text-red-400 whitespace-nowrap">{tarde} atrasado{tarde > 1 && 's'}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function Patio() {
  const {
    atrasadosCount, faturamentoHojeStr, todayAgendamentos, concluidasHoje,
    getCliente, getVeiculo, drawerOS, abrirDrawer, fecharDrawer,
    moverEtapa, excluirOS, instaladores, irParaFinanceiro, irParaAgendamento,
  } = usePatio()
  const loja = useCarrosNaLoja()
  const isMobile = useIsMobile()

  // ── Permissões: quem não monta OS abre a ficha simples do pátio ──
  const { pode, podeAbrir } = usePerfil()
  const fichaSimples = !pode('os')

  const abrirEntrada = useAbrirEntrada()
  const secoes = useRef<Partial<Record<EtapaPatio, HTMLElement | null>>>({})

  // ── Arrastar (computador) ───────────────────────────────────────
  const [activeId, setActiveId] = useState<string | null>(null)
  const sensors = useSensors(
    // MouseSensor (e não PointerSensor): no celular o PointerSensor começava a arrastar
    // no primeiro toque e não deixava rolar a tela. Com o dedo, segurar 0,25s arrasta.
    useSensor(MouseSensor,   { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor,   { activationConstraint: { delay: 250, tolerance: 5 } }),
  )

  const porEtapa = useMemo(() => {
    const r: Record<EtapaPatio, CarroNaLoja[]> = { aguardando: [], execucao: [], concluido: [] }
    loja.carros.forEach(c => r[c.etapa].push(c))
    return r
  }, [loja.carros])
  const ativo = activeId ? loja.carros.find(c => c.os.id === activeId) ?? null : null

  const abrir = (c: CarroNaLoja) => abrirDrawer(c.os)
  const andar = (c: CarroNaLoja) => { if (loja.andar(c)) abrir(c) }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setActiveId(null)
    const c = loja.carros.find(x => x.os.id === active.id)
    const nova = over?.id as EtapaPatio | undefined
    if (!c || !nova || nova === c.etapa) return

    if (nova === 'concluido') {
      if (!pode('receber')) {
        toast('Concluir e entregar o carro fica com quem recebe o pagamento. Avisa o balcão que terminou.')
        return
      }
      if (c.os.servicos.length === 0) { toast('Escolha o serviço antes de concluir.'); abrir(c); return }
      loja.abrirConcluir(c.os.id)
      return
    }
    if (c.etapa === 'concluido') { toast('Essa OS já foi concluída. Pra voltar, abra e toque em Reabrir OS.'); return }
    // Aguardando ↔ Execução: vai direto (dá pra desfazer arrastando de volta)
    moverEtapa(c.os.id, nova)
  }

  return (
    <div className="p-4 md:p-6 space-y-5 md:space-y-6 min-h-full" style={{ backgroundColor: 'var(--wrap-bg)' }}>

      {/* ── Topo ── */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-extrabold text-ui-text font-display">Pátio</h1>
      </div>

      <AbasOS />

      {/* ── Números do pátio (computador) ── */}
      <div className="hidden md:flex gap-3 flex-wrap">
        <div className="min-w-[150px]"><StatChip label="No pátio" value={loja.carros.length} color="var(--wrap-text)" icon={LayoutGrid} /></div>
        <div className="min-w-[150px]"><StatChip label="Atrasados" value={atrasadosCount} color={atrasadosCount > 0 ? 'var(--wrap-danger)' : 'var(--wrap-muted)'} icon={AlertTriangle} /></div>
        {pode('financeiro') && (
          <div className="min-w-[160px]"><StatChip label="Recebido hoje" value={faturamentoHojeStr} color="var(--wrap-ok)" icon={TrendingUp} onClick={irParaFinanceiro} /></div>
        )}
        <div className="min-w-[160px]">
          <StatChip
            label="Agenda" value={`${todayAgendamentos.length} hoje`}
            color={todayAgendamentos.length > 0 ? 'var(--wrap-accent)' : 'var(--wrap-muted)'}
            icon={Calendar} onClick={podeAbrir('/agendamento') ? irParaAgendamento : undefined}
          />
        </div>
      </div>

      {/* ── Carros ── */}
      {loja.carros.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 text-center">
          <Car size={34} className="text-gray-700" />
          <p className="mt-3 text-[16px] font-bold text-ui-text">Nenhum carro na loja</p>
          <p className="text-[14px] text-gray-500 mt-1">{pode('entrada') ? 'Chegou um carro? Dê a entrada e ele aparece aqui.' : 'Quando um carro der entrada, ele aparece aqui.'}</p>
          {pode('entrada') && (
            <button onClick={() => abrirEntrada({ modo: 'entrada' })} className="mt-5 h-12 px-5 rounded-[12px] bg-accent text-white text-[15px] font-extrabold inline-flex items-center gap-1.5">
              <Plus size={18} strokeWidth={2.6} /> Dar entrada
            </button>
          )}
        </div>
      ) : isMobile ? (
        <>
          <ResumoEtapas
            total={e => porEtapa[e].length} atrasados={e => porEtapa[e].filter(c => c.atrasado).length}
            onIr={e => secoes.current[e]?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          />
          {SECOES_CELULAR.filter(s => porEtapa[s.etapa].length > 0).map(s => (
            <section key={s.etapa} data-etapa={s.etapa} ref={el => { secoes.current[s.etapa] = el }} className="scroll-mt-4">
              <h2 className="flex items-center gap-2 text-[16px] font-extrabold text-ui-text mb-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: ETAPA[s.etapa].cor }} aria-hidden="true" />
                {s.titulo} <span className="text-gray-500 font-bold">{porEtapa[s.etapa].length}</span>
              </h2>
              <ListaCarros carros={porEtapa[s.etapa]} podeDar={loja.podeDar} onAndar={andar} onAbrir={abrir} porEtapa />
            </section>
          ))}
        </>
      ) : (
        <DndContext sensors={sensors} onDragStart={({ active }: DragStartEvent) => setActiveId(active.id as string)} onDragEnd={handleDragEnd} onDragCancel={() => setActiveId(null)}>
          <div className="flex gap-4 overflow-x-auto pb-2 [&::-webkit-scrollbar]:hidden">
            {(['aguardando', 'execucao', 'concluido'] as EtapaPatio[]).map(etapa => (
              <Coluna key={etapa} etapa={etapa} total={porEtapa[etapa].length}>
                {porEtapa[etapa].map(c => (
                  <CartaoArrastavel key={c.os.id} c={c} podeDar={loja.podeDar(c.passo)} onAbrir={abrir} onAndar={andar} />
                ))}
              </Coluna>
            ))}
          </div>
          <DragOverlay dropAnimation={null}>
            {ativo ? <CartaoCarro c={ativo} podeDar={false} onAbrir={() => {}} onAndar={() => {}} arrastando /> : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* ── Concluídas hoje ── */}
      {concluidasHoje.length > 0 && (
        <section>
          <h2 className="text-[16px] font-extrabold text-ui-text mb-2">Concluídas hoje <span className="text-gray-500 font-bold">{concluidasHoje.length}</span></h2>
          <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
            {concluidasHoje.map(os => (
              <button key={os.id} onClick={() => abrirDrawer(os)} className="w-full min-h-[56px] px-4 py-2.5 flex items-center gap-3 text-left transition-colors active:bg-surface-600 md:hover:bg-surface-600">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-bold text-ui-text truncate">{nomeCarro(getVeiculo(os.veiculoId))}</span>
                  <span className="block text-[13px] text-gray-500 truncate">{[getCliente(os.clienteId)?.nome, os.servicos.map(s => s.nome).join(' + ')].filter(Boolean).join(' · ')}</span>
                </span>
                {pode('valores') && <span className="text-[14px] font-extrabold whitespace-nowrap" style={{ color: 'var(--wrap-ok)' }}>{os.valorTotalStr}</span>}
              </button>
            ))}
          </div>
        </section>
      )}

      <ConcluirOSModal os={loja.concluindo} onClose={loja.fecharConcluir} />
      <EntregarModal os={loja.entregando} onClose={loja.fecharEntregar} />

      {/* ── OS aberta (quem não monta OS: ficha simples do pátio) ── */}
      {fichaSimples ? (
        <FichaOSTecnico
          os={drawerOS}
          cliente={drawerOS ? getCliente(drawerOS.clienteId) : null}
          veiculo={drawerOS ? getVeiculo(drawerOS.veiculoId) : null}
          onClose={fecharDrawer}
          onConcluir={pode('receber') ? id => loja.abrirConcluir(id) : undefined}
        />
      ) : <OSModal
        os={drawerOS}
        cliente={drawerOS ? getCliente(drawerOS.clienteId) : null}
        veiculo={drawerOS ? getVeiculo(drawerOS.veiculoId) : null}
        instaladores={instaladores}
        onClose={fecharDrawer}
        onConfirmarConcluir={id => loja.abrirConcluir(id)}
        onExcluir={pode('excluir') ? excluirOS : undefined}
      />}
    </div>
  )
}
