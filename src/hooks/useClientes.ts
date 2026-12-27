import { useState, useEffect, useMemo } from 'react'
import { STATUS_OS_LABEL } from '../lib/osStatus'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useHoje } from './useHoje'
import { useCepLookup } from './useCepLookup'
import { usePersistedViewState, umDe } from './usePersistedViewState'
import { haQuantoTempo, todayLocal } from '../lib/dateUtils'
import { ultimaVisita, valeChamar } from '../lib/visitas'
import { buildCsv, slugifyForFilename, downloadCsv } from '../lib/csvExport'
import { casa, casaTelefone, limparPlaca } from '../lib/busca'
import { lerCarroDigitado, modeloDoCarro, nomeCarro } from '../lib/carro'
import { clienteParecido } from '../lib/sugestoes'
import { linkConversa, msgChamarDeVolta } from '../lib/whatsapp'
import type { Cliente, BadgeVariant, StatusOS, Garantia as GarantiaType, Veiculo } from '../types'
import { erroAoGravar } from '../lib/avisos'

// ── Formatters / helpers ──────────────────────────────────────────
export { reaisInteiro as fmt } from '../lib/dinheiro'

export const fmtDate = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString('pt-BR')

export const initials = (nome: string) =>
  nome.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()

export const isVip = (c: Cliente) => c.totalGasto >= 10000

const todayMS = Date.now()

const getDiasGar = (dataFim: string) =>
  Math.round((new Date(dataFim + 'T12:00:00').getTime() - todayMS) / 86_400_000)

const getDisplayStatusGar = (g: GarantiaType): { label: string; variant: BadgeVariant } => {
  if (g.status === 'expirada') return { label: 'Vencida',  variant: 'danger'  }
  if (g.status === 'acionada') return { label: 'Acionada', variant: 'warning' }
  const dias = getDiasGar(g.dataFim)
  if (dias < 0)   return { label: 'Vencida',  variant: 'danger'  }
  if (dias <= 30) return { label: 'Vencendo', variant: 'warning' }
  return { label: 'Ativa', variant: 'success' }
}

// ── Constants ─────────────────────────────────────────────────────
export const COMO_CONHECEU = ['Instagram', 'Google', 'Indicação', 'Facebook', 'TikTok', 'Outros']
/** O sistema grava "Agendamento", "Cadastro via OS"... quando ninguém perguntou: na tela isso é "não informado". */
export const comoConheceuTexto = (v: string) => (COMO_CONHECEU.includes(v) ? v : 'Não informado')

/** Aba de garantias desligada (dez/2026): o Miguel vai repensar. Os dados continuam no banco. */
export const MOSTRAR_GARANTIAS = false

export const statusConfig: Record<StatusOS, { label: string; variant: BadgeVariant }> = {
  checkin:              { label: STATUS_OS_LABEL.checkin,              variant: 'default' },
  em_andamento:         { label: STATUS_OS_LABEL.em_andamento,         variant: 'warning' },
  aguardando_material:  { label: STATUS_OS_LABEL.aguardando_material,  variant: 'info'    },
  aguardando_aprovacao: { label: STATUS_OS_LABEL.aguardando_aprovacao, variant: 'purple'  },
  concluido:            { label: 'Concluído',         variant: 'success' },
  cancelado:            { label: 'Cancelado',         variant: 'danger'  },
}

// ── Form types ────────────────────────────────────────────────────
export interface ClienteForm {
  nome: string; telefone: string; email: string
  cpf: string; comoConheceu: string; cidade: string
}

const blankForm: ClienteForm = {
  nome: '', telefone: '', email: '', cpf: '', comoConheceu: '', cidade: '',
}

export interface VeiculoForm {
  /** Sugestão tocada; null = vale o texto digitado. */
  carro: { marca: string; modelo: string } | null
  carroTexto: string
  ano: string; cor: string; placa: string
}

const blankVeiculo: VeiculoForm = { carro: null, carroTexto: '', ano: '', cor: '', placa: '' }

/** O que o formulário de carro vale agora. Null = ninguém disse qual é o carro. */
const carroDoForm = (f: VeiculoForm) => f.carro ?? (f.carroTexto.trim() ? lerCarroDigitado(f.carroTexto) : null)

export type FiltroClientes = 'ativos' | 'chamar' | 'novos' | 'vip' | 'inativos'

/** Uma linha da lista de clientes. */
export interface LinhaCliente {
  c:       Cliente
  carros:  string
  /** Última vez que um carro dele passou pela loja ('' = nunca). */
  ultima:  string
  quando:  string
  visitas: number
}

// ── Enriched guarantee type (inferred by page via hook return) ────
interface GarantiaEnriquecida extends GarantiaType {
  osNumero:      number | null
  displayStatus: { label: string; variant: BadgeVariant }
  diasRestantes: number
}

// ── Hook ──────────────────────────────────────────────────────────
export function useClientes() {
  const {
    clientes, veiculos, ordens, agendamentos, garantias, configuracoes,
    adicionarClienteSequencial, adicionarVeiculoSequencial, editarCliente, deletarCliente, reativarCliente,
    adicionarVeiculo, editarVeiculo, deletarVeiculo,
    editarGarantia, deletarGarantia, registrarAcionamento,
  } = useApp()

  const hoje = useHoje()

  // ── Search ────────────────────────────────────────────────────
  const [search, setSearch] = usePersistedViewState('clientes', 'search', '', v => typeof v === 'string')

  // ── Filtro de status (ativos por padrão) ───────────────────────
  const [filtro, setFiltro] = usePersistedViewState<FiltroClientes>(
    'clientes', 'filtro', 'ativos', umDe('ativos', 'chamar', 'novos', 'vip', 'inativos'),
  )

  // ── Selected client ───────────────────────────────────────────
  const [detalhes, setDetalhes] = useState<Cliente | null>(null)

  /** Pedido de outra tela: espera a lista carregar pra abrir. */
  const [pedidoId, setPedidoId] = useState<string | null>(null)
  const abrirPorId = (id: string) => setPedidoId(id)
  useEffect(() => {
    if (!pedidoId) return
    const c = clientes.find(x => x.id === pedidoId)
    if (c) { setDetalhes(c); setPedidoId(null) }
  }, [pedidoId, clientes])

  // ── Edit mode flag ────────────────────────────────────────────
  const [editando, setEditando] = useState(false)
  const [editandoId, setEditandoId] = useState<string | null>(null)

  // ── Delete confirm ────────────────────────────────────────────
  const [confirmarDelete, setConfirmarDelete] = useState<string | null>(null)

  // ── Client form ───────────────────────────────────────────────
  const [form, setForm]         = useState<ClienteForm>(blankForm)
  const [cepInput, setCepInput] = useState('')
  const cepResult               = useCepLookup(cepInput)

  // ── Vehicle form ──────────────────────────────────────────────
  const [veiculoForm, setVeiculoForm]         = useState<VeiculoForm>(blankVeiculo)
  const [editVeiculoId, setEditVeiculoId]     = useState<string | null>(null)
  const [deletarVeiculoId, setDeletarVeiculoId] = useState<string | null>(null)

  // ── Guarantee form ────────────────────────────────────────────
  const [garEditId,    setGarEditId]    = useState<string | null>(null)
  const [garEditForm,  setGarEditForm]  = useState({ servico: '', produto: '', dataInicio: '', dataFim: '' })
  const [garDeletarId, setGarDeletarId] = useState<string | null>(null)
  const [garAcionarId, setGarAcionarId] = useState<string | null>(null)

  // ── CEP auto-fill ─────────────────────────────────────────────
  useEffect(() => {
    if (cepResult.data?.localidade) {
      setForm(f => ({ ...f, cidade: cepResult.data!.localidade }))
    }
  }, [cepResult.data])

  // ── Lista ─────────────────────────────────────────────────────
  const linhas = useMemo((): LinhaCliente[] => clientes.map(c => {
    const ultima = ultimaVisita(ordens, c.id)
    return {
      c, ultima,
      quando:  haQuantoTempo(ultima, hoje),
      visitas: ordens.filter(o => o.clienteId === c.id && o.status !== 'cancelado').length,
      carros:  veiculos.filter(v => v.clienteId === c.id).map(nomeCarro).join(', '),
    }
  }), [clientes, ordens, veiculos, hoje])

  const mesAtual = hoje.slice(0, 7)
  const praChamar = (l: LinhaCliente) => valeChamar(l.c, l.ultima, ordens, agendamentos, hoje)

  const CRITERIO: Record<FiltroClientes, (l: LinhaCliente) => boolean> = {
    ativos:   l => (l.c.status ?? 'ativo') === 'ativo',
    chamar:   praChamar,
    novos:    l => (l.c.status ?? 'ativo') === 'ativo' && l.c.dataCadastro.startsWith(mesAtual),
    vip:      l => (l.c.status ?? 'ativo') === 'ativo' && isVip(l.c),
    inativos: l => l.c.status === 'inativo',
  }
  const totais = Object.fromEntries(
    Object.entries(CRITERIO).map(([k, f]) => [k, linhas.filter(f).length]),
  ) as Record<FiltroClientes, number>

  const achou = (l: LinhaCliente) => {
    const placas = veiculos.filter(v => v.clienteId === l.c.id).flatMap(v => [v.placa, v.marca, v.modelo])
    return casa(search, l.c.nome, l.c.email, l.c.cpf, ...placas) || casaTelefone(search, l.c.telefone)
  }
  // Quem veio por último primeiro; em "VIP", quem gastou mais
  const lista = linhas
    .filter(l => CRITERIO[filtro](l) && achou(l))
    .sort((a, b) => (filtro === 'vip' ? b.c.totalGasto - a.c.totalGasto : 0)
      || (b.ultima || b.c.dataCadastro).localeCompare(a.ultima || a.c.dataCadastro)
      || a.c.nome.localeCompare(b.c.nome))
  /** Procurou alguém que existe, mas está em outro filtro. */
  const foraDoFiltro = search.trim() && lista.length === 0 && filtro !== 'ativos' ? linhas.filter(l => CRITERIO.ativos(l) && achou(l)).length : 0

  /** Conversa com "faz um tempinho que o Jetta não passa por aqui" já escrito. */
  const linkChamar = (c: Cliente) => {
    const v = veiculos.find(x => x.clienteId === c.id)
    return linkConversa(c.telefone, msgChamarDeVolta(c.nome, v ? modeloDoCarro(v) : '', configuracoes.nomeLoja))
  }

  // ── Export CSV ────────────────────────────────────────────────
  const exportarCsv = () => {
    const headers = ['Nome', 'Telefone', 'Veículo(s)', 'CPF', 'Data de Cadastro']
    const rows = lista.map(({ c }) => {
      const veiculosCliente = veiculos
        .filter(v => v.clienteId === c.id)
        .map(v => `${v.marca} ${v.modelo} (${v.placa})`)
        .join(', ')
      return [c.nome, c.telefone, veiculosCliente, c.cpf, fmtDate(c.dataCadastro)]
    })
    const csv = buildCsv(headers, rows)
    const loja = slugifyForFilename(configuracoes.nomeLoja || 'loja')
    downloadCsv(`clientes_${loja}_${todayLocal()}.csv`, csv)
    toast.success('CSV exportado com sucesso!')
  }

  // ── Cliente aberto ────────────────────────────────────────────
  const detVeics = detalhes ? veiculos.filter(v => v.clienteId === detalhes.id) : []
  const detOsCliente = detalhes
    ? ordens.filter(o => o.clienteId === detalhes.id).sort((a, b) => b.numero - a.numero)
    : []
  const detLinha = detalhes ? linhas.find(l => l.c.id === detalhes.id) : undefined
  /** Conversa em branco (o botão da ficha); quem não volta há mais de 30 dias já leva a mensagem. */
  const detConversa = detalhes ? (detLinha && praChamar(detLinha) ? linkChamar(detalhes) : linkConversa(detalhes.telefone)) : null

  const detGarantias: GarantiaEnriquecida[] = detalhes
    ? garantias
        .filter(g => g.clienteId === detalhes.id)
        .map(g => {
          const os = ordens.find(o => o.id === g.osId)
          return {
            ...g,
            osNumero:      os?.numero ?? null,
            displayStatus: getDisplayStatusGar(g),
            diasRestantes: getDiasGar(g.dataFim),
          }
        })
    : []

  // ── Carro do cadastro novo ────────────────────────────────────
  const [novoVeiculoForm, setNovoVeiculoForm] = useState<VeiculoForm>(blankVeiculo)

  // ── Client form actions ───────────────────────────────────────
  const resetForm = () => {
    setForm(blankForm)
    setCepInput('')
    setNovoVeiculoForm(blankVeiculo)
  }

  const prepararNovo = () => { resetForm(); setEditando(false); setEditandoId(null) }

  const prepararEditar = (c: Cliente) => {
    setForm({
      nome: c.nome, telefone: c.telefone, email: c.email,
      cpf: c.cpf, comoConheceu: COMO_CONHECEU.includes(c.comoConheceu) ? c.comoConheceu : '', cidade: c.cidade ?? '',
    })
    setCepInput('')
    setEditando(true)
    setEditandoId(c.id)
  }

  /** Já tem alguém com esse nome ou telefone (só no cadastro novo). */
  const jaCadastrado = editando ? null : clienteParecido(form.nome, form.telefone, clientes)

  // Cliente → carro em sequência estrita e awaited: o carro referencia o cliente
  // por FK, e em paralelo chegava antes dele (bug corrigido em 2026-07-07).
  const handleSalvarCliente = async (): Promise<boolean> => {
    if (!form.nome.trim()) { toast.error('Falta o nome do cliente.'); return false }
    const dados = {
      nome: form.nome.trim(), telefone: form.telefone.trim(), email: form.email.trim(),
      cpf: form.cpf.trim(), comoConheceu: form.comoConheceu || 'Não informado', cidade: form.cidade.trim(),
    }
    if (editando && editandoId) {
      const antes = clientes.find(c => c.id === editandoId)
      // Sem mexer em "como conheceu", o que o sistema tinha gravado continua lá
      const origem = form.comoConheceu || antes?.comoConheceu || 'Não informado'
      editarCliente(editandoId, { ...dados, comoConheceu: origem })
      setDetalhes(c => c && c.id === editandoId ? { ...c, ...dados, comoConheceu: origem } : c)
      toast.success('Cliente atualizado', { duration: 2500 })
      resetForm()
      return true
    }

    const carro = carroDoForm(novoVeiculoForm)
    if (!carro && novoVeiculoForm.placa.trim()) { toast.error('Falta dizer qual é o carro dessa placa.'); return false }

    let clienteId: string
    try {
      clienteId = await adicionarClienteSequencial({ ...dados, dataCadastro: todayLocal(), totalGasto: 0 })
    } catch {
      erroAoGravar('O cliente não foi salvo. Confira a internet e toque de novo.')
      return false
    }
    if (carro) {
      try {
        await adicionarVeiculoSequencial({
          clienteId, marca: carro.marca, modelo: carro.modelo,
          placa: limparPlaca(novoVeiculoForm.placa), ano: Number(novoVeiculoForm.ano) || 0, cor: novoVeiculoForm.cor,
        })
      } catch {
        // O cliente já está salvo: fecha o formulário pra não cadastrar de novo na segunda tentativa
        erroAoGravar('O cliente foi salvo, mas o carro não. Abra o cliente e adicione o carro.')
      }
    }
    toast.success(`${dados.nome} cadastrado`, { duration: 2500 })
    resetForm()
    return true
  }

  // ── Delete client ─────────────────────────────────────────────
  const handleDelete = () => {
    if (!confirmarDelete) return
    const resultado = deletarCliente(confirmarDelete)
    if (resultado === 'inativado') {
      toast.info('Cliente possui ordens de serviço vinculadas e foi inativado em vez de excluído.')
    } else {
      toast('Cliente removido.')
    }
    setConfirmarDelete(null)
    if (detalhes?.id === confirmarDelete) setDetalhes(null)
  }

  // ── Reativar cliente ──────────────────────────────────────────
  const handleReativar = (id: string) => {
    reativarCliente(id)
    toast.success('Cliente reativado.')
  }

  // ── Vehicle actions ───────────────────────────────────────────
  const resetVeiculo = () => { setVeiculoForm(blankVeiculo); setEditVeiculoId(null) }

  const prepararEditarVeiculo = (v: Veiculo) => {
    setVeiculoForm({ carro: { marca: v.marca, modelo: v.modelo }, carroTexto: '', ano: v.ano ? String(v.ano) : '', cor: v.cor, placa: v.placa })
    setEditVeiculoId(v.id)
  }

  const handleSalvarVeiculo = (): boolean => {
    if (!detalhes) return false
    const carro = carroDoForm(veiculoForm)
    if (!carro) { toast.error('Falta dizer qual é o carro.'); return false }
    const dados = {
      marca: carro.marca, modelo: carro.modelo,
      // 0 = ano não informado (antes entrava o ano atual, que quase nunca era o do carro)
      ano:   Number(veiculoForm.ano) || 0,
      cor:   veiculoForm.cor,
      placa: limparPlaca(veiculoForm.placa),
    }
    if (editVeiculoId) {
      editarVeiculo(editVeiculoId, dados)
      toast.success('Carro atualizado', { duration: 2500 })
    } else {
      adicionarVeiculo({ clienteId: detalhes.id, ...dados })
      toast.success('Carro adicionado', { duration: 2500 })
    }
    resetVeiculo()
    return true
  }

  const handleDeletarVeiculo = () => {
    if (!deletarVeiculoId) return
    deletarVeiculo(deletarVeiculoId)
    setDeletarVeiculoId(null)
    toast.success('Carro removido', { duration: 2500 })
  }

  // ── Guarantee actions ─────────────────────────────────────────
  const prepararEditarGar = (g: GarantiaType) => {
    setGarEditId(g.id)
    setGarEditForm({ servico: g.servico, produto: g.produto, dataInicio: g.dataInicio, dataFim: g.dataFim })
  }

  const handleSalvarGar = (): boolean => {
    if (!garEditId) return false
    if (!garEditForm.dataFim) { toast.error('Informe a data de vencimento.'); return false }
    editarGarantia(garEditId, garEditForm)
    toast.success('Garantia atualizada!')
    setGarEditId(null)
    return true
  }

  const handleDeletarGar = () => {
    if (!garDeletarId) return
    deletarGarantia(garDeletarId)
    setGarDeletarId(null)
    toast.success('Garantia excluída.')
  }

  const handleAcionarGar = () => {
    if (!garAcionarId) return
    registrarAcionamento(garAcionarId)
    setGarAcionarId(null)
    toast.success('Garantia acionada!')
  }

  return {
    // lista
    search, setSearch, filtro, setFiltro, totais, lista, foraDoFiltro, linkChamar, exportarCsv, abrirPorId,

    // cliente aberto
    detalhes, setDetalhes, detVeics, detOsCliente, detGarantias, detConversa, detLinha,

    // edit mode
    editando,

    // client form
    form, setForm, cepInput, setCepInput, cepResult,
    prepararNovo, prepararEditar, handleSalvarCliente, resetForm,

    jaCadastrado, veiculos,
    novoVeiculoForm, setNovoVeiculoForm,

    // delete / reativar client
    confirmarDelete, setConfirmarDelete, handleDelete, handleReativar,

    // vehicle form
    veiculoForm, setVeiculoForm,
    editVeiculoId, resetVeiculo, prepararEditarVeiculo, handleSalvarVeiculo,
    deletarVeiculoId, setDeletarVeiculoId, handleDeletarVeiculo,

    // guarantee
    garEditForm, setGarEditForm,
    garDeletarId, setGarDeletarId,
    garAcionarId, setGarAcionarId,
    prepararEditarGar, handleSalvarGar,
    handleDeletarGar, handleAcionarGar,
  }
}
