import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { usePersistedViewState, umDe } from './usePersistedViewState'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { useHoje } from './useHoje'
import { useIsMobile } from './useBreakpoint'
import { lerValor, reaisInteiro } from '../lib/dinheiro'
import type { Instalador, Meta } from '../types'

const ESPECIALIDADES = ['Lavagem', 'Polimento', 'Vitrificação', 'PPF', 'Envelopamento', 'Insulfilm', 'Chrome Delete']

const iniciais = (nome: string) =>
  nome.split(' ').map(n => n[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()

export type AbaEquipe = 'equipe' | 'metas' | 'acessos' | 'atividade'

interface PessoaForm { nome: string; especialidades: string[]; comissao: string; ativo: boolean }

export interface Pessoa extends Instalador {
  iniciais:    string
  /** Serviços concluídos no mês com ela como responsável. */
  feitos:      number
  faturado:    number
  faturadoStr: string
}

type CampoMeta = 'faturamento' | 'numeroOS' | 'ticketMedio' | 'novosClientes'

export interface MetaCard {
  campo:    CampoMeta
  titulo:   string
  atual:    string
  meta:     string
  /** Sem meta definida = null: não mostra barra nem %. */
  pct:      number | null
  falta:    string
}

export const CAMPOS_META: { campo: CampoMeta; titulo: string; dinheiro: boolean }[] = [
  { campo: 'faturamento',   titulo: 'Faturamento',     dinheiro: true  },
  { campo: 'numeroOS',      titulo: 'OS concluídas',   dinheiro: false },
  { campo: 'ticketMedio',   titulo: 'Ticket médio',    dinheiro: true  },
  { campo: 'novosClientes', titulo: 'Clientes novos',  dinheiro: false },
]

export function useEquipe() {
  const {
    instaladores, ordens, clientes, meta, configuracoes,
    adicionarInstalador, editarInstalador, deletarInstalador, atualizarMeta,
  } = useApp()
  const hoje = useHoje()
  const mesAtual = hoje.slice(0, 7)
  const [ano, mes, dia] = hoje.split('-').map(Number)
  const mesNome = new Date(ano, mes - 1, 1).toLocaleDateString('pt-BR', { month: 'long' })
  const diasRestantes = new Date(ano, mes, 0).getDate() - dia

  // ── Aba interna (persiste na sessão ao trocar de tela) ────────────
  const [abaSalva, setAba] = usePersistedViewState<AbaEquipe>(
    'equipe', 'aba', 'equipe', umDe('equipe', 'metas', 'acessos', 'atividade'),
  )
  // Atalho dos cartões do Início ("Meta do mês" → metas)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const state = location.state as { aba?: 'equipe' | 'metas' } | null
    if (!state?.aba) return
    setAba(state.aba)
    navigate(location.pathname, { replace: true })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key])
  // Atividade da loja (histórico): só o dono e só no computador
  const { dono } = usePerfil()
  const isMobile = useIsMobile()
  const mostrarAtividade = dono && !isMobile
  const abas = (['equipe', 'metas', 'acessos', 'atividade'] as const).filter(t => t !== 'atividade' || mostrarAtividade)
  const aba = abaSalva === 'atividade' && !mostrarAtividade ? 'equipe' : abaSalva

  // ── Pessoas ───────────────────────────────────────────────────────
  // A mesma conta da meta: serviço concluído no mês (antes a lista contava OS
  // abertas e o ranking contava concluídas, e os números não batiam).
  const concluidasMes = ordens.filter(o => o.status === 'concluido' && o.dataFinalizacao?.startsWith(mesAtual))

  const pessoas: Pessoa[] = instaladores
    .map(i => {
      const dele = concluidasMes.filter(o => o.instaladorId === i.id)
      const faturado = dele.reduce((s, o) => s + o.valorTotal, 0)
      return { ...i, iniciais: iniciais(i.nome), feitos: dele.length, faturado, faturadoStr: reaisInteiro(faturado) }
    })
    .sort((a, b) => Number(b.ativo) - Number(a.ativo) || b.faturado - a.faturado || a.nome.localeCompare(b.nome))
  /** Serviços do mês sem ninguém marcado: explica por que a soma não bate com o faturamento. */
  const semResponsavel = concluidasMes.filter(o => !instaladores.some(i => i.id === o.instaladorId)).length

  const formVazio = (): PessoaForm => ({
    nome: '', especialidades: [], comissao: configuracoes.comissaoPadrao > 0 ? String(configuracoes.comissaoPadrao).replace('.', ',') : '', ativo: true,
  })
  const [form, setForm] = useState<PessoaForm>(formVazio)
  const [editandoId, setEditandoId] = useState<string | null>(null)

  const prepararNovo = () => { setForm(formVazio()); setEditandoId(null) }
  const prepararEditar = (p: Instalador) => {
    setForm({
      nome: p.nome, especialidades: [...p.especialidades], ativo: p.ativo,
      comissao: p.comissaoPadrao > 0 ? String(p.comissaoPadrao).replace('.', ',') : '',
    })
    setEditandoId(p.id)
  }
  const alternarEspecialidade = (e: string) =>
    setForm(f => ({ ...f, especialidades: f.especialidades.includes(e) ? f.especialidades.filter(x => x !== e) : [...f.especialidades, e] }))

  const salvarPessoa = (): boolean => {
    const nome = form.nome.trim()
    if (!nome) { toast.error('Falta o nome.'); return false }
    const dados = { nome, especialidades: form.especialidades, comissaoPadrao: Math.min(100, lerValor(form.comissao) ?? 0), ativo: form.ativo }
    if (editandoId) editarInstalador(editandoId, dados)
    else adicionarInstalador(dados)
    toast.success(editandoId ? `${nome}: dados salvos` : `${nome} entrou na equipe`, { duration: 2500 })
    return true
  }

  const excluirPessoa = () => {
    if (!editandoId) return
    deletarInstalador(editandoId)
    toast.success('Pessoa excluída', { duration: 2500 })
  }
  /** Saiu da loja mas tem serviço no histórico: melhor desativar do que apagar o nome das OS. */
  const servicosDoEditando = editandoId ? ordens.filter(o => o.instaladorId === editandoId && o.status !== 'cancelado').length : 0

  // ── Metas ─────────────────────────────────────────────────────────
  const faturamento = concluidasMes.reduce((s, o) => s + o.valorTotal, 0)
  const atuais: Record<CampoMeta, number> = {
    faturamento,
    numeroOS:      concluidasMes.length,
    ticketMedio:   concluidasMes.length > 0 ? faturamento / concluidasMes.length : 0,
    novosClientes: clientes.filter(c => c.dataCadastro.startsWith(mesAtual)).length,
  }
  const metaCards: MetaCard[] = CAMPOS_META.map(({ campo, titulo, dinheiro }) => {
    const alvo = meta[campo], tem = atuais[campo]
    const texto = (v: number) => (dinheiro ? reaisInteiro(v) : String(Math.round(v)))
    const faltam = alvo - tem
    return {
      campo, titulo, atual: texto(tem), meta: texto(alvo),
      pct:   alvo > 0 ? Math.round((tem / alvo) * 100) : null,
      falta: alvo <= 0 ? '' : faltam <= 0 ? 'Meta batida!' : `Faltam ${texto(faltam)}`,
    }
  })

  const metaParaForm = (m: Meta): Record<CampoMeta, string> => ({
    faturamento: m.faturamento ? String(m.faturamento) : '', numeroOS: m.numeroOS ? String(m.numeroOS) : '',
    ticketMedio: m.ticketMedio ? String(m.ticketMedio) : '', novosClientes: m.novosClientes ? String(m.novosClientes) : '',
  })
  const [metaForm, setMetaForm] = useState(() => metaParaForm(meta))
  const resetMetaForm = () => setMetaForm(metaParaForm(meta))
  const salvarMeta = () => {
    const n = (c: CampoMeta) => lerValor(metaForm[c]) ?? 0
    atualizarMeta({
      faturamento: n('faturamento'), numeroOS: Math.round(n('numeroOS')), ticketMedio: n('ticketMedio'), novosClientes: Math.round(n('novosClientes')),
    })
    toast.success('Metas salvas', { duration: 2500 })
  }

  return {
    aba, setAba, abas, mesNome, diasRestantes,
    pessoas, semResponsavel,
    especialidades: [...ESPECIALIDADES, ...form.especialidades.filter(e => !ESPECIALIDADES.includes(e))],
    form, setForm, editando: editandoId !== null, servicosDoEditando,
    prepararNovo, prepararEditar, alternarEspecialidade, salvarPessoa, excluirPessoa,
    metaCards, metaForm, setMetaForm, resetMetaForm, salvarMeta,
  }
}
