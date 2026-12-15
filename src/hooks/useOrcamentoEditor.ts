import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useDraftState } from './useDraftState'
import { todayLocal } from '../lib/dateUtils'
import { calcularTotais, OPCOES_VALIDADE, type OrcamentoDocumento } from '../lib/orcamento'
import type { ItemOrcamento, Orcamento, TipoDesconto } from '../types'

export interface FormOrcamento {
  /** Cliente já cadastrado (vazio = pessoa nova, só nome e telefone). */
  clienteId: string
  clienteNome: string
  clienteTelefone: string
  /** Carro cadastrado do cliente (vazio = carro digitado abaixo). */
  veiculoId: string
  marca: string
  modelo: string
  ano: string
  cor: string
  placa: string
  itens: ItemOrcamento[]
  descontoTipo: TipoDesconto
  descontoValor: number
  condicoesPagamento: string
  prazoExecucao: string
  validadeDias: number
  observacoes: string
}

/** O que o orçamento salvo vira no formulário (pra editar). */
export type DadosOrcamento = Omit<Orcamento, 'id' | 'numero' | 'status' | 'osNumero'>

const VAZIO: FormOrcamento = {
  clienteId: '', clienteNome: '', clienteTelefone: '',
  veiculoId: '', marca: '', modelo: '', ano: '', cor: '', placa: '',
  itens: [],
  descontoTipo: 'valor', descontoValor: 0,
  condicoesPagamento: '', prazoExecucao: '', validadeDias: 7, observacoes: '',
}

const chavePadrao = () => `wrapos_orcamento_padrao_${sessionStorage.getItem('wrapos_perfil_ativo') ?? ''}`

/** Prazo, pagamento e validade do último orçamento salvo: o lojista quase sempre repete. */
function lerPadrao(): Partial<FormOrcamento> {
  try {
    const salvo = JSON.parse(localStorage.getItem(chavePadrao()) ?? '{}')
    return {
      condicoesPagamento: typeof salvo.condicoesPagamento === 'string' ? salvo.condicoesPagamento : '',
      prazoExecucao:      typeof salvo.prazoExecucao === 'string' ? salvo.prazoExecucao : '',
      validadeDias:       OPCOES_VALIDADE.includes(salvo.validadeDias) ? salvo.validadeDias : 7,
    }
  } catch {
    return {}
  }
}

function gravarPadrao(f: FormOrcamento) {
  try {
    localStorage.setItem(chavePadrao(), JSON.stringify({
      condicoesPagamento: f.condicoesPagamento, prazoExecucao: f.prazoExecucao, validadeDias: f.validadeDias,
    }))
  } catch { /* storage bloqueado: só não lembra */ }
}

/**
 * Formulário de orçamento (novo ou editando). Monta o rascunho que a prévia
 * desenha ao vivo e, ao salvar, devolve os dados prontos pra gravar.
 */
export function useOrcamentoEditor() {
  const { clientes, veiculos, servicos, adicionarServico } = useApp()
  const [form, setForm, limparRascunho] = useDraftState<FormOrcamento>('wrapos_draft_orcamento_form', VAZIO)
  /** Data de emissão do orçamento sendo editado (novo = hoje). */
  const [dataCriacao, setDataCriacao] = useDraftState('wrapos_draft_orcamento_data', todayLocal())
  const [buscaAberta, setBuscaAberta] = useState(false)
  const [novoServico, setNovoServico] = useState('')
  const [servicoPendente, setServicoPendente] = useState<string | null>(null)

  const set = <K extends keyof FormOrcamento>(campo: K, valor: FormOrcamento[K]) =>
    setForm(f => ({ ...f, [campo]: valor }))

  const iniciarNovo = () => {
    setForm({ ...VAZIO, ...lerPadrao() })
    setDataCriacao(todayLocal())
    setNovoServico('')
  }

  const iniciarEdicao = (o: Orcamento) => {
    setForm({
      clienteId: o.clienteId ?? '', clienteNome: o.clienteNome, clienteTelefone: o.clienteTelefone ?? '',
      veiculoId: o.veiculoId ?? '',
      marca: o.veiculo?.marca ?? '', modelo: o.veiculo?.modelo ?? '', ano: o.veiculo?.ano ? String(o.veiculo.ano) : '',
      cor: o.veiculo?.cor ?? '', placa: o.veiculo?.placa ?? '',
      itens: o.itens.map(i => ({ ...i })),
      descontoTipo: o.descontoTipo, descontoValor: o.descontoValor,
      condicoesPagamento: o.condicoesPagamento ?? '', prazoExecucao: o.prazoExecucao ?? '',
      validadeDias: o.validadeDias, observacoes: o.observacoes ?? '',
    })
    setDataCriacao(o.dataCriacao)
    setNovoServico('')
  }

  const descartar = () => { limparRascunho(); setForm(VAZIO) }

  // ── Cliente ──────────────────────────────────────────────────
  const sugestoes = useMemo(() => {
    const q = form.clienteNome.trim().toLowerCase()
    if (!q || form.clienteId) return []
    const dig = q.replace(/\D/g, '')
    return clientes
      .filter(c => (c.status ?? 'ativo') === 'ativo')
      .filter(c => c.nome.toLowerCase().includes(q) || (dig.length >= 4 && c.telefone.replace(/\D/g, '').includes(dig)))
      .slice(0, 6)
  }, [clientes, form.clienteNome, form.clienteId])

  const escolherCliente = (id: string) => {
    const c = clientes.find(x => x.id === id)
    if (!c) return
    const carros = veiculos.filter(v => v.clienteId === id)
    const unico = carros.length === 1 ? carros[0] : undefined
    setForm(f => ({
      ...f, clienteId: c.id, clienteNome: c.nome, clienteTelefone: c.telefone,
      veiculoId: unico?.id ?? '',
      marca: unico?.marca ?? '', modelo: unico?.modelo ?? '', ano: unico?.ano ? String(unico.ano) : '',
      cor: unico?.cor ?? '', placa: unico?.placa ?? '',
    }))
    setBuscaAberta(false)
  }

  /** Digitar no nome solta o cliente cadastrado: vira pessoa nova. */
  const digitarNome = (nome: string) => {
    setForm(f => f.clienteId
      ? { ...f, clienteNome: nome, clienteId: '', clienteTelefone: '', veiculoId: '', marca: '', modelo: '', ano: '', cor: '', placa: '' }
      : { ...f, clienteNome: nome })
    setBuscaAberta(true)
  }

  const carrosDoCliente = form.clienteId ? veiculos.filter(v => v.clienteId === form.clienteId) : []

  const escolherCarro = (id: string) => {
    const v = veiculos.find(x => x.id === id)
    setForm(f => v
      ? { ...f, veiculoId: v.id, marca: v.marca, modelo: v.modelo, ano: v.ano ? String(v.ano) : '', cor: v.cor, placa: v.placa }
      : { ...f, veiculoId: '', marca: '', modelo: '', ano: '', cor: '', placa: '' })
  }

  // ── Serviços ─────────────────────────────────────────────────
  const temServico = (id: string) => form.itens.some(i => i.servicoId === id)

  const alternarServico = (id: string) => {
    const s = servicos.find(x => x.id === id)
    if (!s) return
    setForm(f => ({
      ...f,
      itens: f.itens.some(i => i.servicoId === id)
        ? f.itens.filter(i => i.servicoId !== id)
        : [...f.itens, { servicoId: s.id, nome: s.nome, valor: s.preco ?? 0, detalhe: '' }],
    }))
  }

  const editarItem = (indice: number, patch: Partial<ItemOrcamento>) =>
    setForm(f => ({ ...f, itens: f.itens.map((i, n) => (n === indice ? { ...i, ...patch } : i)) }))

  const removerItem = (indice: number) =>
    setForm(f => ({ ...f, itens: f.itens.filter((_, n) => n !== indice) }))

  /**
   * Serviço que a loja ainda não tem: entra no cadastro de serviços (pra
   * poder virar OS depois) e já fica marcado aqui assim que aparece na lista.
   */
  const adicionarServicoNovo = () => {
    const nome = novoServico.trim()
    if (!nome) return
    const existente = servicos.find(s => s.nome.trim().toLowerCase() === nome.toLowerCase())
    if (existente) {
      if (!temServico(existente.id)) alternarServico(existente.id)
    } else {
      adicionarServico({ nome })
      setServicoPendente(nome.toLowerCase())
    }
    setNovoServico('')
  }

  useEffect(() => {
    if (!servicoPendente) return
    const s = servicos.find(x => x.nome.trim().toLowerCase() === servicoPendente)
    if (!s) return
    setServicoPendente(null)
    if (!form.itens.some(i => i.servicoId === s.id)) {
      setForm(f => ({ ...f, itens: [...f.itens, { servicoId: s.id, nome: s.nome, valor: s.preco ?? 0, detalhe: '' }] }))
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [servicos, servicoPendente])

  // ── Prazo e pagamento: atalhos ───────────────────────────────
  /** Liga/desliga uma linha pronta no texto de condições de pagamento. */
  const alternarPagamento = (texto: string) => {
    setForm(f => {
      const linhas = f.condicoesPagamento.split('\n').map(l => l.trim()).filter(Boolean)
      const tem = linhas.includes(texto)
      return { ...f, condicoesPagamento: (tem ? linhas.filter(l => l !== texto) : [...linhas, texto]).join('\n') }
    })
  }
  const pagamentoTem = (texto: string) => form.condicoesPagamento.split('\n').map(l => l.trim()).includes(texto)

  // ── Totais e prévia ──────────────────────────────────────────
  const totais = calcularTotais(form.itens, form.descontoTipo, form.descontoValor)

  const veiculoForm = form.marca.trim() || form.modelo.trim()
    ? {
        marca: form.marca.trim(), modelo: form.modelo.trim(),
        ano: Number(form.ano) > 1900 ? Number(form.ano) : undefined,
        cor: form.cor.trim() || undefined, placa: form.placa.trim() || undefined,
      }
    : undefined

  const previa: OrcamentoDocumento = {
    clienteNome: form.clienteNome, clienteTelefone: form.clienteTelefone,
    veiculo: veiculoForm,
    itens: form.itens,
    descontoTipo: form.descontoTipo, descontoValor: form.descontoValor,
    condicoesPagamento: form.condicoesPagamento, prazoExecucao: form.prazoExecucao,
    validadeDias: form.validadeDias, observacoes: form.observacoes,
    dataCriacao,
  }

  /** Confere o formulário e devolve o que gravar (ou null, já avisando o que falta). */
  const validar = (): DadosOrcamento | null => {
    if (!form.clienteNome.trim())           { toast.error('Informe o nome do cliente.'); return null }
    if (form.itens.length === 0)            { toast.error('Escolha pelo menos um serviço.'); return null }
    if (!form.itens.some(i => i.valor > 0)) { toast.error('Informe o valor de pelo menos um serviço.'); return null }

    gravarPadrao(form)
    return {
      clienteId: form.clienteId || undefined,
      veiculoId: form.veiculoId || undefined,
      clienteNome: form.clienteNome.trim(),
      clienteTelefone: form.clienteTelefone.trim() || undefined,
      veiculo: veiculoForm,
      itens: form.itens.map(i => ({ ...i, nome: i.nome.trim(), valor: Number(i.valor) || 0, detalhe: i.detalhe?.trim() || undefined })),
      descontoTipo: form.descontoTipo,
      descontoValor: Math.max(Number(form.descontoValor) || 0, 0),
      valorTotal: totais.total,
      condicoesPagamento: form.condicoesPagamento.trim() || undefined,
      prazoExecucao: form.prazoExecucao.trim() || undefined,
      validadeDias: form.validadeDias,
      observacoes: form.observacoes.trim() || undefined,
      dataCriacao,
    }
  }

  return {
    form, set, iniciarNovo, iniciarEdicao, descartar,
    // cliente e carro
    sugestoes, buscaAberta, setBuscaAberta, escolherCliente, digitarNome,
    carrosDoCliente, escolherCarro,
    // serviços
    servicos, temServico, alternarServico, editarItem, removerItem,
    novoServico, setNovoServico, adicionarServicoNovo,
    // atalhos
    alternarPagamento, pagamentoTem,
    // resultado
    totais, previa, validar,
  }
}
