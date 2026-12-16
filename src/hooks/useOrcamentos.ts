import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useDraftState } from './useDraftState'
import { usePersistedViewState, umDe } from './usePersistedViewState'
import { useOrcamentosSupabase } from './useOrcamentosSupabase'
import { useOrcamentoEditor } from './useOrcamentoEditor'
import { usePdfOrcamento } from './usePdfOrcamento'
import { useLogoRecortado } from './useLogoRecortado'
import { todayLocal } from '../lib/dateUtils'
import {
  descricaoVeiculo, diasParaVencer, documentoDe, montarOrcamentoParaOS, nomeArquivoOrcamento, numeroOrcamento,
  statusEfetivo, type DadosLojaDocumento, type StatusOrcamentoEfetivo,
} from '../lib/orcamento'
import { corDaLoja } from '../utils/colors'
import { precoNoCartao } from '../lib/maquininha'
import type { Orcamento } from '../types'

export type FiltroOrcamento = 'todos' | StatusOrcamentoEfetivo

export interface OrcamentoNaLista extends Orcamento {
  efetivo: StatusOrcamentoEfetivo
  /** Dias até vencer (só faz sentido pra pendente). */
  dias: number
}

/** Tela de Orçamentos: lista, formulário, documento aberto e passagem pra OS. */
export function useOrcamentos() {
  const lojaId = sessionStorage.getItem('wrapos_perfil_ativo') ?? '_'
  const { orcamentos, carregando, criar, editar, remover } = useOrcamentosSupabase(lojaId)
  const {
    configuracoes, ordens, clientes, veiculos, servicos,
    adicionarClienteSequencial, adicionarVeiculoSequencial,
  } = useApp()
  const editor = useOrcamentoEditor()
  const navigate = useNavigate()
  const location = useLocation()
  const hoje = todayLocal()

  // ── Lista ────────────────────────────────────────────────────
  const [filtro, setFiltro] = usePersistedViewState<FiltroOrcamento>(
    'orcamentos', 'filtro', 'todos', umDe('todos', 'pendente', 'vencido', 'aprovado', 'recusado'),
  )
  const [busca, setBusca] = usePersistedViewState('orcamentos', 'busca', '', v => typeof v === 'string')

  const todos: OrcamentoNaLista[] = useMemo(
    () => orcamentos
      .map(o => ({ ...o, efetivo: statusEfetivo(o, hoje), dias: diasParaVencer(o, hoje) }))
      .sort((a, b) => b.numero - a.numero),
    [orcamentos, hoje],
  )

  const contagem = useMemo(() => {
    const c: Record<FiltroOrcamento, number> = { todos: todos.length, pendente: 0, vencido: 0, aprovado: 0, recusado: 0 }
    todos.forEach(o => { c[o.efetivo] += 1 })
    return c
  }, [todos])

  const valorAguardando = todos.filter(o => o.efetivo === 'pendente').reduce((s, o) => s + o.valorTotal, 0)

  /** Aprovados entre os que já tiveram resposta (aprovado, recusado ou vencido) — só com 3 ou mais. */
  const decididos = contagem.aprovado + contagem.recusado + contagem.vencido
  const taxaAprovacao = decididos >= 3 ? Math.round((contagem.aprovado / decididos) * 100) : null

  const lista = todos.filter(o => {
    if (filtro !== 'todos' && o.efetivo !== filtro) return false
    const q = busca.trim().toLowerCase()
    if (!q) return true
    return o.clienteNome.toLowerCase().includes(q)
      || numeroOrcamento(o.numero).includes(q) || String(o.numero) === q
      || descricaoVeiculo(o.veiculo).toLowerCase().includes(q)
      || (o.veiculo?.placa ?? '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(q.replace(/[^a-z0-9]/g, '') || '§')
      || o.itens.some(i => i.nome.toLowerCase().includes(q))
  })

  // ── Formulário ───────────────────────────────────────────────
  /** 'novo', o id do orçamento sendo editado, ou null (fechado). */
  const [editorAberto, setEditorAberto] = useDraftState<string | null>('wrapos_draft_orcamento_aberto', null)
  const [salvando, setSalvando] = useState(false)

  const editando = editorAberto && editorAberto !== 'novo' ? todos.find(o => o.id === editorAberto) : undefined

  const abrirNovo = () => { editor.iniciarNovo(); setEditorAberto('novo') }
  const abrirEdicao = (o: Orcamento) => { editor.iniciarEdicao(o); setEditorAberto(o.id) }
  const fecharEditor = () => { editor.descartar(); setEditorAberto(null) }

  // ── Documento aberto ─────────────────────────────────────────
  const [abertoId, setAbertoId] = useDraftState<string | null>('wrapos_draft_orcamento_detalhe', null)
  const aberto = todos.find(o => o.id === abertoId) ?? null

  const salvar = async () => {
    const dados = editor.validar()
    if (!dados || salvando) return
    setSalvando(true)
    try {
      if (editorAberto === 'novo') {
        const novo = await criar({ ...dados, status: 'pendente' })
        toast.success(`Orçamento nº ${numeroOrcamento(novo.numero)} criado!`)
        setAbertoId(novo.id)
      } else if (editorAberto) {
        editar(editorAberto, dados)
        toast.success('Orçamento atualizado.')
        setAbertoId(editorAberto)
      }
      editor.descartar()
      setEditorAberto(null)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível salvar o orçamento.')
    } finally {
      setSalvando(false)
    }
  }

  // Atalho "+" da barra do celular: abre o formulário direto
  useEffect(() => {
    const state = location.state as { novoOrcamento?: boolean } | null
    if (!state?.novoOrcamento) return
    abrirNovo()
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])

  // ── Dados da loja pro documento ──────────────────────────────
  const logo = useLogoRecortado(configuracoes.logo || undefined)
  const loja: DadosLojaDocumento = {
    nome: configuracoes.nomeLoja,
    cnpj: configuracoes.cnpj, endereco: configuracoes.endereco, cidade: configuracoes.cidade,
    telefone: configuracoes.telefone, email: configuracoes.email, logo,
  }
  const cor = corDaLoja(configuracoes.corPrimaria)
  /** Preço no cartão (só quando a loja repassa a taxa da maquininha). */
  const cartaoDe = (total: number) => precoNoCartao(total, configuracoes.maquininha)

  // PDF do orçamento aberto (refeito se o orçamento ou os dados da loja mudarem)
  const docAberto = aberto ? documentoDe(aberto) : null
  const cartaoAberto = aberto ? cartaoDe(aberto.valorTotal) : null
  const chavePdf = docAberto ? JSON.stringify([docAberto, loja, cor, cartaoAberto]) : null
  const pdf = usePdfOrcamento(
    chavePdf,
    aberto ? nomeArquivoOrcamento(aberto, loja.nome) : 'Orcamento.pdf',
    aberto ? `Orçamento nº ${numeroOrcamento(aberto.numero)}` : 'Orçamento',
  )

  // ── Respostas do cliente ─────────────────────────────────────
  const marcarRecusado = (o: Orcamento) => { editar(o.id, { status: 'recusado' }); toast('Orçamento marcado como recusado.') }
  const marcarAprovado = (o: Orcamento) => { editar(o.id, { status: 'aprovado' }); toast.success('Orçamento aprovado!') }
  const voltarParaAguardando = (o: Orcamento) => { editar(o.id, { status: 'pendente', osNumero: undefined }); toast('Orçamento aguardando resposta de novo.') }

  const excluir = (o: Orcamento) => {
    remover(o.id)
    if (abertoId === o.id) setAbertoId(null)
    toast('Orçamento excluído.')
  }

  /** Faz outro orçamento a partir deste (mesmos serviços e condições, data de hoje). */
  const duplicar = (o: Orcamento) => {
    editor.iniciarEdicao({ ...o, dataCriacao: hoje })
    setAbertoId(null)
    setEditorAberto('novo')
  }

  // ── Virar OS ─────────────────────────────────────────────────
  const [abrindoOS, setAbrindoOS] = useState(false)

  /**
   * Cliente aprovou: abre a Nova OS preenchida. Quem ainda não é cliente é
   * cadastrado antes (mesmo telefone de alguém já cadastrado = usa esse
   * cadastro), e o orçamento fica ligado ao cliente e ao carro.
   */
  const abrirOS = async (o: Orcamento) => {
    if (abrindoOS) return
    setAbrindoOS(true)
    try {
      let clienteId = o.clienteId && clientes.some(c => c.id === o.clienteId) ? o.clienteId : ''
      let veiculoId = o.veiculoId && veiculos.some(v => v.id === o.veiculoId) ? o.veiculoId : ''

      if (!clienteId) {
        const tel = (o.clienteTelefone ?? '').replace(/\D/g, '')
        const mesmoTelefone = tel.length >= 8 ? clientes.find(c => c.telefone.replace(/\D/g, '') === tel) : undefined
        clienteId = mesmoTelefone?.id ?? await adicionarClienteSequencial({
          nome: o.clienteNome, telefone: o.clienteTelefone ?? '', email: '', cpf: '',
          comoConheceu: 'Orçamento', dataCadastro: hoje, totalGasto: 0,
        })
        if (!mesmoTelefone) toast.success(`${o.clienteNome} cadastrado como cliente.`)
      }

      if (!veiculoId && o.veiculo && (o.veiculo.marca || o.veiculo.modelo)) {
        const placa = (o.veiculo.placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
        const mesmoCarro = veiculos.find(v => v.clienteId === clienteId && placa && v.placa.toUpperCase().replace(/[^A-Z0-9]/g, '') === placa)
        veiculoId = mesmoCarro?.id ?? await adicionarVeiculoSequencial({
          clienteId,
          marca: o.veiculo.marca, modelo: o.veiculo.modelo,
          ano: o.veiculo.ano ?? new Date().getFullYear(),
          cor: o.veiculo.cor ?? '',
          placa: placa.length === 7 ? `${placa.slice(0, 3)}-${placa.slice(3)}` : (o.veiculo.placa ?? ''),
        })
      }

      if (clienteId !== o.clienteId || (veiculoId || undefined) !== o.veiculoId) {
        editar(o.id, { clienteId, veiculoId: veiculoId || undefined })
      }

      const { dados, faltando } = montarOrcamentoParaOS(o, clienteId, veiculoId || undefined, servicos)
      if (faltando.length) toast.warning(`Fora do cadastro de serviços, não foi pra OS: ${faltando.join(', ')}.`)
      setAbertoId(null)
      navigate('/ordens', { state: { novaOS: true, doOrcamento: dados } })
    } catch {
      toast.error('Não foi possível cadastrar o cliente pra abrir a OS. Tente de novo.')
    } finally {
      setAbrindoOS(false)
    }
  }

  /** OS que nasceu deste orçamento (pelo número). */
  const osDoOrcamento = (o: Orcamento) => (o.osNumero ? ordens.find(x => x.numero === o.osNumero) : undefined)

  const verOS = (o: Orcamento) => {
    const os = osDoOrcamento(o)
    if (!os) { toast.error('Essa OS não existe mais.'); return }
    setAbertoId(null)
    navigate('/ordens', { state: { openOSId: os.id } })
  }

  return {
    carregando,
    // lista
    lista, contagem, filtro, setFiltro, busca, setBusca, valorAguardando, taxaAprovacao,
    // formulário
    editor, editorAberto, editando, abrirNovo, abrirEdicao, fecharEditor, salvar, salvando,
    // documento
    aberto, docAberto, setAbertoId, loja, cor, pdf, cartaoDe, cartaoAberto,
    // respostas
    marcarAprovado, marcarRecusado, voltarParaAguardando, excluir, duplicar,
    abrirOS, abrindoOS, osDoOrcamento, verOS,
  }
}
