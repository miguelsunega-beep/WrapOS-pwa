import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowLeft, CalendarCheck, CalendarClock, Check, ChevronDown, Loader2, Plus, Search, UserPlus, X } from 'lucide-react'
import { HORARIOS, useEntrada } from '../hooks/useEntrada'
import { usePerfil } from '../context/PerfilContext'
import { useApp } from '../context/AppContext'
import { useIsMobile } from '../hooks/useBreakpoint'
import { nomeCarro } from '../lib/carro'
import { textoPrazo } from '../lib/proximoPasso'
import { Placa } from './Placa'
import { DateField } from './DateField'
import { ServicoValor } from './ServicoValor'
import { CampoCarroNovo } from './CampoCarroNovo'
import { FechamentoOS } from './FechamentoOS'
import type { CarroEncontrado } from '../lib/sugestoes'
import { reaisCurto as reais } from '../lib/dinheiro'
import type { PedidoEntrada } from '../context/JanelaEntrada'

const diaMes = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

const campoCls = 'w-full h-12 rounded-[12px] border-2 border-ui-border bg-surface-700 px-3.5 text-[16px] font-semibold text-ui-text placeholder-gray-600 placeholder:font-medium focus:border-accent outline-none'
const tituloCls = 'text-[14px] font-bold text-ui-text mb-2'

/** Uma linha por carro: placa, carro, dono e a última visita. */
function LinhaCarro({ item, onClick }: { item: CarroEncontrado; onClick: () => void }) {
  const { veiculo, cliente, ultima, naLoja } = item
  return (
    <button type="button" onClick={onClick} className="w-full grid grid-cols-[78px_minmax(0,1fr)_auto] items-center gap-3 px-3.5 py-2.5 min-h-[60px] text-left active:bg-surface-600 md:hover:bg-surface-600">
      {veiculo ? <Placa placa={veiculo.placa} /> : <span className="text-[12px] font-semibold text-gray-500 text-center">sem carro</span>}
      <span className="min-w-0">
        <span className="block text-[15px] font-bold text-ui-text truncate">{veiculo ? nomeCarro(veiculo) : cliente?.nome}</span>
        <span className="block text-[13px] text-gray-500 truncate">{veiculo ? cliente?.nome : 'escolher o carro'}</span>
      </span>
      {/* Quando veio pela última vez ajuda a saber qual dos dois Jetta é */}
      <span className={`text-[12px] font-semibold text-right ${naLoja ? 'text-amber-400' : 'text-gray-500'}`}>
        {naLoja ? 'na loja' : ultima ? diaMes(ultima.dataCriacao) : ''}
      </span>
    </button>
  )
}

const horaAgora = () => new Date().toTimeString().slice(0, 5)

/** Dia e hora do agendamento: 5 dias e as horas cheias pra tocar, o resto em "Outro". */
function DiaEHora({ e }: { e: ReturnType<typeof useEntrada> }) {
  const dias = Array.from({ length: 5 }, (_, i) => e.somarDias(e.hoje, i))
  const nomeDia = (iso: string, i: number) => {
    if (i === 0) return 'Hoje'
    if (i === 1) return 'Amanhã'
    return new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  }
  const foraDaLista = e.dia !== '' && !dias.includes(e.dia)
  const horaQuebrada = e.hora !== '' && !HORARIOS.includes(e.hora)
  const quemOcupa = e.hora && e.ocupados.get(e.hora)
  const celula = (ativo: boolean) =>
    `min-h-[52px] rounded-[12px] border-2 text-[14px] font-bold leading-tight transition-colors ${ativo ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text md:hover:border-gray-500'}`

  return (
    <section className="space-y-5">
      <div>
        <p className={tituloCls}>Que dia?</p>
        <div className="grid grid-cols-3 min-[420px]:grid-cols-6 gap-2">
          {dias.map((iso, i) => (
            <button key={iso} type="button" aria-pressed={e.dia === iso} onClick={() => e.setDia(iso)} className={celula(e.dia === iso)}>
              <span className="block first-letter:uppercase">{nomeDia(iso, i)}</span>
              <span className={`block text-[12px] font-semibold ${e.dia === iso ? '' : 'text-gray-500'}`}>{diaMes(iso)}</span>
            </button>
          ))}
          <DateField value={e.dia} min={e.hoje} onChange={e.setDia} rotulo={foraDaLista ? diaMes(e.dia) : 'Outro'} className={celula(foraDaLista)} />
        </div>
      </div>

      <div>
        <p className={tituloCls}>Que horas?</p>
        <div className="grid grid-cols-4 min-[420px]:grid-cols-6 gap-2">
          {HORARIOS.map(h => {
            const ocupado = e.ocupados.get(h)
            const passou  = e.dia === e.hoje && h < horaAgora() && e.hora !== h
            return (
              <button
                key={h} type="button" aria-pressed={e.hora === h} disabled={!!ocupado || passou} onClick={() => e.setHora(h)}
                aria-label={ocupado ? `${h}, ocupado: ${ocupado}` : h}
                className={`${celula(e.hora === h)} disabled:border-transparent disabled:bg-surface-600`}
              >
                <span className={ocupado || passou ? 'text-gray-500 font-semibold' : ''}>{h}</span>
                {ocupado && <span className="block px-1 text-[11px] font-semibold text-gray-500 truncate">{ocupado}</span>}
              </button>
            )
          })}
          {/* O campo de hora do celular por cima do botão: um toque abre o relógio */}
          <label className={`relative flex items-center justify-center cursor-pointer ${celula(horaQuebrada)}`}>
            {horaQuebrada ? e.hora : 'Outro'}
            <input type="time" value={e.hora} onChange={ev => { if (ev.target.value) e.setHora(ev.target.value) }} aria-label="Outro horário" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
          </label>
        </div>
        {quemOcupa && <p className="mt-2 text-[13px] font-semibold text-amber-400">Às {e.hora} já está marcado: {quemOcupa}.</p>}
      </div>
    </section>
  )
}

/**
 * "Dar entrada" e "Agendar" (a mesma janela): acha o carro pela placa, nome ou
 * modelo (ou cadastra na hora) e escolhe serviço e valor com um toque. Na
 * entrada, deixa o carro na loja ou, se já está pronto, recebe e entrega aqui
 * mesmo. Na agenda, falta só o dia e a hora. Toda a lógica em useEntrada.ts;
 * quem abre é useAbrirEntrada(), de qualquer tela.
 */
export function CheckinRapido({ pedido, onClose }: { pedido: PedidoEntrada | null; onClose: () => void }) {
  const e = useEntrada({ pedido, onClose })
  const open = pedido !== null
  const { veiculos } = useApp()
  const { pode } = usePerfil()
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const [mais, setMais] = useState(false)

  useEffect(() => { if (!open) setMais(false) }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && !e.salvando) onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose, e.salvando])

  const escolhido = !!e.carro || !!e.novo
  const abrirOS = (osId: string) => {
    onClose()
    if (pode('os')) navigate('/ordens', { state: { openOSId: osId } })
    else navigate('/patio')
  }
  // Na agenda não importa se o carro está na loja agora: o horário é pra outro dia
  const naLoja = e.agendando ? null : e.carro?.naLoja
  const titulo = !e.agendando ? 'Dar entrada' : e.mudando ? 'Mudar agendamento'
    // Veio de um horário da grade: já diz qual é, antes de escolher o carro
    : !escolhido && e.dia && e.hora ? `Agendar ${diaMes(e.dia)} às ${e.hora}` : 'Agendar'
  const ehHoje = e.entrega === e.hoje, ehAmanha = e.entrega === e.amanha

  const chipCls = (ativo: boolean) =>
    `h-11 px-4 rounded-[12px] border-2 text-[14px] font-bold transition-colors ${ativo ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-700 text-ui-text'}`

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 tela-cheia-mobile z-50 flex items-stretch md:items-center justify-center md:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
        >
          <div className="absolute inset-0 bg-black/60" onClick={() => { if (!e.salvando) onClose() }} />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={e.recebendo ? 'Concluir e receber' : titulo}
            className="relative z-10 w-full md:max-w-[560px] max-md:h-full md:max-h-[88vh] bg-surface-800 md:rounded-2xl md:border md:border-ui-border md:shadow-2xl flex flex-col overflow-hidden"
            initial={isMobile ? { y: 28 } : { scale: 0.97, y: 10 }}
            animate={isMobile ? { y: 0 } : { scale: 1, y: 0 }}
            exit={isMobile ? { y: 28 } : { scale: 0.97, y: 10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
          >
            {/* Topo */}
            <div
              className="bg-surface-statusbar flex items-center gap-1 pl-2 pr-2 md:pl-3 shrink-0 border-b border-ui-border"
              style={{ height: 'calc(56px + var(--safe-top))', paddingTop: 'var(--safe-top)' }}
            >
              {e.recebendo ? (
                <button onClick={e.voltar} disabled={e.salvando} aria-label="Voltar" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 active:bg-surface-600">
                  <ArrowLeft size={21} />
                </button>
              ) : <span className="w-2" />}
              <h2 className="flex-1 text-[18px] font-extrabold text-ui-text">{e.recebendo ? 'Já está pronto' : titulo}</h2>
              <button onClick={onClose} disabled={e.salvando} aria-label="Fechar" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 active:bg-surface-600 md:hover:bg-surface-600">
                <X size={21} />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-5 space-y-6">
              {e.recebendo ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[17px] font-extrabold text-ui-text truncate">{nomeCarro(e.carro?.veiculo ?? e.carroNovo)}</p>
                      <p className="text-[13px] text-gray-500 truncate">
                        {[e.carro?.cliente?.nome ?? e.novo?.nome, e.itens.map(i => e.servicos.find(s => s.id === i.servicoId)?.nome).join(' + ')].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <p className="text-[20px] font-extrabold text-ui-text whitespace-nowrap">{reais(e.total)}</p>
                  </div>
                  <FechamentoOS rec={e.rec} naoPagou={e.naoPagou} onNaoPagou={e.marcarNaoPagou} jaFoi={e.jaFoi} onJaFoi={e.setJaFoi} />
                </>
              ) : (
                <>
                  {/* 1. O carro */}
                  {!escolhido && (
                    <section className="space-y-3">
                      <div className="relative">
                        <Search size={19} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          autoComplete="off"
                          autoCorrect="off"
                          placeholder="Placa, nome ou carro"
                          aria-label="Buscar por placa, nome ou carro"
                          value={e.busca}
                          onChange={ev => e.setBusca(ev.target.value)}
                          onKeyDown={ev => { if (ev.key === 'Enter' && e.achados[0]) e.escolherCarro(e.achados[0]) }}
                          className={`${campoCls} pl-11 pr-11`}
                        />
                        {e.busca && (
                          <button type="button" onClick={() => e.setBusca('')} aria-label="Limpar busca" className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-gray-500">
                            <X size={17} />
                          </button>
                        )}
                      </div>

                      {(() => {
                        const buscando = e.busca.trim().length > 0
                        const lista = buscando ? e.achados : e.recentes
                        return (
                          <div className="rounded-[14px] border border-ui-border overflow-hidden divide-y divide-ui-border">
                            {!buscando && lista.length > 0 && <p className="px-3.5 pt-3 pb-1.5 text-[13px] font-semibold text-gray-500 !border-0">Vieram por último</p>}
                            {lista.map(c => <LinhaCarro key={c.chave} item={c} onClick={() => e.escolherCarro(c)} />)}
                            <button type="button" onClick={e.cadastrarNovo} className="w-full min-h-[56px] px-3.5 flex items-center gap-3 text-left text-[15px] font-bold text-accent active:bg-surface-600 md:hover:bg-surface-600">
                              <UserPlus size={19} className="shrink-0" />
                              <span className="truncate">{buscando ? `Cadastrar “${e.busca.trim()}”` : 'Cliente novo'}</span>
                            </button>
                          </div>
                        )
                      })()}
                    </section>
                  )}

                  {e.carro && (
                    <section className="rounded-[14px] border-2 border-ui-border p-3.5">
                      <div className="grid grid-cols-[78px_minmax(0,1fr)_auto] items-center gap-3">
                        <Placa placa={e.carro.veiculo?.placa} />
                        <span className="min-w-0">
                          <span className="block text-[16px] font-extrabold text-ui-text truncate">{nomeCarro(e.carro.veiculo)}</span>
                          <span className="block text-[13px] text-gray-500 truncate">{e.carro.cliente?.nome}</span>
                        </span>
                        <button type="button" onClick={e.trocarCarro} className="h-11 -my-2 -mr-2 px-2 text-[14px] font-bold text-accent">Trocar</button>
                      </div>
                      {naLoja ? (
                        <div className="mt-3 pt-3 border-t border-ui-border">
                          <p className="text-[14px] font-semibold text-amber-400">
                            {naLoja.status === 'concluido'
                              ? `A OS ${naLoja.numero} ficou pronta, mas a entrega não foi marcada.`
                              : `Esse carro já está na loja (OS ${naLoja.numero}).`}
                          </p>
                          <div className="mt-2.5 flex gap-2">
                            {naLoja.status === 'concluido' && pode('receber') && (
                              <button type="button" onClick={e.jaTinhaIdo} className="flex-1 h-11 px-3.5 rounded-[12px] bg-accent text-[14px] font-bold text-white">Já foi entregue</button>
                            )}
                            <button type="button" onClick={() => abrirOS(naLoja.id)} className="flex-1 h-11 px-3.5 rounded-[12px] bg-surface-600 text-[14px] font-bold text-ui-text">Abrir a OS {naLoja.numero}</button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" onClick={e.outroCarroDoCliente} className="mt-1 min-h-[36px] text-[13px] font-semibold text-gray-500 underline underline-offset-2">
                          {e.agendando ? 'É outro carro' : 'Veio com outro carro'}
                        </button>
                      )}
                    </section>
                  )}

                  {e.novo && (
                    <section className="space-y-4">
                      <div className="flex items-center justify-between -mb-1">
                        <p className="text-[16px] font-extrabold text-ui-text truncate">{e.novo.clienteId ? `Carro novo · ${e.novo.nome}` : 'Cliente novo'}</p>
                        <button type="button" onClick={e.trocarCarro} className="h-11 -my-2 -mr-1 px-1 text-[14px] font-bold text-accent shrink-0">Voltar pra busca</button>
                      </div>
                      {!e.novo.clienteId && (
                        <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                          <label className="block">
                            <span className="block text-[13px] font-semibold text-gray-500 mb-1">Nome</span>
                            <input autoFocus={!e.novo.nome} autoComplete="off" value={e.novo.nome} onChange={ev => e.setNovo(n => n && { ...n, nome: ev.target.value })} placeholder="Nome do cliente" className={campoCls} />
                          </label>
                          <label className="block">
                            <span className="block text-[13px] font-semibold text-gray-500 mb-1">WhatsApp <span className="font-medium">(se tiver)</span></span>
                            <input type="tel" inputMode="tel" autoComplete="off" value={e.novo.telefone} onChange={ev => e.setNovo(n => n && { ...n, telefone: ev.target.value })} placeholder="(11) 99999-0000" className={campoCls} />
                          </label>
                        </div>
                      )}
                      {e.jaCadastrado && (
                        <div className="flex items-center justify-between gap-3 rounded-[12px] bg-amber-500/10 px-3.5 py-2.5">
                          <p className="text-[13px] text-ui-text min-w-0"><b>{e.jaCadastrado.nome}</b> já tem cadastro{e.jaCadastrado.telefone ? ` · ${e.jaCadastrado.telefone}` : ''}.</p>
                          <button type="button" onClick={e.usarCadastrado} className="h-10 px-3.5 rounded-[11px] bg-surface-800 border border-ui-border text-[13px] font-bold text-ui-text shrink-0">Usar esse</button>
                        </div>
                      )}
                      <div>
                        <p className="text-[13px] font-semibold text-gray-500 mb-1">Carro {e.agendando && <span className="font-medium">(se souber)</span>}</p>
                        <CampoCarroNovo
                          texto={e.novo.carroTexto}
                          carro={e.novo.carro}
                          daLoja={veiculos}
                          autoFocus={!!e.novo.nome}
                          onTexto={t => e.setNovo(n => n && { ...n, carroTexto: t })}
                          onCarro={c => e.setNovo(n => n && { ...n, carro: c })}
                        />
                      </div>
                      <label className="block max-w-[190px]">
                        <span className="block text-[13px] font-semibold text-gray-500 mb-1">Placa <span className="font-medium">(se tiver)</span></span>
                        <input
                          autoComplete="off" autoCapitalize="characters" autoCorrect="off" maxLength={8}
                          value={e.novo.placa}
                          onChange={ev => e.setNovo(n => n && { ...n, placa: ev.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
                          placeholder="ABC1D23"
                          className={`${campoCls} tracking-[0.06em]`}
                        />
                      </label>
                    </section>
                  )}

                  {/* 2. Serviço, valor e entrega */}
                  {escolhido && e.podeServico && e.servicos.length > 0 && !naLoja && (
                    <section>
                      {e.agenda && !e.agendando && (
                        <div className="flex items-center gap-2 rounded-[12px] bg-accent/10 pl-3.5 pr-1 mb-4 min-h-[44px]">
                          <CalendarClock size={17} className="text-accent shrink-0" />
                          <p className="flex-1 text-[13px] font-semibold text-ui-text">Agendado pra {e.agenda.data === e.hoje ? 'hoje' : diaMes(e.agenda.data)} às {e.agenda.horario}</p>
                          <button type="button" onClick={e.soltarAgenda} aria-label="Não é esse agendamento" className="w-10 h-10 flex items-center justify-center text-gray-500"><X size={16} /></button>
                        </div>
                      )}
                      <p className={tituloCls}>O que vai fazer?</p>
                      <ServicoValor
                        servicos={e.servicos} itens={e.itens} onTocar={e.tocarServico} onValor={e.setValor}
                        precosDe={e.precosDe} somando={e.somando} onSomar={e.agendando ? undefined : () => e.setSomando(true)} semValor={!e.podeValor}
                      />
                    </section>
                  )}

                  {escolhido && e.agendando && <DiaEHora e={e} />}

                  {escolhido && e.agendando && e.instaladores.length > 1 && (
                    <select value={e.instaladorId} onChange={ev => e.setInstaladorId(ev.target.value)} aria-label="Responsável" className={campoCls}>
                      <option value="">Responsável: não definir</option>
                      {e.instaladores.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                    </select>
                  )}

                  {escolhido && !e.agendando && e.itens.length > 0 && !naLoja && (
                    <section>
                      <p className={tituloCls}>Entrega</p>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => e.setEntrega(e.hoje)} aria-pressed={ehHoje} className={chipCls(ehHoje)}>Hoje</button>
                        <button type="button" onClick={() => e.setEntrega(e.amanha)} aria-pressed={ehAmanha} className={chipCls(ehAmanha)}>Amanhã</button>
                        <DateField
                          value={e.entrega} min={e.hoje} onChange={e.setEntrega}
                          rotulo={ehHoje || ehAmanha ? 'Outro dia' : textoPrazo({ status: 'em_andamento', dataSaidaPrevista: e.entrega }, e.hoje).texto.replace('entrega ', '')}
                          className={chipCls(!ehHoje && !ehAmanha)}
                        />
                      </div>
                      {!mais && !e.observacoes ? (
                        <button type="button" onClick={() => setMais(true)} className="mt-3 min-h-[40px] inline-flex items-center gap-1 text-[14px] font-semibold text-gray-500">
                          Observação ou responsável <ChevronDown size={16} />
                        </button>
                      ) : (
                        <div className="mt-4 space-y-3">
                          <textarea
                            rows={2} value={e.observacoes} onChange={ev => e.setObservacoes(ev.target.value)}
                            placeholder="Ex.: riscos na porta, chave com o porteiro"
                            aria-label="Observação"
                            className={`${campoCls} !h-auto py-2.5 resize-none`}
                          />
                          {e.instaladores.length > 0 && (
                            <select value={e.instaladorId} onChange={ev => e.setInstaladorId(ev.target.value)} aria-label="Responsável" className={campoCls}>
                              <option value="">Responsável: não definir</option>
                              {e.instaladores.map(i => <option key={i.id} value={i.id}>{i.nome}</option>)}
                            </select>
                          )}
                        </div>
                      )}
                    </section>
                  )}
                </>
              )}
            </div>

            {/* Botões */}
            {escolhido && !naLoja && (
              <div className="shrink-0 border-t border-ui-border p-3 md:px-5" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>
                {e.agendando ? (
                  <button
                    onClick={() => { void e.salvarAgenda() }}
                    disabled={!e.agendaOk || e.salvando}
                    className="w-full h-[52px] rounded-[14px] bg-accent text-white flex items-center justify-center gap-2 text-[16px] font-extrabold transition-opacity disabled:opacity-40"
                  >
                    {e.salvando ? <><Loader2 size={18} className="animate-spin" /> Salvando…</>
                      : !e.carroOk ? 'Falta o nome do cliente' : !e.dia ? 'Escolha o dia' : !e.hora || !e.agendaOk ? 'Escolha a hora'
                      : <><CalendarCheck size={19} /> {e.mudando ? 'Salvar' : 'Agendar'} · {diaMes(e.dia)} às {e.hora}</>}
                  </button>
                ) : e.recebendo ? (
                  <button
                    onClick={() => { void e.salvarPronto() }}
                    disabled={!e.pagamentoOk || e.salvando}
                    className="w-full h-[52px] rounded-[14px] flex items-center justify-center gap-2 text-[16px] font-extrabold transition-opacity disabled:opacity-45"
                    style={{ background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}
                  >
                    {e.salvando ? <><Loader2 size={18} className="animate-spin" /> Salvando…</> : !e.pagamentoOk ? 'Escolha como recebeu' : <><Check size={19} strokeWidth={2.6} /> {e.jaFoi ? 'Concluir e entregar' : 'Concluir'}</>}
                  </button>
                ) : (
                  <div className="flex gap-2.5">
                    {e.podeReceber && e.itens.length > 0 && (
                      <button
                        onClick={e.irReceber}
                        disabled={!e.carroOk || e.semValor || e.salvando}
                        className="flex-1 h-[52px] rounded-[14px] border-2 text-[15px] font-extrabold transition-opacity disabled:opacity-40"
                        style={{ borderColor: 'var(--wrap-ok)', color: 'var(--wrap-ok)' }}
                      >
                        Já está pronto
                      </button>
                    )}
                    <button
                      onClick={() => { void e.salvarEntrada() }}
                      disabled={!e.carroOk || e.salvando}
                      className="flex-1 h-[52px] rounded-[14px] bg-accent text-white flex items-center justify-center gap-2 text-[15px] font-extrabold transition-opacity disabled:opacity-40"
                    >
                      {e.salvando ? <><Loader2 size={18} className="animate-spin" /> Salvando…</> : <><Plus size={18} strokeWidth={2.6} /> Dar entrada</>}
                    </button>
                  </div>
                )}
                {!e.agendando && !e.recebendo && !e.salvando && e.podeServico && e.servicos.length > 0 && (e.itens.length === 0 || e.semValor) && (
                  <p className="text-[12px] text-gray-500 text-center mt-2">
                    {!e.carroOk ? 'Falta o nome ou o carro.' : e.itens.length === 0 ? 'O serviço pode ficar pra depois.' : 'Com o valor, dá pra concluir direto em “Já está pronto”.'}
                  </p>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
