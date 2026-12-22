import { useMemo, useState } from 'react'
import { usePersistedViewState, umDe } from './usePersistedViewState'
import { useHoje } from './useHoje'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { haQuantoTempo, isoLocal, somarDias, todayLocal } from '../lib/dateUtils'
import { lerValor, reaisCurto, reaisInteiro } from '../lib/dinheiro'
import { casa } from '../lib/busca'
import { CATEGORIAS, categoriasPorUso, nomeCategoria } from '../lib/categorias'
import { CATEGORIA_TAXA_MAQUININHA } from '../lib/maquininha'
import { modeloDoCarro, nomeCarro } from '../lib/carro'
import { linkConversa, msgFaltaPagar } from '../lib/whatsapp'
import { buildCsv, formatCsvValor, slugifyForFilename, downloadCsv } from '../lib/csvExport'
import type { LancamentoFinanceiro } from '../types'

const fmtDate = (iso: string) => {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

const fmtDataCompleta = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export const FORMAS_PAGAMENTO: { valor: string; label: string }[] = [
  { valor: 'PIX',               label: 'PIX'              },
  { valor: 'Dinheiro',          label: 'Dinheiro'         },
  { valor: 'Cartão de Débito',  label: 'Débito'           },
  { valor: 'Cartão de Crédito', label: 'Crédito'          },
  { valor: 'Boleto',            label: 'Boleto'           },
  { valor: 'Transferência',     label: 'Transferência'    },
  { valor: 'Débito automático', label: 'Débito automático' },
]

type Tipo = LancamentoFinanceiro['tipo']
export type FiltroCaixa = 'tudo' | Tipo

export interface LancForm {
  tipo: Tipo
  categoria: string
  descricao: string
  /** Texto digitado ("160", "1.600,50"). */
  valor: string
  data: string
  formaPagamento: string
}

export interface KpiFinanceiro {
  label:    string
  value:    number
  valueStr: string
  /** Linha pequena embaixo do número. */
  detalhe:  string
  tom?:     'ok' | 'danger'
  /** Tocar no cartão mostra só esses lançamentos. */
  filtro?:  Tipo
}

export interface LancamentoEnriquecido extends LancamentoFinanceiro {
  valorFormatado: string
  /** Nome do cliente quando o lançamento veio de uma OS; senão, a descrição inteira. */
  titulo:         string
  /** "OS 62 · hoje · PIX" */
  detalhe:        string
}

export interface OSPendente {
  id:             string
  numero:         number
  clienteNome:    string
  carro:          string
  valor:          number
  valorFormatado: string
  /** Há quanto tempo o serviço ficou pronto. */
  quando:         string
  /** Conversa com o lembrete já escrito (null = cliente sem telefone). */
  lembrar:        string | null
}

// Formato gerado pelo AppContext ao concluir/receber uma OS: "OS #62 — Fulano" ou "OS #62 — Fulano (pagamento)"
const DESCRICAO_DE_OS = /^OS #(\d+) — (.+?)(?: \(pagamento\))?$/

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

export function useFinanceiro() {
  const { lancamentos, ordens, clientes, veiculos, configuracoes, adicionarLancamento, deletarLancamento } = useApp()
  const hoje = useHoje()

  // ── Mês ────────────────────────────────────────────────────────
  const meses = useMemo(() => {
    const [ano, mes] = hoje.split('-').map(Number)
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(ano, mes - 1 - i, 1, 12)
      return {
        value: isoLocal(d).slice(0, 7),
        label: d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase()),
      }
    })
  }, [hoje])
  // Preferências de visualização (persistem na sessão ao trocar de tela).
  // Mês salvo que saiu da janela dos últimos 6 cai de volta no mês atual.
  const [mesSel, setMesSel] = usePersistedViewState(
    'financeiro', 'mesSel', meses[0].value, umDe(...meses.map(m => m.value)),
  )
  const [aba, setAba] = usePersistedViewState<'lancamentos' | 'relatorios'>(
    'financeiro', 'aba', 'lancamentos', umDe('lancamentos', 'relatorios'),
  )
  const [kpisOcultos, setKpisOcultos] = usePersistedViewState(
    'financeiro', 'kpisOcultos', false, v => typeof v === 'boolean',
  )
  const [filtro, setFiltro] = useState<FiltroCaixa>('tudo')
  const [busca, setBusca]   = useState('')

  // ── Números do mês ─────────────────────────────────────────────
  const lancMes  = lancamentos.filter(l => l.data.startsWith(mesSel))
  const entradas = lancMes.filter(l => l.tipo === 'entrada')
  const saidas   = lancMes.filter(l => l.tipo === 'saida')
  const entrou   = entradas.reduce((s, l) => s + l.valor, 0)
  const saiu     = saidas.reduce((s, l) => s + l.valor, 0)
  const sobrou   = entrou - saiu
  // Parte das saídas que foi taxa da maquininha (lançada sozinha ao receber OS no cartão)
  const taxas    = saidas.filter(l => l.categoria === CATEGORIA_TAXA_MAQUININHA).reduce((s, l) => s + l.valor, 0)

  const osConcluidas = ordens.filter(o => o.status === 'concluido' && o.dataFinalizacao?.startsWith(mesSel))
  const ticketMedio  = osConcluidas.length > 0
    ? osConcluidas.reduce((s, o) => s + o.valorTotal, 0) / osConcluidas.length
    : 0

  const kpisFinanceiro: KpiFinanceiro[] = [
    { label: 'Entrou',       value: entrou,      valueStr: reaisInteiro(entrou),      tom: 'ok',     filtro: 'entrada',
      detalhe: plural(entradas.length, 'recebimento', 'recebimentos') },
    { label: 'Saiu',         value: saiu,        valueStr: reaisInteiro(saiu),        tom: 'danger', filtro: 'saida',
      detalhe: taxas > 0 ? `${reaisInteiro(taxas)} de taxa da maquininha` : plural(saidas.length, 'despesa', 'despesas') },
    { label: 'Sobrou',       value: sobrou,      valueStr: reaisInteiro(sobrou),      detalhe: 'entrou menos saiu' },
    { label: 'Ticket médio', value: ticketMedio, valueStr: reaisInteiro(ticketMedio), detalhe: plural(osConcluidas.length, 'OS concluída', 'OS concluídas') },
  ]

  /** Pra onde foi o dinheiro do mês, da maior pra menor. */
  const saidasPorCategoria = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of lancamentos) {
      if (l.tipo === 'saida' && l.data.startsWith(mesSel)) m.set(l.categoria, (m.get(l.categoria) ?? 0) + l.valor)
    }
    const lista = [...m.entries()].map(([c, valor]) => ({ nome: nomeCategoria(c), valor })).sort((a, b) => b.valor - a.valor)
    return lista.map(x => ({ ...x, valorStr: reaisInteiro(x.valor), pct: (x.valor / (lista[0]?.valor || 1)) * 100 }))
  }, [lancamentos, mesSel])

  // ── Lista ──────────────────────────────────────────────────────
  const ontem = somarDias(hoje, -1)
  const lancOrdenados: LancamentoEnriquecido[] = lancMes
    .map(l => {
      const os     = l.descricao.match(DESCRICAO_DE_OS)
      const quando = l.data === hoje ? 'hoje' : l.data === ontem ? 'ontem' : fmtDate(l.data)
      return {
        ...l,
        numeroOS:       os ? Number(os[1]) : 0,
        valorFormatado: `${l.tipo === 'entrada' ? '+' : '−'}${reaisCurto(l.valor)}`,
        titulo:         os ? os[2] : l.descricao || nomeCategoria(l.categoria),
        detalhe:        [os ? `OS ${os[1]}` : nomeCategoria(l.categoria), quando, l.formaPagamento].filter(Boolean).join(' · '),
      }
    })
    // Mais novo primeiro; no mesmo dia, a OS de número maior
    .sort((a, b) => b.data.localeCompare(a.data) || b.numeroOS - a.numeroOS)

  const totais: Record<FiltroCaixa, number> = { tudo: lancMes.length, entrada: entradas.length, saida: saidas.length }
  const lista = lancOrdenados.filter(l =>
    (filtro === 'tudo' || l.tipo === filtro)
    && (!busca.trim() || casa(busca, l.titulo, l.detalhe, l.descricao, String(l.valor))))

  // ── A receber ──────────────────────────────────────────────────
  const pendentes = ordens.filter(o => o.status === 'concluido' && o.statusPagamento === 'a_receber')
  const aReceber  = pendentes.reduce((s, o) => s + o.valorTotal, 0)
  /** Quem deve há mais tempo primeiro. */
  const ordensPendentes: OSPendente[] = pendentes
    .map(o => ({ o, desde: o.dataFinalizacao ?? o.dataCriacao }))
    .sort((a, b) => a.desde.localeCompare(b.desde))
    .map(({ o, desde }) => {
      const cliente = clientes.find(c => c.id === o.clienteId)
      const veiculo = veiculos.find(v => v.id === o.veiculoId)
      return {
        id: o.id, numero: o.numero,
        clienteNome:    cliente?.nome ?? 'Cliente desconhecido',
        carro:          nomeCarro(veiculo),
        valor:          o.valorTotal,
        valorFormatado: reaisCurto(o.valorTotal),
        quando:         haQuantoTempo(desde, hoje),
        lembrar:        cliente
          ? linkConversa(cliente.telefone, msgFaltaPagar(cliente.nome, modeloDoCarro(veiculo), reaisCurto(o.valorTotal), configuracoes.nomeLoja))
          : null,
      }
    })

  // Sempre pergunta como o cliente pagou (e as parcelas, se a loja configurou a maquininha):
  // confirmando direto, o lançamento saía com a forma em branco.
  const [recebendoId, setRecebendoId] = useState<string | null>(null)
  const recebendoOS = recebendoId ? ordens.find(o => o.id === recebendoId) ?? null : null

  // ── Planilha ───────────────────────────────────────────────────
  const exportarCsv = () => {
    const headers = ['Data', 'Tipo', 'Categoria', 'Descrição', 'Forma de pagamento', 'Valor']
    const rows = lancOrdenados.map(l => [
      fmtDataCompleta(l.data),
      l.tipo === 'entrada' ? 'Entrada' : 'Saída',
      nomeCategoria(l.categoria),
      l.descricao,
      l.formaPagamento,
      formatCsvValor(l.valor),
    ])
    const csv = buildCsv(headers, rows)
    const loja = slugifyForFilename(configuracoes.nomeLoja || 'loja')
    downloadCsv(`financeiro_${loja}_${mesSel}.csv`, csv)
    toast.success('Planilha baixada')
  }

  const deletarLancamentoById = (id: string) => {
    const l = lancamentos.find(x => x.id === id)
    deletarLancamento(id)
    // Lançado na mão dá pra devolver igual; o de uma OS some de vez (volta recebendo de novo)
    toast.success('Lançamento excluído', l && !l.osId ? {
      action: {
        label: 'Desfazer',
        onClick: () => adicionarLancamento({
          tipo: l.tipo, categoria: l.categoria, descricao: l.descricao, valor: l.valor, data: l.data, formaPagamento: l.formaPagamento,
        }),
      },
      duration: 6000,
    } : undefined)
  }

  // ── Lançar na mão ──────────────────────────────────────────────
  // Quase tudo que se lança na mão é despesa: recebimento de OS entra sozinho
  const formVazio = (tipo: Tipo): LancForm => ({
    tipo, categoria: categoriasPorUso(tipo, lancamentos)[0], descricao: '', valor: '', data: todayLocal(), formaPagamento: 'PIX',
  })
  const [form, setForm] = useState<LancForm>(() => formVazio('saida'))
  const abrirForm = (tipo: Tipo) => setForm(formVazio(tipo))
  /** Trocar entrada/saída no meio não perde o que já foi digitado. */
  const setTipo = (tipo: Tipo) => setForm(f => ({ ...f, tipo, categoria: CATEGORIAS[tipo].includes(f.categoria) ? f.categoria : categoriasPorUso(tipo, lancamentos)[0] }))

  const valorForm = lerValor(form.valor) ?? 0
  const salvarLancamento = (): boolean => {
    if (valorForm <= 0) { toast.error('Falta o valor.'); return false }
    const nome = nomeCategoria(form.categoria)
    adicionarLancamento({
      tipo:           form.tipo,
      categoria:      form.categoria,
      descricao:      form.descricao.trim() || nome,
      valor:          valorForm,
      data:           form.data,
      formaPagamento: form.formaPagamento,
    })
    toast.success(`${form.tipo === 'entrada' ? 'Entrada' : 'Saída'} de ${reaisCurto(valorForm)} lançada`, {
      description: form.descricao.trim() || nome, duration: 3000,
    })
    // Lançou em outro mês: a lista vai junto, senão parece que não salvou
    const mes = form.data.slice(0, 7)
    if (mes !== mesSel && meses.some(m => m.value === mes)) setMesSel(mes)
    return true
  }

  return {
    hoje, ontem,
    meses, mesSel, setMesSel,
    aba, setAba,
    kpisOcultos, setKpisOcultos,
    kpisFinanceiro, saidasPorCategoria,
    filtro, setFiltro, busca, setBusca, totais, lista,
    aReceber, aReceberStr: reaisInteiro(aReceber),
    ordensPendentes, recebendoOS,
    confirmarRecebimentoOS: setRecebendoId, fecharRecebimento: () => setRecebendoId(null),
    exportarCsv, deletarLancamentoById,
    form, setForm, abrirForm, setTipo, valorForm, salvarLancamento,
    categorias: categoriasPorUso(form.tipo, lancamentos),
  }
}
