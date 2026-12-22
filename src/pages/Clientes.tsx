import { useState, useRef, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  CalendarPlus, Car, ChevronDown, ChevronRight, Download, Loader2, Check, MessageCircle, Pencil, Phone, Plus,
  RotateCcw, Shield, Star, Trash2, X, Zap,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import { Placa } from '../components/Placa'
import { CampoBusca, Filtros } from '../components/Filtros'
import { CampoCarroNovo } from '../components/CampoCarroNovo'
import { SeletorCorVeiculo } from '../components/SeletorCorVeiculo'
import { useIsMobile } from '../hooks/useBreakpoint'
import { usePerfil } from '../context/PerfilContext'
import { useAbrirEntrada } from '../context/JanelaEntrada'
import { nomeCarro } from '../lib/carro'
import { isOSEmAberto } from '../lib/osStatus'
import type { Cliente, Veiculo } from '../types'
import {
  useClientes, fmt, fmtDate, isVip, comoConheceuTexto,
  COMO_CONHECEU, MOSTRAR_GARANTIAS, statusConfig,
  type FiltroClientes, type LinhaCliente, type VeiculoForm,
} from '../hooks/useClientes'

// ── Estilos comuns ────────────────────────────────────────────────
const campoCls = 'w-full h-12 rounded-[12px] border-2 border-ui-border bg-surface-700 px-3.5 text-[16px] font-semibold text-ui-text placeholder-gray-600 placeholder:font-medium focus:border-accent outline-none'
const inputCls = 'w-full bg-surface-700 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text placeholder-gray-500 focus:border-accent/50 outline-none transition-colors'
const CARTAO   = 'rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden'

function Campo({ nome, extra, children, className = '' }: { nome: string; extra?: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="block text-[13px] font-semibold text-gray-500 mb-1">{nome} {extra && <span className="font-medium">{extra}</span>}</span>
      {children}
    </label>
  )
}

const POR_VEZ = 60

/** Carro, placa, cor e ano: só o carro é obrigatório. */
function CamposCarro({ form, onForm, daLoja, autoFocus }: {
  form: VeiculoForm; onForm: (f: VeiculoForm) => void; daLoja: Veiculo[]; autoFocus?: boolean
}) {
  const [mais, setMais] = useState(!!form.cor || !!form.ano)
  return (
    <div className="space-y-3">
      <div>
        <p className="text-[13px] font-semibold text-gray-500 mb-1">Carro</p>
        <CampoCarroNovo
          texto={form.carroTexto} carro={form.carro} daLoja={daLoja} autoFocus={autoFocus}
          onTexto={t => onForm({ ...form, carroTexto: t })}
          onCarro={c => onForm({ ...form, carro: c })}
        />
      </div>
      <Campo nome="Placa" extra="(se tiver)" className="max-w-[190px]">
        <input
          autoComplete="off" autoCapitalize="characters" autoCorrect="off" maxLength={8}
          value={form.placa} placeholder="ABC1D23"
          onChange={e => onForm({ ...form, placa: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })}
          className={`${campoCls} tracking-[0.06em]`}
        />
      </Campo>
      {mais ? (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <p className="text-[13px] font-semibold text-gray-500 mb-1">Cor</p>
            <SeletorCorVeiculo valor={form.cor} onChange={cor => onForm({ ...form, cor })} inputCls={campoCls} />
          </div>
          <Campo nome="Ano">
            <input inputMode="numeric" maxLength={4} value={form.ano} onChange={e => onForm({ ...form, ano: e.target.value.replace(/\D/g, '') })} placeholder="Ex.: 2021" className={campoCls} />
          </Campo>
        </div>
      ) : (
        <button type="button" onClick={() => setMais(true)} className="min-h-[40px] inline-flex items-center gap-1 text-[14px] font-semibold text-gray-500">Cor e ano <ChevronDown size={16} /></button>
      )}
    </div>
  )
}

const FILTROS: { valor: FiltroClientes; label: string; explica?: string; sempre?: boolean }[] = [
  { valor: 'ativos',   label: 'Ativos', sempre: true },
  { valor: 'chamar',   label: 'Pra chamar', explica: 'Vieram, faz mais de 30 dias que não voltam e não têm horário marcado.' },
  { valor: 'novos',    label: 'Novos no mês' },
  { valor: 'vip',      label: 'VIP', explica: 'Já gastaram R$ 10.000 ou mais na loja.' },
  { valor: 'inativos', label: 'Inativos', sempre: true },
]

// ── Componente principal ──────────────────────────────────────────
export function Clientes() {
  const { pode, podeAbrir } = usePerfil()
  const podeExcluir = pode('excluir')
  const verValores  = pode('valores')
  const {
    search, setSearch, filtro, setFiltro, totais, lista, foraDoFiltro, linkChamar, exportarCsv, abrirPorId,
    detalhes, setDetalhes, detVeics, detOsCliente, detGarantias, detConversa, detLinha,
    editando,
    form, setForm, cepInput, setCepInput, cepResult,
    prepararNovo, prepararEditar, handleSalvarCliente, resetForm,
    jaCadastrado, veiculos, novoVeiculoForm, setNovoVeiculoForm,
    confirmarDelete, setConfirmarDelete, handleDelete, handleReativar,
    veiculoForm, setVeiculoForm,
    editVeiculoId, resetVeiculo, prepararEditarVeiculo, handleSalvarVeiculo,
    deletarVeiculoId, setDeletarVeiculoId, handleDeletarVeiculo,
    garEditForm, setGarEditForm,
    garDeletarId, setGarDeletarId,
    garAcionarId, setGarAcionarId,
    prepararEditarGar, handleSalvarGar,
    handleDeletarGar, handleAcionarGar,
  } = useClientes()
  const isMobile = useIsMobile()
  const abrirEntrada = useAbrirEntrada()

  // ── Pure UI state ─────────────────────────────────────────────
  const [novoOpen,       setNovoOpen]       = useState(false)
  const [maisDados,      setMaisDados]      = useState(false)
  const [addVeiculoOpen, setAddVeiculoOpen] = useState(false)
  const [todasOS,        setTodasOS]        = useState(false)
  const [verCadastro,    setVerCadastro]    = useState(false)
  const [garEditOpen,    setGarEditOpen]    = useState(false)
  const [limite,         setLimite]         = useState(POR_VEZ)
  const location = useLocation()
  const navigate = useNavigate()
  /** Veio do "Comece por aqui": depois de salvar, volta pro Início (próximo passo). */
  const voltarAoInicio = useRef(false)

  const abrirCliente = (c: Cliente) => { setDetalhes(c); setTodasOS(false); setVerCadastro(false); setAddVeiculoOpen(false) }
  const fecharCliente = () => { setDetalhes(null); setAddVeiculoOpen(false); resetVeiculo() }

  const onAbrirNovo = () => { voltarAoInicio.current = false; prepararNovo(); setMaisDados(false); setNovoOpen(true) }

  // ── Abre "Novo cliente" vindo do "Comece por aqui" do Início ──
  // Mesmo padrão do atalho da Nova OS: location.key muda a cada navegação.
  useEffect(() => {
    const state = location.state as { novoCliente?: boolean; voltarAoInicio?: boolean } | null
    if (!state?.novoCliente) return
    onAbrirNovo()
    voltarAoInicio.current = !!state.voltarAoInicio
    // Consome o atalho: sem isso, recarregar a página abriria o cadastro de novo.
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  // ── Abre um cliente (busca, relatórios) ou um filtro vindo de outra tela ──
  useEffect(() => {
    const state = location.state as { openClienteId?: string; filtro?: FiltroClientes } | null
    if (!state?.openClienteId && !state?.filtro) return
    if (state.openClienteId) abrirPorId(state.openClienteId)
    if (state.filtro) { setFiltro(state.filtro); setSearch('') }
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  const abrirOS = podeAbrir('/ordens') ? (osId: string) => navigate('/ordens', { state: { openOSId: osId } }) : undefined
  const onEditar = (c: Cliente) => {
    voltarAoInicio.current = false
    prepararEditar(c)
    setMaisDados(!!(c.email || c.cpf || c.cidade))
    setNovoOpen(true)
  }
  const fecharForm = () => { setNovoOpen(false); resetForm() }

  const onSalvarCliente = async () => {
    if (!(await handleSalvarCliente())) return false
    setNovoOpen(false)
    if (voltarAoInicio.current) { voltarAoInicio.current = false; navigate('/') }
  }
  const onSalvarVeiculo = () => { if (!handleSalvarVeiculo()) return false; setAddVeiculoOpen(false) }
  const onSalvarGar = () => { if (handleSalvarGar()) setGarEditOpen(false) }

  const opcoes = FILTROS.filter(f => f.sempre || totais[f.valor] > 0 || filtro === f.valor)
  const explica = FILTROS.find(f => f.valor === filtro)?.explica
  const visiveis = lista.slice(0, limite)

  const vazio = (
    <div className="rounded-[14px] border border-ui-border bg-surface-800 py-10 px-4 text-center">
      <p className="text-[14px] text-gray-500">
        {search ? `Ninguém encontrado pra “${search.trim()}”.` : filtro === 'inativos' ? 'Nenhum cliente inativo.' : 'Nenhum cliente aqui.'}
      </p>
      {foraDoFiltro > 0 && <button onClick={() => setFiltro('ativos')} className="mt-2 min-h-[44px] px-3 text-[14px] font-bold text-accent">Procurar em todos os ativos ({foraDoFiltro})</button>}
    </div>
  )

  const botaoWhats = (c: Cliente, link: string | null) => link && (
    <a
      href={link} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
      aria-label={`Chamar ${c.nome} no WhatsApp`} title="Chamar no WhatsApp"
      className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 active:bg-surface-600 md:hover:bg-surface-600"
      style={{ color: 'var(--wrap-ok)' }}
    >
      <MessageCircle size={21} />
    </a>
  )

  const subtitulo = (l: LinhaCliente) => [l.carros || 'sem carro', l.quando && (l.quando === 'hoje' || l.quando === 'ontem' ? `veio ${l.quando}` : l.quando)].filter(Boolean).join(' · ')

  // ── Render ────────────────────────────────────────────────────
  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">

      {/* Topo */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[22px] md:text-xl font-extrabold text-ui-text">Clientes</h1>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="secondary" onClick={exportarCsv} className="max-md:hidden h-10"><Download size={15} /> Exportar CSV</Button>
          <button onClick={onAbrirNovo} className="h-11 md:h-10 px-4 rounded-[12px] bg-accent text-white text-[14px] font-extrabold inline-flex items-center gap-1.5">
            <Plus size={17} strokeWidth={2.6} /> Novo Cliente
          </button>
        </div>
      </div>

      {/* Busca e filtros */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <CampoBusca valor={search} onChange={v => { setSearch(v); setLimite(POR_VEZ) }} placeholder="Nome, placa, carro ou telefone" />
        <Filtros<FiltroClientes> filtro={filtro} onFiltro={f => { setFiltro(f); setLimite(POR_VEZ) }} opcoes={opcoes.map(o => ({ valor: o.valor, label: o.label, total: totais[o.valor] }))} />
      </div>
      {explica && <p className="text-[13px] text-gray-500 !mt-3">{explica}</p>}

      {/* Lista */}
      {lista.length === 0 ? vazio : isMobile ? (
        <div className={CARTAO}>
          {visiveis.map(l => (
            <div key={l.c.id} className="flex items-center gap-1 pr-2">
              <button onClick={() => abrirCliente(l.c)} className="flex-1 min-w-0 min-h-[64px] flex items-center gap-3 pl-3.5 pr-1 py-2.5 text-left active:bg-surface-600">
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="text-[15px] font-extrabold leading-snug text-ui-text truncate">{l.c.nome}</span>
                    {isVip(l.c) && <Star size={13} className="fill-amber-400 text-amber-400 shrink-0" />}
                  </span>
                  <span className="block text-[13px] text-gray-500 truncate">{subtitulo(l)}</span>
                </span>
                {filtro !== 'chamar' && verValores && l.c.totalGasto > 0 && <span className="text-[14px] font-bold text-ui-text whitespace-nowrap">{fmt(l.c.totalGasto)}</span>}
                {filtro !== 'chamar' && <ChevronRight size={18} className="text-gray-500 shrink-0" />}
              </button>
              {filtro === 'chamar' && (botaoWhats(l.c, linkChamar(l.c)) || <span className="w-[72px] text-right text-[12px] text-gray-500 pr-1.5">sem telefone</span>)}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-[14px] border border-ui-border bg-surface-800 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-ui-border">
                {['Cliente', 'Carro', 'Telefone', 'Última visita', 'Visitas', ...(verValores ? ['Total gasto'] : []), ''].map(h => (
                  <th key={h} className="text-left py-3 px-4 text-[12px] font-semibold text-gray-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ui-border">
              {visiveis.map(l => (
                <tr key={l.c.id} onClick={() => abrirCliente(l.c)} className="hover:bg-[var(--wrap-surface2)] transition-colors cursor-pointer">
                  <td className="py-3 px-4">
                    <span className="flex items-center gap-2">
                      <span className="text-[14px] font-bold text-ui-text">{l.c.nome}</span>
                      {isVip(l.c) && <Star size={13} className="fill-amber-400 text-amber-400 shrink-0" aria-label="VIP" />}
                      {l.c.status === 'inativo' && <Badge label="Inativo" variant="default" />}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[14px] text-gray-400 max-w-[260px] truncate">{l.carros || '—'}</td>
                  <td className="py-3 px-4 text-[14px] text-gray-400 whitespace-nowrap">{l.c.telefone || '—'}</td>
                  <td className="py-3 px-4 text-[14px] text-gray-400 whitespace-nowrap" title={l.ultima ? fmtDate(l.ultima) : undefined}>{l.quando || 'nunca'}</td>
                  <td className="py-3 px-4 text-[14px] text-gray-400">{l.visitas}</td>
                  {verValores && <td className="py-3 px-4 text-[14px] font-bold text-ui-text whitespace-nowrap">{fmt(l.c.totalGasto)}</td>}
                  <td className="py-1.5 px-3">
                    <div className="flex items-center justify-end gap-0.5">
                      {botaoWhats(l.c, filtro === 'chamar' ? linkChamar(l.c) : null)}
                      <button onClick={e => { e.stopPropagation(); onEditar(l.c) }} title="Editar" aria-label={`Editar ${l.c.nome}`} className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-ui-text hover:bg-surface-600"><Pencil size={15} /></button>
                      {filtro === 'inativos' ? (
                        <button onClick={e => { e.stopPropagation(); handleReativar(l.c.id) }} title="Reativar" aria-label={`Reativar ${l.c.nome}`} className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-emerald-400 hover:bg-surface-600"><RotateCcw size={15} /></button>
                      ) : podeExcluir && (
                        <button onClick={e => { e.stopPropagation(); setConfirmarDelete(l.c.id) }} title="Excluir" aria-label={`Excluir ${l.c.nome}`} className="w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-red-400 hover:bg-surface-600"><Trash2 size={15} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {lista.length > limite && (
        <button onClick={() => setLimite(n => n + POR_VEZ)} className="w-full min-h-[52px] text-[14px] font-bold text-accent">Mostrar mais ({lista.length - limite})</button>
      )}
      {isMobile && lista.length > 0 && (
        <button onClick={exportarCsv} className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-[14px] font-semibold text-gray-500"><Download size={16} /> Exportar esta lista (CSV)</button>
      )}

      {/* ── Novo / editar cliente ── */}
      <Modal
        isOpen={novoOpen}
        onClose={fecharForm}
        title={editando ? 'Editar Cliente' : 'Novo Cliente'}
        size="md"
        rodape={
          <ActionButton size="xl" className="w-full" onClick={onSalvarCliente}>
            {editando ? 'Salvar' : 'Cadastrar Cliente'}
          </ActionButton>
        }
      >
        <div className="space-y-4">
          <Campo nome="Nome">
            <input type="text" autoComplete="off" autoFocus={!editando} placeholder="Nome completo" value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} className={campoCls} />
          </Campo>
          <Campo nome="WhatsApp" extra="(se tiver)">
            <input type="tel" inputMode="tel" autoComplete="off" placeholder="(11) 99999-0000" value={form.telefone} onChange={e => setForm(f => ({ ...f, telefone: e.target.value }))} className={campoCls} />
          </Campo>
          {jaCadastrado && (
            <div className="flex items-center justify-between gap-3 rounded-[12px] bg-amber-500/10 px-3.5 py-2.5">
              <p className="text-[13px] text-ui-text min-w-0"><b>{jaCadastrado.nome}</b> já tem cadastro{jaCadastrado.telefone ? ` · ${jaCadastrado.telefone}` : ''}.</p>
              <button type="button" onClick={() => { const c = jaCadastrado; fecharForm(); abrirCliente(c) }} className="h-10 px-3.5 rounded-[11px] bg-surface-800 border border-ui-border text-[13px] font-bold text-ui-text shrink-0">Abrir</button>
            </div>
          )}
          {!editando && <CamposCarro form={novoVeiculoForm} onForm={setNovoVeiculoForm} daLoja={veiculos} />}

          {!maisDados ? (
            <button type="button" onClick={() => setMaisDados(true)} className="min-h-[40px] inline-flex items-center gap-1 text-[14px] font-semibold text-gray-500">E-mail, CPF, cidade… <ChevronDown size={16} /></button>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <Campo nome="E-mail" className="col-span-2">
                <input type="email" autoComplete="off" placeholder="email@exemplo.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={campoCls} />
              </Campo>
              <Campo nome="CPF">
                <input inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" value={form.cpf} onChange={e => setForm(f => ({ ...f, cpf: e.target.value }))} className={campoCls} />
              </Campo>
              <Campo nome="CEP">
                <span className="relative block">
                  <input inputMode="numeric" placeholder="00000-000" value={cepInput} onChange={e => setCepInput(e.target.value.replace(/\D/g, '').slice(0, 8))} className={`${campoCls} pr-9`} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {cepResult.loading && <Loader2 size={15} className="text-gray-500 animate-spin" />}
                    {cepResult.data && !cepResult.loading && <Check size={15} className="text-emerald-400" />}
                  </span>
                </span>
              </Campo>
              <Campo nome="Cidade">
                <input placeholder="São Paulo" value={form.cidade} onChange={e => setForm(f => ({ ...f, cidade: e.target.value }))} className={campoCls} />
              </Campo>
              <Campo nome="Como conheceu">
                <select value={form.comoConheceu} onChange={e => setForm(f => ({ ...f, comoConheceu: e.target.value }))} className={`${campoCls} cursor-pointer`}>
                  <option value="">Não perguntei</option>
                  {COMO_CONHECEU.map(op => <option key={op}>{op}</option>)}
                </select>
              </Campo>
            </div>
          )}
        </div>
      </Modal>

      {/* ── Cliente aberto: tudo numa tela só, sem abas ── */}
      {detalhes && (
        <Modal
          isOpen
          onClose={fecharCliente}
          title={detalhes.nome}
          size="lg"
          rodape={
            <div className="flex gap-2.5">
              {detalhes.status === 'inativo' ? (
                <button onClick={() => { const { id } = detalhes; fecharCliente(); handleReativar(id) }} className="flex-1 h-12 rounded-[12px] bg-surface-600 text-ui-text text-[14px] font-bold inline-flex items-center justify-center gap-1.5"><RotateCcw size={16} /> Reativar</button>
              ) : podeExcluir && (
                <button onClick={() => { setConfirmarDelete(detalhes.id); fecharCliente() }} aria-label="Excluir cliente" className="w-12 h-12 rounded-[12px] bg-red-500/10 text-red-400 inline-flex items-center justify-center shrink-0"><Trash2 size={18} /></button>
              )}
              <button onClick={() => { const c = detalhes; fecharCliente(); onEditar(c) }} className="flex-1 h-12 rounded-[12px] bg-surface-600 text-ui-text text-[14px] font-bold inline-flex items-center justify-center gap-1.5"><Pencil size={16} /> Editar cadastro</button>
            </div>
          }
        >
          <div className="space-y-6">
            {/* Resumo + atalhos */}
            <div>
              <p className="text-[14px] text-gray-500">
                {[
                  isVip(detalhes) ? 'VIP' : '',
                  detLinha?.visitas ? `${detLinha.visitas} ${detLinha.visitas === 1 ? 'visita' : 'visitas'}` : 'Nenhuma visita ainda',
                  verValores && detalhes.totalGasto > 0 ? fmt(detalhes.totalGasto) : '',
                  detLinha?.quando ? `última ${detLinha.quando}` : '',
                ].filter(Boolean).join(' · ')}
              </p>
              {detalhes.telefone && (
                <a href={`tel:${detalhes.telefone.replace(/[^\d+]/g, '')}`} className="mt-1 min-h-[36px] inline-flex items-center gap-2 text-[15px] font-bold text-ui-text"><Phone size={16} className="text-gray-500" /> {detalhes.telefone}</a>
              )}
              <div className="mt-3 flex gap-2">
                {detConversa && (
                  <a href={detConversa} target="_blank" rel="noopener noreferrer" className="flex-1 min-h-[56px] rounded-[12px] bg-surface-600 flex flex-col items-center justify-center gap-0.5 text-[13px] font-bold" style={{ color: 'var(--wrap-ok)' }}><MessageCircle size={19} /> WhatsApp</a>
                )}
                {pode('agenda') && detalhes.status !== 'inativo' && (
                  <button onClick={() => { const clienteId = detalhes.id; fecharCliente(); abrirEntrada({ modo: 'agenda', clienteId }) }} className="flex-1 min-h-[56px] rounded-[12px] bg-surface-600 text-ui-text flex flex-col items-center justify-center gap-0.5 text-[13px] font-bold"><CalendarPlus size={19} /> Agendar</button>
                )}
                {pode('entrada') && detalhes.status !== 'inativo' && (
                  <button onClick={() => { const clienteId = detalhes.id; fecharCliente(); abrirEntrada({ modo: 'entrada', clienteId }) }} className="flex-1 min-h-[56px] rounded-[12px] bg-accent text-white flex flex-col items-center justify-center gap-0.5 text-[13px] font-bold"><Plus size={19} strokeWidth={2.6} /> Dar entrada</button>
                )}
              </div>
            </div>

            {/* Carros */}
            <section>
              <h3 className="text-[15px] font-extrabold text-ui-text mb-2">{detVeics.length > 1 ? `Carros ${detVeics.length}` : 'Carro'}</h3>
              <div className={detVeics.length > 0 ? CARTAO : ''}>
                {detVeics.map(v => editVeiculoId === v.id ? (
                  <div key={v.id} className="p-3.5 space-y-4">
                    <CamposCarro form={veiculoForm} onForm={setVeiculoForm} daLoja={veiculos} />
                    <div className="flex gap-2">
                      <Button variant="danger" className="w-11 h-11 !px-0" aria-label="Remover carro" onClick={() => { setDeletarVeiculoId(v.id); resetVeiculo() }}><Trash2 size={16} /></Button>
                      <Button variant="secondary" className="flex-1 h-11" onClick={resetVeiculo}>Cancelar</Button>
                      <ActionButton className="flex-1 h-11" onClick={onSalvarVeiculo}>Salvar</ActionButton>
                    </div>
                  </div>
                ) : (
                  <div key={v.id} className="flex items-center gap-3 pl-3.5 pr-1.5 py-2.5 min-h-[60px]">
                    <Placa placa={v.placa} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[15px] font-bold text-ui-text truncate" title={`${v.marca} ${v.modelo}`}>{nomeCarro(v)}</span>
                      <span className="block text-[13px] text-gray-500 truncate">{[v.cor, v.ano || ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    <button onClick={() => { prepararEditarVeiculo(v); setAddVeiculoOpen(false) }} aria-label={`Editar ${nomeCarro(v)}`} className="w-11 h-11 rounded-[12px] flex items-center justify-center text-gray-500 shrink-0"><Pencil size={17} /></button>
                  </div>
                ))}
              </div>
              {addVeiculoOpen ? (
                <div className="mt-3 p-3.5 rounded-[14px] border-2 border-accent/40 space-y-4">
                  <div className="flex items-center justify-between -mt-1 -mr-1">
                    <p className="text-[14px] font-bold text-ui-text">Carro novo</p>
                    <button onClick={() => { setAddVeiculoOpen(false); resetVeiculo() }} aria-label="Cancelar carro novo" className="w-10 h-10 flex items-center justify-center text-gray-500"><X size={17} /></button>
                  </div>
                  <CamposCarro form={veiculoForm} onForm={setVeiculoForm} daLoja={veiculos} autoFocus />
                  <ActionButton className="w-full h-12" onClick={onSalvarVeiculo}><Plus size={16} /> Salvar carro</ActionButton>
                </div>
              ) : !editVeiculoId && (
                <button onClick={() => { resetVeiculo(); setAddVeiculoOpen(true) }} className="mt-1 min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-bold text-accent"><Car size={17} /> Adicionar carro</button>
              )}
            </section>

            {/* Histórico */}
            {detOsCliente.length > 0 && (
              <section>
                <h3 className="text-[15px] font-extrabold text-ui-text mb-2">Histórico <span className="text-gray-500 font-bold">{detOsCliente.length}</span></h3>
                <div className={CARTAO}>
                  {(todasOS ? detOsCliente : detOsCliente.slice(0, 5)).map(os => (
                    <button key={os.id} onClick={() => abrirOS?.(os.id)} disabled={!abrirOS} className="w-full min-h-[56px] flex items-center gap-3 px-3.5 py-2.5 text-left enabled:active:bg-surface-600 md:enabled:hover:bg-surface-600">
                      <span className="flex-1 min-w-0">
                        <span className="block text-[14px] font-bold text-ui-text truncate">{os.servicos.map(s => s.nome).join(' + ') || 'Sem serviço'}</span>
                        <span className="block text-[13px] text-gray-500 truncate">
                          {[fmtDate(os.dataCriacao), detVeics.length > 1 ? nomeCarro(detVeics.find(v => v.id === os.veiculoId)) : '', isOSEmAberto(os) || os.status === 'cancelado' ? statusConfig[os.status].label.toLowerCase() : os.statusPagamento === 'a_receber' ? 'a receber' : ''].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      {verValores && <span className="text-[14px] font-extrabold text-ui-text whitespace-nowrap">{os.valorTotal > 0 ? fmt(os.valorTotal) : '—'}</span>}
                      {abrirOS && <ChevronRight size={17} className="text-gray-500 shrink-0" />}
                    </button>
                  ))}
                </div>
                {!todasOS && detOsCliente.length > 5 && <button onClick={() => setTodasOS(true)} className="min-h-[44px] text-[14px] font-bold text-accent">Ver as {detOsCliente.length}</button>}
              </section>
            )}

            {/* ── Garantias (desligadas, ver MOSTRAR_GARANTIAS) ── */}
            {MOSTRAR_GARANTIAS && (
              <div className="space-y-2">
                {detGarantias.length === 0 ? (
                  <div className="py-10 text-center text-gray-600 text-sm">
                    <Shield size={28} className="mx-auto mb-2 opacity-30" />
                    Nenhuma garantia encontrada
                  </div>
                ) : detGarantias.map(g => (
                  <div key={g.id} className="group flex items-center gap-3 p-3.5 bg-surface-700 rounded-xl border border-ui-border">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono text-accent font-semibold">#{g.osNumero ?? '—'}</span>
                        <p className="text-sm font-medium text-ui-text truncate">{g.servico || '—'}</p>
                        <Badge label={g.displayStatus.label} variant={g.displayStatus.variant} />
                      </div>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {g.produto && `${g.produto} · `}
                        Válida até {new Date(g.dataFim + 'T12:00:00').toLocaleDateString('pt-BR')}
                        {g.diasRestantes >= 0 ? ` (${g.diasRestantes}d)` : ` (${Math.abs(g.diasRestantes)}d atrás)`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
                      {g.status === 'ativa' && (
                        <button
                          onClick={() => setGarAcionarId(g.id)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20 hover:bg-amber-500/20 transition-colors"
                        >
                          <Zap size={11} />Acionar
                        </button>
                      )}
                      <button onClick={() => { prepararEditarGar(g); setGarEditOpen(true) }} className="p-1.5 rounded-lg hover:bg-surface-500 text-gray-500 hover:text-ui-text transition-colors">
                        <Pencil size={12} />
                      </button>
                      <button onClick={() => setGarDeletarId(g.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition-colors">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Cadastro */}
            <section>
              <button onClick={() => setVerCadastro(v => !v)} aria-expanded={verCadastro} className="min-h-[44px] inline-flex items-center gap-1 text-[14px] font-semibold text-gray-500">
                Dados do cadastro <ChevronDown size={16} className={`transition-transform ${verCadastro ? 'rotate-180' : ''}`} />
              </button>
              {verCadastro && (
                <dl className="divide-y divide-ui-border border-y border-ui-border">
                  {[
                    ['E-mail', detalhes.email], ['CPF', detalhes.cpf], ['Cidade', detalhes.cidade ?? ''],
                    ['Como conheceu', comoConheceuTexto(detalhes.comoConheceu)], ['Cliente desde', fmtDate(detalhes.dataCadastro)],
                  ].filter(([, v]) => v).map(([nome, valor]) => (
                    <div key={nome} className="flex items-baseline justify-between gap-4 py-2.5">
                      <dt className="text-[13px] text-gray-500 shrink-0">{nome}</dt>
                      <dd className="text-[14px] font-semibold text-ui-text text-right break-words min-w-0">{valor}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </div>
        </Modal>
      )}

      {/* ── Confirmar: remover carro ── */}
      <Modal isOpen={!!deletarVeiculoId} onClose={() => setDeletarVeiculoId(null)} title="Remover carro" size="sm">
        <p className="text-[14px] text-gray-400 mb-5">Esse carro sai do cadastro do cliente. Não dá pra desfazer.</p>
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" className="h-11" onClick={() => setDeletarVeiculoId(null)}>Cancelar</Button>
          <Button variant="danger" className="h-11" onClick={handleDeletarVeiculo}><Trash2 size={15} /> Remover</Button>
        </div>
      </Modal>

      {/* ── Confirmar: excluir cliente ── */}
      <Modal isOpen={!!confirmarDelete} onClose={() => setConfirmarDelete(null)} title="Excluir cliente" size="sm">
        <p className="text-[14px] text-gray-400 mb-5">
          Quem já tem OS não some: vai pra lista de inativos e dá pra trazer de volta. Quem nunca teve OS é apagado de vez.
        </p>
        <div className="flex gap-3 justify-end">
          <Button variant="secondary" className="h-11" onClick={() => setConfirmarDelete(null)}>Cancelar</Button>
          <Button variant="danger" className="h-11" onClick={handleDelete}><Trash2 size={15} /> Excluir</Button>
        </div>
      </Modal>

      {/* ════════════════════════════════════════════════════
          MODAIS: GARANTIA
      ════════════════════════════════════════════════════ */}
      <Modal isOpen={garEditOpen} onClose={() => setGarEditOpen(false)} title="Editar Garantia" size="md">
        <div className="space-y-4">
          <div>
            <label className="block text-xs text-gray-500 mb-1.5">Serviço</label>
            <input
              value={garEditForm.servico}
              onChange={e => setGarEditForm(p => ({ ...p, servico: e.target.value }))}
              placeholder="Ex: PPF Full Body"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1.5">Produto</label>
            <input
              value={garEditForm.produto}
              onChange={e => setGarEditForm(p => ({ ...p, produto: e.target.value }))}
              placeholder="Ex: Filme PPF Xpel Ultimate Plus"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Data Início</label>
              <input
                type="date"
                value={garEditForm.dataInicio}
                onChange={e => setGarEditForm(p => ({ ...p, dataInicio: e.target.value }))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1.5">Data Vencimento <span className="text-accent">*</span></label>
              <input
                type="date"
                value={garEditForm.dataFim}
                onChange={e => setGarEditForm(p => ({ ...p, dataFim: e.target.value }))}
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1 border-t border-ui-border">
            <Button variant="secondary" onClick={() => setGarEditOpen(false)}>Cancelar</Button>
            <Button onClick={onSalvarGar}>Salvar Alterações</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={!!garDeletarId} onClose={() => setGarDeletarId(null)} title="Excluir Garantia" size="sm">
        <p className="text-sm text-gray-400 mb-5">Tem certeza que deseja excluir esta garantia? Essa ação não pode ser desfeita.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setGarDeletarId(null)}>Cancelar</Button>
          <Button variant="danger" onClick={handleDeletarGar}>Excluir</Button>
        </div>
      </Modal>

      <Modal isOpen={!!garAcionarId} onClose={() => setGarAcionarId(null)} title="Acionar Garantia" size="sm">
        <p className="text-sm text-gray-400 mb-5">Confirma o acionamento desta garantia? O status será alterado para "Acionada".</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setGarAcionarId(null)}>Cancelar</Button>
          <Button variant="danger" onClick={handleAcionarGar}>Acionar Garantia</Button>
        </div>
      </Modal>
    </div>
  )
}
