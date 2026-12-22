import { useMemo } from 'react'
import { isoLocal } from '../lib/dateUtils'
import { usePersistedViewState, umDe } from './usePersistedViewState'
import { useHoje } from './useHoje'
import { useApp } from '../context/AppContext'
import { semAcento } from '../lib/busca'
import { nomeCategoria } from '../lib/categorias'
import { reaisInteiro } from '../lib/dinheiro'
import { dentro, intervalo, PERIODO_LABEL, type Periodo } from '../lib/periodo'
import { ultimaVisita, valeChamar } from '../lib/visitas'
import type { ItemBarra } from '../components/ListaBarras'

export interface NumeroRelatorio {
  label:    string
  valor:    string
  negativo: boolean
  /** "▲ 12% a mais que em novembro até o dia 22"; ausente = não tem com o que comparar. */
  comparacao?: { pct: number; bom: boolean }
  detalhe?: string
}

export interface MesDoGrafico { chave: string; mes: string; nome: string; entrou: number; saiu: number }

export interface ClienteTop { id: string; nome: string; detalhe: string; valorStr: string }

const vezes = (n: number) => `${n} ${n === 1 ? 'vez' : 'vezes'}`
const soma = (l: { valor: number }[]) => l.reduce((s, x) => s + x.valor, 0)
/** Ranking com a barra em relação ao primeiro. */
const barras = (l: { nome: string; valor: number; detalhe?: string }[]): ItemBarra[] => {
  const ordenada = [...l].sort((a, b) => b.valor - a.valor)
  const maior = ordenada[0]?.valor || 1
  return ordenada.map(x => ({ nome: x.nome, detalhe: x.detalhe, valorStr: reaisInteiro(x.valor), pct: (x.valor / maior) * 100 }))
}

const dataCompleta = (iso: string) => iso.split('-').reverse().join('/')

const DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']

export function useRelatorios() {
  const { lancamentos, ordens, instaladores, clientes, agendamentos, configuracoes } = useApp()
  const hoje = useHoje()
  const [periodo, setPeriodo] = usePersistedViewState<Periodo>(
    'relatorios', 'periodo', 'mes', umDe(...Object.keys(PERIODO_LABEL)),
  )
  const { de, ate, antesDe, antesAte, antes } = useMemo(() => intervalo(periodo, hoje), [periodo, hoje])

  const concluidas = useMemo(() => ordens.filter(o => o.status === 'concluido'), [ordens])
  const feitas = useMemo(() => concluidas.filter(o => dentro(o.dataFinalizacao, de, ate)), [concluidas, de, ate])

  // ── Dinheiro ────────────────────────────────────────────────────
  const numeros = useMemo((): NumeroRelatorio[] => {
    const no = (tipo: 'entrada' | 'saida', a: string, b: string) => soma(lancamentos.filter(l => l.tipo === tipo && dentro(l.data, a, b)))
    const entrou = no('entrada', de, ate), saiu = no('saida', de, ate)
    const entrouAntes = no('entrada', antesDe, antesAte), saiuAntes = no('saida', antesDe, antesAte)
    const comparar = (agora: number, antes_: number, subirEBom: boolean) => {
      if (antes_ <= 0) return undefined
      const pct = Math.round(((agora - antes_) / antes_) * 100)
      return { pct, bom: pct === 0 || (pct > 0) === subirEBom }
    }
    const antesFeitas = concluidas.filter(o => dentro(o.dataFinalizacao, antesDe, antesAte)).length
    const media = feitas.length > 0 ? feitas.reduce((s, o) => s + o.valorTotal, 0) / feitas.length : 0
    return [
      { label: 'Entrou', valor: reaisInteiro(entrou), negativo: false, comparacao: comparar(entrou, entrouAntes, true) },
      { label: 'Saiu',   valor: reaisInteiro(saiu),   negativo: false, comparacao: comparar(saiu, saiuAntes, false) },
      { label: 'Sobrou', valor: reaisInteiro(entrou - saiu), negativo: entrou < saiu, detalhe: 'entrou menos saiu' },
      { label: 'Serviços feitos', valor: String(feitas.length), negativo: false, comparacao: comparar(feitas.length, antesFeitas, true),
        detalhe: feitas.length > 0 ? `média de ${reaisInteiro(media)}` : undefined },
    ]
  }, [lancamentos, concluidas, feitas, de, ate, antesDe, antesAte])

  /** Os últimos 6 meses, sempre (não muda com o período escolhido). */
  const meses = useMemo((): MesDoGrafico[] => {
    const [ano, mes] = hoje.split('-').map(Number)
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(ano, mes - 6 + i, 1, 12)
      const chave = isoLocal(d).slice(0, 7)
      const doMes = lancamentos.filter(l => l.data.startsWith(chave))
      return {
        chave,
        mes:    d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '').replace(/^./, c => c.toUpperCase()),
        nome:   d.toLocaleDateString('pt-BR', { month: 'long' }).replace(/^./, c => c.toUpperCase()),
        entrou: soma(doMes.filter(l => l.tipo === 'entrada')),
        saiu:   soma(doMes.filter(l => l.tipo === 'saida')),
      }
    })
  }, [lancamentos, hoje])

  const despesas = useMemo(() => {
    const m = new Map<string, number>()
    for (const l of lancamentos) if (l.tipo === 'saida' && dentro(l.data, de, ate)) m.set(l.categoria, (m.get(l.categoria) ?? 0) + l.valor)
    return barras([...m.entries()].map(([c, valor]) => ({ nome: nomeCategoria(c), valor })))
  }, [lancamentos, de, ate])

  // ── Serviços ────────────────────────────────────────────────────
  const servicos = useMemo(() => {
    const m = new Map<string, { nome: string; valor: number; n: number }>()
    for (const o of feitas) for (const i of o.servicos) {
      const chave = semAcento(i.nome)
      const e = m.get(chave) ?? { nome: i.nome, valor: 0, n: 0 }
      e.valor += i.preco; e.n++
      m.set(chave, e)
    }
    return barras([...m.values()].map(s => ({
      nome: s.nome, valor: s.valor, detalhe: s.n === 1 ? '1 vez' : `${vezes(s.n)} · média ${reaisInteiro(s.valor / s.n)}`,
    })))
  }, [feitas])

  // ── Clientes ────────────────────────────────────────────────────
  const dosClientes = useMemo(() => {
    const visitas = new Map<string, number>()
    const primeira = new Map<string, string>()
    for (const o of concluidas) {
      visitas.set(o.clienteId, (visitas.get(o.clienteId) ?? 0) + 1)
      const d = o.dataFinalizacao ?? o.dataCriacao
      if (!primeira.has(o.clienteId) || d < primeira.get(o.clienteId)!) primeira.set(o.clienteId, d)
    }
    const vieram = new Set(feitas.map(o => o.clienteId))
    const novos = [...vieram].filter(id => primeira.get(id)! >= de).length

    const gasto = new Map<string, { valor: number; n: number }>()
    for (const o of feitas) {
      const e = gasto.get(o.clienteId) ?? { valor: 0, n: 0 }
      e.valor += o.valorTotal; e.n++
      gasto.set(o.clienteId, e)
    }
    const top: ClienteTop[] = [...gasto.entries()]
      .sort((a, b) => b[1].valor - a[1].valor)
      .slice(0, 5)
      .map(([id, g]) => ({ id, nome: clientes.find(c => c.id === id)?.nome ?? 'Cliente', detalhe: vezes(g.n), valorStr: reaisInteiro(g.valor) }))

    // Volta = veio 2 vezes ou mais, entre todos que já fizeram algum serviço (não muda com o período)
    const jaVieram = visitas.size
    const voltam = [...visitas.values()].filter(n => n >= 2).length
    return {
      vieram: vieram.size, novos, deVolta: vieram.size - novos, top,
      jaVieram, voltam, pctVolta: jaVieram > 0 ? Math.round((voltam / jaVieram) * 100) : 0,
    }
  }, [concluidas, feitas, clientes, de])

  const praChamar = useMemo(
    () => clientes.filter(c => valeChamar(c, ultimaVisita(ordens, c.id), ordens, agendamentos, hoje)).length,
    [clientes, ordens, agendamentos, hoje],
  )

  // ── Dias da semana (quando o carro chega) ───────────────────────
  const semana = useMemo(() => {
    const n = [0, 0, 0, 0, 0, 0, 0]
    for (const o of ordens) {
      if (o.status === 'cancelado' || !dentro(o.dataCriacao, de, ate)) continue
      n[(new Date(o.dataCriacao + 'T12:00:00').getDay() + 6) % 7]++
    }
    const maior = Math.max(...n)
    const total = n.reduce((s, x) => s + x, 0)
    const cheios = DIAS.filter((_, i) => n[i] === maior)
    return {
      total,
      dias: DIAS.map((nome, i) => ({ nome, curto: nome.slice(0, 3), n: n[i], pct: maior ? (n[i] / maior) * 100 : 0, cheio: n[i] === maior && maior > 0 })),
      // Com pouco carro, "dia mais cheio" é acaso
      resumo: total >= 8 && cheios.length === 1 ? `${cheios[0]} é o dia mais cheio` : '',
    }
  }, [ordens, de, ate])

  // ── Equipe ──────────────────────────────────────────────────────
  const equipe = useMemo(() => barras(
    instaladores
      .map(i => {
        const dele = feitas.filter(o => o.instaladorId === i.id)
        return { nome: i.nome, n: dele.length, valor: dele.reduce((s, o) => s + o.valorTotal, 0) }
      })
      .filter(x => x.n > 0)
      .map(x => ({ nome: x.nome, valor: x.valor, detalhe: `${x.n} ${x.n === 1 ? 'serviço' : 'serviços'}` })),
  ), [instaladores, feitas])

  return {
    periodo, setPeriodo, antes,
    nomeLoja: configuracoes.nomeLoja,
    deAte: `${dataCompleta(de)} a ${dataCompleta(ate)}`,
    numeros, meses, despesas, servicos, ...dosClientes, praChamar, semana, equipe,
  }
}
