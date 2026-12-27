import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { useHoje } from './useHoje'
import { useRecebimento } from './useRecebimento'
import { useFinalizarOS, type Fechamento } from './useFinalizarOS'
import { getStatusEfetivo } from '../lib/agendamentoStatus'
import { limparPlaca, parecePlaca } from '../lib/busca'
import { lerCarroDigitado, modeloDoCarro, nomeCarro } from '../lib/carro'
import { somarDias, todayLocal } from '../lib/dateUtils'
import { lerValor } from '../lib/dinheiro'
import { getEtapaPatio } from '../lib/patioEtapa'
import { linkConversa, msgHorarioMarcado } from '../lib/whatsapp'
import type { PedidoEntrada } from '../context/JanelaEntrada'
import { useJanelaChecklist } from '../context/JanelaChecklist'
import { useConfigChecklist } from './useChecklist'
import {
  buscarCarros, carroPorId, clienteParecido, diasDeCostume, precosSugeridos, servicosPorUso, ultimosCarros,
  type CarroEncontrado, type PrecoSugerido,
} from '../lib/sugestoes'
import type { Agendamento, Servico } from '../types'
import { erroAoGravar } from '../lib/avisos'

/** Serviço escolhido; `valor` é o texto digitado ('' = ainda sem valor). */
export interface ItemEntrada { servicoId: string; valor: string }

/** Cadastro na hora: cliente novo, ou carro novo de um cliente que já existe. */
export interface CadastroNovo {
  clienteId?:  string
  nome:        string
  telefone:    string
  placa:       string
  /** O que está escrito no campo do carro. */
  carroTexto:  string
  /** Sugestão tocada; null = vale o que foi digitado. */
  carro:       { marca: string; modelo: string } | null
}

const NOVO_VAZIO: CadastroNovo = { nome: '', telefone: '', placa: '', carroTexto: '', carro: null }

/** O que estava preenchido, pra voltar igual se o iPhone recarregar o app no meio (ir no WhatsApp e voltar). */
interface Rascunho {
  pedido: string
  busca: string; veiculoId?: string; novo: CadastroNovo | null; itens: ItemEntrada[]
  entrega: string; entregaMexida: boolean; observacoes: string; instaladorId: string
  agendaId?: string; dia: string; hora: string
}
const chaveRascunho = () => `wrapos_draft_entrada_form_${sessionStorage.getItem('wrapos_perfil_ativo') ?? ''}`
function lerRascunho(): Rascunho | null {
  try { return JSON.parse(sessionStorage.getItem(chaveRascunho()) ?? 'null') as Rascunho | null } catch { return null }
}

/** Horas cheias pra tocar; qualquer outro minuto entra em "Outro". */
export const HORARIOS = Array.from({ length: 11 }, (_, i) => `${String(i + 8).padStart(2, '0')}:00`)

/** "quinta-feira, 24/12, às 09:00" */
export const quandoPorExtenso = (data: string, horario: string) =>
  `${new Date(data + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' })}, às ${horario}`

/**
 * Tudo que acontece em "Dar entrada" e em "Agendar": achar o carro (placa, nome
 * ou modelo) ou cadastrar na hora e escolher serviço e valor com um toque.
 * Na entrada, o carro fica na loja ou, se já está pronto, é recebido e entregue
 * na mesma janela. Na agenda, falta só o dia e a hora.
 * Quem não monta OS (permissão "os") só dá a entrada, como sempre.
 */
export function useEntrada({ pedido, onClose }: { pedido: PedidoEntrada | null; onClose: () => void }) {
  const {
    clientes, veiculos, ordens, servicos, agendamentos, instaladores, configuracoes,
    adicionarClienteSequencial, adicionarVeiculoSequencial, adicionarOSSequencial,
    adicionarAgendamento, editarAgendamento, entregarVeiculo,
  } = useApp()
  const { pode } = usePerfil()
  const hoje = useHoje()
  const { finalizar } = useFinalizarOS()
  const { abrir: abrirChecklist } = useJanelaChecklist()
  const open      = pedido !== null
  const { usar: usarChecklist } = useConfigChecklist(open)
  const agendando = pedido?.modo === 'agenda'
  /** Agendamento que está sendo mudado (null = novo). */
  const mudandoId = agendando ? pedido.agendamentoId ?? null : null
  const podeServico = agendando || pode('os')
  const podeValor   = pode('valores')
  const podeReceber = !agendando && podeServico && pode('receber')

  const [busca, setBusca]       = useState('')
  const [carro, setCarro]       = useState<CarroEncontrado | null>(null)
  const [novo, setNovo]         = useState<CadastroNovo | null>(null)
  const [itens, setItens]       = useState<ItemEntrada[]>([])
  const [somando, setSomando]   = useState(false)
  const [entrega, setEntregaState] = useState(hoje)
  const [entregaMexida, setEntregaMexida] = useState(false)
  const [observacoes, setObservacoes]     = useState('')
  const [instaladorId, setInstaladorId]   = useState('')
  const [agenda, setAgenda]     = useState<Agendamento | null>(null)
  const [dia, setDia]           = useState('')
  const [hora, setHora]         = useState('')
  const [recebendo, setRecebendo] = useState(false)
  const [naoPagou, setNaoPagou] = useState(false)
  const [jaFoi, setJaFoi]       = useState(true)
  const [salvando, setSalvando] = useState(false)
  /** OS recém-criada esperando aparecer em `ordens` pra ser concluída. */
  const [pendente, setPendente] = useState<{ numero: number; fechamento: Fechamento } | null>(null)

  const total = itens.reduce((s, i) => s + (lerValor(i.valor) ?? 0), 0)
  const rec = useRecebimento(total)

  /** Rascunho lido uma vez, ao montar: só existe se o app recarregou com a janela aberta. */
  const rascunho = useRef<Rascunho | null | undefined>(undefined)
  if (rascunho.current === undefined) rascunho.current = open ? lerRascunho() : null

  // ── Limpa ao fechar ─────────────────────────────────────────────
  useEffect(() => {
    if (open) { if (!rascunho.current) setEntregaState(todayLocal()); return }
    setBusca(''); setCarro(null); setNovo(null); setItens([]); setSomando(false)
    setEntregaMexida(false); setObservacoes(''); setInstaladorId(''); setAgenda(null); setDia(''); setHora('')
    setRecebendo(false); setNaoPagou(false); setJaFoi(true); setSalvando(false); setPendente(null)
    try { sessionStorage.removeItem(chaveRascunho()) } catch { /* sem sessionStorage não há rascunho */ }
  }, [open])

  // ── Serviço e valor ─────────────────────────────────────────────
  const veiculoId = carro?.veiculo?.id
  const ultimoServicoId = carro?.ultima?.servicos[0]?.servicoId
  /** Do mais feito pro menos feito; o que esse carro fez da última vez vem na frente. */
  const ordenados = useMemo(() => {
    const lista = servicosPorUso(ordens, servicos)
    const ultimo = lista.find(s => s.id === ultimoServicoId)
    return ultimo ? [ultimo, ...lista.filter(s => s !== ultimo)] : lista
  }, [ordens, servicos, ultimoServicoId])
  const precosDe = (s: Servico): PrecoSugerido[] => precosSugeridos(ordens, s, veiculoId)

  /** O preço que dá pra deixar preenchido: o que esse carro pagou da última vez ou o da tabela. */
  const precoInicial = (s: Servico, idVeiculo?: string) => {
    const p = precosSugeridos(ordens, s, idVeiculo)[0]
    return p && p.origem !== 'costume' ? String(p.valor) : ''
  }

  const setEntrega = (iso: string) => { setEntregaState(iso); setEntregaMexida(true) }

  const ajustarEntrega = (lista: ItemEntrada[]) => {
    if (entregaMexida) return
    const dias = lista.map(i => servicos.find(s => s.id === i.servicoId)).filter(Boolean).map(s => diasDeCostume(ordens, s!))
    setEntregaState(somarDias(hoje, Math.max(0, ...dias)))
  }

  /** Quase toda OS tem um serviço só: tocar em outro troca. Pra juntar dois, "Somar outro serviço". */
  const tocarServico = (s: Servico) => {
    const marcado = itens.some(i => i.servicoId === s.id)
    const lista = marcado
      ? itens.filter(i => i.servicoId !== s.id)
      : [...(somando ? itens : []), { servicoId: s.id, valor: precoInicial(s, veiculoId) }]
    setItens(lista)
    setSomando(false)
    ajustarEntrega(lista)
  }

  const setValor = (servicoId: string, valor: string) =>
    setItens(l => l.map(i => (i.servicoId === servicoId ? { ...i, valor } : i)))

  // ── Achar o carro ───────────────────────────────────────────────
  const recentes  = useMemo(() => (open ? ultimosCarros(ordens, veiculos, clientes) : []), [open, ordens, veiculos, clientes])
  const achados   = useMemo(() => (open ? buscarCarros(busca, ordens, veiculos, clientes) : []), [open, busca, ordens, veiculos, clientes])

  /** Agendamento de hoje desse carro (ou cliente) que ainda não virou OS. */
  const agendaDeHoje = (c: CarroEncontrado) =>
    agendamentos.find(a => a.data === hoje && getStatusEfetivo(a, ordens) === 'agendado'
      && !ordens.some(o => o.agendamentoId === a.id && o.status !== 'cancelado')
      && (c.veiculo ? a.veiculoId === c.veiculo.id : a.clienteId === c.cliente?.id)) ?? null

  const usarAgenda = (a: Agendamento | null, idVeiculo?: string) => {
    setAgenda(a)
    const s = a && servicos.find(x => x.id === a.servicoId)
    if (!a || !s || !podeServico) return
    const lista = [{ servicoId: s.id, valor: a.valor ? String(a.valor) : precoInicial(s, idVeiculo) }]
    setItens(lista)
    ajustarEntrega(lista)
  }

  const escolherCarro = (c: CarroEncontrado) => {
    setBusca('')
    // Cliente sem carro cadastrado: falta só dizer qual é o carro
    if (!c.veiculo) { setNovo({ ...NOVO_VAZIO, clienteId: c.cliente!.id, nome: c.cliente!.nome }); return }
    setCarro(c)
    if (!agendando) usarAgenda(agendaDeHoje(c), c.veiculo.id)
  }

  /** Aproveita o que já foi digitado: placa vai pra placa, telefone pro telefone, o resto é nome. */
  const cadastrarNovo = () => {
    const t = busca.trim()
    const digitos = t.replace(/\D/g, '')
    setNovo({
      ...NOVO_VAZIO,
      ...(parecePlaca(t) ? { placa: limparPlaca(t) } : digitos.length >= 8 && digitos.length >= t.length - 4 ? { telefone: t } : { nome: t }),
    })
    setBusca('')
  }

  const outroCarroDoCliente = () => {
    if (!carro?.cliente) return
    setNovo({ ...NOVO_VAZIO, clienteId: carro.cliente.id, nome: carro.cliente.nome })
    setCarro(null)
    setAgenda(null)
  }

  const trocarCarro = () => { setCarro(null); setNovo(null); setAgenda(null) }

  /** O carro voltou, mas ninguém marcou a entrega da OS anterior: marca agora e a entrada segue. */
  const jaTinhaIdo = () => {
    const anterior = carro?.naLoja
    if (!carro || !anterior) return
    entregarVeiculo(anterior.id)
    const outra = ordens.find(o => o.id !== anterior.id && o.veiculoId === anterior.veiculoId
      && o.status !== 'cancelado' && getEtapaPatio(o.status, o.entregue) !== null)
    setCarro({ ...carro, naLoja: outra ?? null })
  }

  /** Já existe alguém com esse nome (ou telefone)? Oferece usar em vez de repetir o cadastro. */
  const jaCadastrado = useMemo(
    () => (!novo || novo.clienteId ? null : clienteParecido(novo.nome, novo.telefone, clientes)),
    [novo, clientes],
  )

  const usarCadastrado = () => {
    if (jaCadastrado) setNovo(n => n && { ...n, clienteId: jaCadastrado.id, nome: jaCadastrado.nome, telefone: '' })
  }

  // Aberta a partir de um agendamento, de um carro ou de um dia: já vem preenchida
  useEffect(() => {
    if (!pedido || rascunho.current) return
    if (pedido.data) setDia(pedido.data)
    if (pedido.hora) setHora(pedido.hora)
    if (pedido.veiculoId) {
      const c = carroPorId(pedido.veiculoId, ordens, veiculos, clientes)
      if (c) { escolherCarro(c); return }
    }
    if (pedido.clienteId) {
      const cliente = clientes.find(c => c.id === pedido.clienteId)
      const deles = veiculos.filter(v => v.clienteId === pedido.clienteId)
      if (!cliente) return
      if (deles.length > 1) { setBusca(cliente.nome); return }
      const c = deles[0] && carroPorId(deles[0].id, ordens, veiculos, clientes)
      if (c) escolherCarro(c)
      else setNovo({ ...NOVO_VAZIO, clienteId: cliente.id, nome: cliente.nome })
      return
    }
    const a = pedido.agendamentoId && agendamentos.find(x => x.id === pedido.agendamentoId)
    if (!a) return
    const c = carroPorId(a.veiculoId, ordens, veiculos, clientes)
    const cliente = clientes.find(x => x.id === a.clienteId)
    if (c) setCarro(agendando ? { ...c, naLoja: null } : c)
    else if (cliente) setNovo({ ...NOVO_VAZIO, clienteId: cliente.id, nome: cliente.nome })
    usarAgenda(a, c?.veiculo?.id)
    if (agendando) { setDia(a.data); setHora(a.horario); setInstaladorId(a.instaladorId) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido])

  // Volta o rascunho (o carro só dá pra achar depois que as listas carregam)
  useEffect(() => {
    const r = rascunho.current
    if (!open || !r) return
    if (r.pedido !== JSON.stringify(pedido)) { rascunho.current = null; return }
    if (r.veiculoId || r.agendaId || r.novo?.clienteId) {
      if (clientes.length === 0 || veiculos.length === 0) return
      if (r.agendaId && agendamentos.length === 0) return
    }
    rascunho.current = null
    setBusca(r.busca); setNovo(r.novo); setItens(r.itens)
    setEntregaState(r.entrega); setEntregaMexida(r.entregaMexida)
    setObservacoes(r.observacoes); setInstaladorId(r.instaladorId); setDia(r.dia); setHora(r.hora)
    if (r.veiculoId) setCarro(carroPorId(r.veiculoId, ordens, veiculos, clientes))
    if (r.agendaId) setAgenda(agendamentos.find(a => a.id === r.agendaId) ?? null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clientes, veiculos, agendamentos])

  useEffect(() => {
    if (!open || rascunho.current || salvando) return
    const r: Rascunho = {
      pedido: JSON.stringify(pedido), busca, veiculoId: carro?.veiculo?.id, novo, itens,
      entrega, entregaMexida, observacoes, instaladorId, agendaId: agenda?.id, dia, hora,
    }
    try { sessionStorage.setItem(chaveRascunho(), JSON.stringify(r)) } catch { /* segue só em memória */ }
  }, [open, pedido, busca, carro, novo, itens, entrega, entregaMexida, observacoes, instaladorId, agenda, dia, hora, salvando])

  // ── Dia e hora (agenda) ─────────────────────────────────────────
  /** Quem já está marcado em cada horário do dia escolhido (a agenda não aceita dois no mesmo). */
  const ocupados = useMemo(() => {
    const m = new Map<string, string>()
    if (!agendando || !dia) return m
    for (const a of agendamentos) {
      if (a.data !== dia || a.id === mudandoId) continue
      const st = getStatusEfetivo(a, ordens)
      if (st === 'concluido' || st === 'os_cancelada') continue
      m.set(a.horario, nomeCarro(veiculos.find(v => v.id === a.veiculoId)))
    }
    return m
  }, [agendando, dia, agendamentos, mudandoId, ordens, veiculos])

  // ── O que falta ─────────────────────────────────────────────────
  const carroNovo = novo ? novo.carro ?? (novo.carroTexto.trim() ? lerCarroDigitado(novo.carroTexto) : null) : null
  // Na agenda dá pra marcar sem saber o carro; ele é pedido quando chegar
  const carroOk   = !!carro || (!!novo && novo.nome.trim().length > 0 && (agendando || !!carroNovo))
  const semValor  = itens.length === 0 || itens.some(i => lerValor(i.valor) === null)
  const nomeModelo = modeloDoCarro(carro?.veiculo ?? carroNovo)
  const pagamentoOk = naoPagou || rec.forma !== ''

  const irReceber = () => { rec.iniciar(''); setNaoPagou(false); setJaFoi(true); setRecebendo(true) }
  /** Não pagou = o carro normalmente ainda está na loja. Continua dando pra mudar na chave. */
  const marcarNaoPagou = (v: boolean) => { setNaoPagou(v); setJaFoi(!v) }

  // ── Salvar ──────────────────────────────────────────────────────
  // Cliente → carro → OS/agendamento em sequência estrita e awaited: um referencia
  // o outro por FK composta (lojaId, id), e em paralelo a OS chegava antes do carro.
  /** Cadastra o que for novo. Null = falhou (o aviso já saiu). */
  const garantirCadastro = async (): Promise<{ clienteId: string; idVeiculo: string } | null> => {
    let clienteId = carro?.cliente?.id ?? novo?.clienteId ?? ''
    let idVeiculo = carro?.veiculo?.id ?? ''
    if (!clienteId && novo) {
      try {
        clienteId = await adicionarClienteSequencial({
          nome: novo.nome.trim(), telefone: novo.telefone.trim(), email: '', cpf: '',
          comoConheceu: 'Não informado', dataCadastro: todayLocal(), totalGasto: 0,
        })
        // Se o próximo passo falhar, tentar de novo não cadastra o cliente outra vez
        const criado = clienteId
        setNovo(n => n && { ...n, clienteId: criado })
      } catch {
        erroAoGravar('O cliente não foi salvo. Confira a internet e toque de novo.')
        return null
      }
    }
    if (!idVeiculo && carroNovo) {
      try {
        idVeiculo = await adicionarVeiculoSequencial({
          clienteId, marca: carroNovo.marca, modelo: carroNovo.modelo,
          // 0 = ano não informado (antes entrava o ano atual, que quase nunca era o do carro)
          ano: 0, cor: '', placa: limparPlaca(novo?.placa ?? ''),
        })
      } catch {
        erroAoGravar('O carro não foi salvo. Confira a internet e toque de novo.')
        return null
      }
    }
    return { clienteId, idVeiculo }
  }

  const salvar = async (fechamento?: Fechamento) => {
    if (salvando || !carroOk) return
    setSalvando(true)
    const cadastro = await garantirCadastro()
    if (!cadastro) { setSalvando(false); return }
    const { clienteId, idVeiculo } = cadastro

    const lista = itens
      .map(i => ({ s: servicos.find(x => x.id === i.servicoId), valor: lerValor(i.valor) ?? 0 }))
      .filter((x): x is { s: Servico; valor: number } => !!x.s)
    try {
      const numero = await adicionarOSSequencial({
        clienteId, veiculoId: idVeiculo,
        servicos: lista.map(x => ({ servicoId: x.s.id, nome: x.s.nome, preco: x.valor })),
        valorTotal: lista.reduce((s, x) => s + x.valor, 0),
        formaPagamento: '',
        instaladorId: instaladorId || agenda?.instaladorId || '',
        box: agenda?.box ?? 0,
        comissao: 0,
        observacoes: observacoes.trim(),
        // Com serviço o carro já entra em execução; sem serviço fica esperando completar
        status: lista.length > 0 ? 'em_andamento' : 'checkin',
        dataSaidaPrevista: lista.length > 0 ? entrega : undefined,
        ...(agenda ? { agendamentoId: agenda.id } : {}),
      })
      if (fechamento) { setPendente({ numero, fechamento }); return }
      toast.success(`${nomeModelo} na loja`, {
        description: lista.length > 0 ? lista.map(x => x.s.nome).join(' + ') : 'Falta escolher o serviço',
        action: usarChecklist ? { label: 'Checklist', onClick: () => abrirChecklist({ numero }) } : undefined,
        duration: usarChecklist ? 6000 : 3000,
      })
      onClose()
    } catch {
      erroAoGravar('A entrada não foi salva. Confira a internet e toque de novo.')
      setSalvando(false)
    }
  }

  const agendaOk = carroOk && dia !== '' && hora !== '' && !ocupados.has(hora)

  const salvarAgenda = async () => {
    if (salvando || !agendaOk) return
    setSalvando(true)
    const cadastro = await garantirCadastro()
    if (!cadastro) { setSalvando(false); return }
    const dados = {
      clienteId: cadastro.clienteId, veiculoId: cadastro.idVeiculo,
      servicoId: itens[0]?.servicoId ?? '', instaladorId,
      data: dia, horario: hora, valor: lerValor(itens[0]?.valor ?? '') ?? 0,
    }
    const atual = mudandoId ? agendamentos.find(a => a.id === mudandoId) : undefined
    if (atual) {
      const mudouHorario = atual.data !== dia || atual.horario !== hora
      editarAgendamento(atual.id, { ...dados, ...(mudouHorario ? { reagendamentos: (atual.reagendamentos ?? 0) + 1 } : {}) })
    } else {
      adicionarAgendamento({ ...dados, box: 1, duracao: 0, status: 'agendado' })
    }
    const cliente = carro?.cliente ?? clientes.find(c => c.id === cadastro.clienteId)
    const nome = cliente?.nome ?? novo?.nome ?? ''
    const modelo = carro?.veiculo || carroNovo ? nomeModelo : ''
    const link = linkConversa(cliente?.telefone ?? novo?.telefone, msgHorarioMarcado(nome, modelo, quandoPorExtenso(dia, hora), configuracoes.nomeLoja))
    toast.success(`${modelo || nome} ${atual ? 'mudou pra' : 'marcado pra'} ${quandoPorExtenso(dia, hora)}`, {
      action: link ? { label: 'Avisar cliente', onClick: () => { window.open(link, '_blank', 'noopener') } } : undefined,
      duration: link ? 7000 : 3500,
    })
    onClose()
  }

  const salvarPronto = () => salvar({
    pago: !naoPagou,
    forma: rec.forma,
    recebimento: rec.recebimento,
    entregar: jaFoi,
  })

  // adicionarOSSequencial devolve só o número: espera a OS aparecer na lista e
  // conclui com a mesma função de sempre (concluir_os_atomica).
  useEffect(() => {
    if (!pendente) return
    const os = ordens.find(o => o.numero === pendente.numero)
    if (!os) return
    setPendente(null)
    finalizar(os, pendente.fechamento)
    onClose()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendente, ordens])

  return {
    hoje, podeServico, podeValor, podeReceber,
    agendando, mudando: mudandoId !== null, dia, setDia, hora, setHora, ocupados, agendaOk, salvarAgenda, somarDias,
    busca, setBusca, recentes, achados,
    carro, escolherCarro, trocarCarro, outroCarroDoCliente, jaTinhaIdo,
    novo, setNovo, cadastrarNovo, jaCadastrado, usarCadastrado, carroNovo,
    servicos: ordenados, itens, tocarServico, setValor, precosDe, somando, setSomando, total,
    entrega, setEntrega, amanha: somarDias(hoje, 1),
    observacoes, setObservacoes,
    instaladores: instaladores.filter(i => i.ativo), instaladorId, setInstaladorId,
    agenda, soltarAgenda: () => setAgenda(null),
    carroOk, semValor, nomeModelo,
    recebendo, irReceber, voltar: () => setRecebendo(false),
    rec, naoPagou, marcarNaoPagou, jaFoi, setJaFoi, pagamentoOk,
    salvando, salvarEntrada: () => salvar(), salvarPronto,
  }
}
