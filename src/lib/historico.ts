import { resumoMarcas, type DadosChecklist } from './checklist'
import { formatarQtd, formatarQtdUnidade } from './estoqueFormato'
import { isoLocal } from './dateUtils'
import { reaisCheio } from './dinheiro'
import { GRUPOS_PERMISSOES, type Permissao } from './permissoes'

/**
 * Histórico (log) — migration 029. O banco grava sozinho, por gatilhos, um
 * código (`acao`) + os dados da mudança; aqui vira a frase que aparece na tela.
 * Funções puras. Quem não pode "Ver preços e valores" recebe as frases sem
 * dinheiro (o banco ainda guarda o valor; esconder é só na tela).
 */

export type TipoHistorico = 'os' | 'dinheiro' | 'orcamento' | 'cliente' | 'estoque' | 'acesso'

export interface EventoHistorico {
  id:         number
  criadoEm:   string
  usuarioId:  string | null
  quem:       string
  tipo:       TipoHistorico
  acao:       string
  alvoTipo:   string | null
  alvoId:     string | null
  alvoRotulo: string | null
  detalhe:    string | null
  dados:      Record<string, unknown>
  grave:      boolean
}

/** Frase principal e, quando é troca de um valor por outro, o antes → depois. */
export interface LinhaHistorico {
  texto:   string
  antes?:  string
  depois?: string
}

export const TIPOS_HISTORICO: { id: TipoHistorico | 'tudo'; nome: string }[] = [
  { id: 'tudo',      nome: 'Tudo' },
  { id: 'os',        nome: 'OS' },
  { id: 'dinheiro',  nome: 'Dinheiro' },
  { id: 'orcamento', nome: 'Orçamentos' },
  { id: 'cliente',   nome: 'Clientes' },
  { id: 'estoque',   nome: 'Estoque' },
  { id: 'acesso',    nome: 'Acessos' },
]

const ETAPA: Record<string, string> = {
  checkin:              'Chegou',
  aguardando_aprovacao: 'Aguardando aprovação',
  aguardando_material:  'Aguardando material',
  em_andamento:         'Em execução',
  concluido:            'Concluída',
  cancelado:            'Cancelada',
}

const NOME_PERMISSAO: Record<string, string> = Object.fromEntries(
  GRUPOS_PERMISSOES.flatMap(g => g.itens.map(i => [i.chave, i.nome])),
)

const txt = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' ? v : Number(v) || 0)
const lista = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : [])

export const moeda = (v: unknown) => reaisCheio(num(v))

/** '2026-12-19T18:00:00' (hora local, sem fuso) → '19/12 às 18:00' ou '19/12'. */
export function dataCurta(v: unknown): string {
  const s = txt(v)
  if (!s) return 'sem data'
  const [d, h] = s.split('T')
  const [, m, dia] = d.split('-')
  const hora = h?.slice(0, 5)
  return hora && hora !== '00:00' ? `${dia}/${m} às ${hora}` : `${dia}/${m}`
}

const qtd = (n: unknown, unidade: unknown) =>
  txt(unidade) ? formatarQtdUnidade(num(n), txt(unidade)) : formatarQtd(num(n))

const juntar = (nomes: string[]) =>
  nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`

// ── Serviços da OS ───────────────────────────────────────────────────
interface ItemServico { servicoId?: string; nome?: string; preco?: number }

function linhaServicos(d: Record<string, unknown>, verValores: boolean): LinhaHistorico {
  const chave = (s: ItemServico) => s.servicoId || s.nome || ''
  const antes = lista<ItemServico>(d.antes)
  const depois = lista<ItemServico>(d.depois)
  const mapaAntes = new Map(antes.map(s => [chave(s), s]))
  const mapaDepois = new Map(depois.map(s => [chave(s), s]))

  const novos = depois.filter(s => !mapaAntes.has(chave(s)))
  const tirados = antes.filter(s => !mapaDepois.has(chave(s)))
  const mudados = depois.filter(s => {
    const a = mapaAntes.get(chave(s))
    return a && num(a.preco) !== num(s.preco)
  })

  if (novos.length === 0 && tirados.length === 0 && mudados.length === 1) {
    const s = mudados[0]
    return verValores
      ? { texto: `Mudou o valor de ${s.nome ?? 'serviço'}`, antes: moeda(mapaAntes.get(chave(s))?.preco), depois: moeda(s.preco) }
      : { texto: `Mudou o valor de ${s.nome ?? 'serviço'}` }
  }

  const partes: string[] = []
  if (novos.length) {
    partes.push(`Adicionou ${juntar(novos.map(s => verValores ? `${s.nome} (${moeda(s.preco)})` : s.nome ?? 'serviço'))}`)
  }
  if (tirados.length) partes.push(`Tirou ${juntar(tirados.map(s => s.nome ?? 'serviço'))}`)
  if (mudados.length) partes.push(`Mudou o valor de ${juntar(mudados.map(s => s.nome ?? 'serviço'))}`)

  if (partes.length === 0) {
    return verValores
      ? { texto: 'Mudou o valor total', antes: moeda(d.totalAntes), depois: moeda(d.totalDepois) }
      : { texto: 'Mudou o valor total' }
  }
  return { texto: partes.join(' · ') }
}

// ── Material usado na OS ─────────────────────────────────────────────
interface ItemMaterial { produto?: string; unidade?: string; antes?: number; depois?: number }

function linhaMaterial(d: Record<string, unknown>): LinhaHistorico {
  const itens = lista<ItemMaterial>(d.itens)
  if (itens.length === 1) {
    const i = itens[0]
    const nome = i.produto ?? 'material'
    if (num(i.antes) === 0) return { texto: `Registrou material: ${qtd(i.depois, i.unidade)} de ${nome}` }
    if (num(i.depois) === 0) return { texto: `Tirou o material ${nome}` }
    return { texto: `Mudou o material ${nome}`, antes: qtd(i.antes, i.unidade), depois: qtd(i.depois, i.unidade) }
  }
  const novos = itens.filter(i => num(i.antes) === 0).map(i => `${qtd(i.depois, i.unidade)} de ${i.produto}`)
  const outros = itens.filter(i => num(i.antes) !== 0).map(i => i.produto ?? 'material')
  const partes: string[] = []
  if (novos.length) partes.push(`Registrou material: ${juntar(novos)}`)
  if (outros.length) partes.push(`Mudou o material ${juntar(outros)}`)
  return { texto: partes.join(' · ') || 'Mudou o material' }
}

// ── Checklist de entrada ─────────────────────────────────────────────
function linhaChecklist(d: Record<string, unknown>): LinhaHistorico {
  const ler = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Partial<DadosChecklist>
  const [a, b] = [ler(d.antes), ler(d.depois)]
  const resumo = (x: Partial<DadosChecklist>) => resumoMarcas({ marcas: lista(x.marcas), itens: [], noPapel: x.noPapel === true }).toLowerCase()
  if (resumo(a) !== resumo(b)) return { texto: 'Mudou o checklist de entrada', antes: resumo(a), depois: resumo(b) }
  const campos: [keyof DadosChecklist, string][] = [
    ['marcas', 'marcas'], ['combustivel', 'combustível'], ['km', 'km'], ['fotos', 'fotos do carro'], ['itens', 'o que ficou no carro'], ['outros', 'outros objetos'], ['observacao', 'observação'],
  ]
  const mudou = campos.filter(([c]) => JSON.stringify(a[c]) !== JSON.stringify(b[c])).map(([, nome]) => nome)
  return { texto: `Mudou o checklist de entrada${mudou.length ? `: ${juntar(mudou)}` : ''}` }
}

// ── Acessos ──────────────────────────────────────────────────────────
function linhaPermissoes(d: Record<string, unknown>, pessoa: string): LinhaHistorico {
  const antes = lista<Permissao>(d.antes)
  const depois = lista<Permissao>(d.depois)
  const nomes = (ps: Permissao[]) => juntar(ps.map(p => `"${NOME_PERMISSAO[p] ?? p}"`))
  const ligou = depois.filter(p => !antes.includes(p))
  const tirou = antes.filter(p => !depois.includes(p))
  const partes: string[] = []
  if (ligou.length) partes.push(`Liberou ${nomes(ligou)} pra ${pessoa}`)
  if (tirou.length) partes.push(`Tirou ${nomes(tirou)} de ${pessoa}`)
  return { texto: partes.join(' · ') || `Mudou o acesso de ${pessoa}` }
}

/** A frase de um evento. `verValores` = pode ver dinheiro. */
export function descreverEvento(e: EventoHistorico, verValores: boolean): LinhaHistorico {
  const d = e.dados ?? {}
  const rotulo = e.alvoRotulo ?? ''
  const comValor = (frase: string, valor: unknown) => (verValores ? `${frase} · ${moeda(valor)}` : frase)

  switch (e.acao) {
    // OS
    case 'os_criada':      return { texto: 'Criou a OS' }
    case 'os_checkin':     return { texto: 'Deu entrada no carro' }
    case 'os_etapa':       return { texto: 'Mudou a etapa', antes: ETAPA[txt(d.antes)] ?? txt(d.antes), depois: ETAPA[txt(d.depois)] ?? txt(d.depois) }
    case 'os_concluida':   return { texto: 'Concluiu a OS' }
    case 'os_cancelada':   return { texto: 'Cancelou a OS' }
    case 'os_reaberta':    return { texto: 'Reabriu a OS', antes: ETAPA[txt(d.antes)] ?? txt(d.antes), depois: ETAPA[txt(d.depois)] ?? txt(d.depois) }
    case 'os_servicos':    return linhaServicos(d, verValores)
    case 'os_material':    return linhaMaterial(d)
    case 'os_entrega':
      return d.antes == null
        ? { texto: `Definiu a entrega prevista: ${dataCurta(d.depois)}` }
        : { texto: 'Mudou a entrega prevista', antes: dataCurta(d.antes), depois: dataCurta(d.depois) }
    case 'os_responsavel': return { texto: 'Mudou o responsável', antes: txt(d.antes) || 'ninguém', depois: txt(d.depois) || 'ninguém' }
    case 'os_entregue':    return { texto: 'Entregou o carro ao cliente' }
    case 'os_excluida':    return { texto: comValor('Excluiu a OS', d.valor) }
    case 'checklist_feito':
      return { texto: d.noPapel === true ? 'Fez o checklist de entrada no papel'
        : `Fez o checklist de entrada · ${num(d.marcas) === 0 ? 'sem marcas' : num(d.marcas) === 1 ? '1 marca' : `${num(d.marcas)} marcas`}` }
    case 'checklist_alterado': return linhaChecklist(d)
    case 'checklist_excluido': return { texto: 'Excluiu o checklist de entrada' }

    // Dinheiro
    case 'recebimento':
      return { texto: verValores
        ? `Recebeu ${moeda(d.valor)}${txt(d.forma) ? ` · ${txt(d.forma)}` : ''}`
        : `Recebeu o pagamento${txt(d.forma) ? ` · ${txt(d.forma)}` : ''}` }
    case 'lancamento_criado':
      return { texto: comValor(`${txt(d.tipo) === 'entrada' ? 'Lançou entrada' : 'Lançou despesa'}: ${txt(d.descricao) || txt(d.categoria)}`, d.valor) }
    case 'lancamento_editado':
      return verValores
        ? { texto: `Mudou o lançamento ${txt(d.descricao)}`, antes: moeda(d.antes), depois: moeda(d.depois) }
        : { texto: `Mudou o lançamento ${txt(d.descricao)}` }
    case 'lancamento_excluido':
      return { texto: comValor(`Apagou o lançamento ${txt(d.descricao)}`, d.valor) }

    // Orçamentos
    case 'orcamento_criado':   return { texto: comValor(`Fez o orçamento pra ${txt(d.cliente)}`, d.valor) }
    case 'orcamento_aprovado': return { texto: d.osNumero ? `Cliente aprovou, virou a OS #${num(d.osNumero)}` : 'Cliente aprovou o orçamento' }
    case 'orcamento_recusado': return { texto: 'Marcou o orçamento como recusado' }
    case 'orcamento_reaberto': return { texto: 'Voltou o orçamento pra pendente' }
    case 'orcamento_valor':
      return verValores
        ? { texto: 'Mudou o valor do orçamento', antes: moeda(d.antes), depois: moeda(d.depois) }
        : { texto: 'Mudou o valor do orçamento' }
    case 'orcamento_excluido': return { texto: comValor(`Excluiu o orçamento de ${txt(d.cliente)}`, d.valor) }

    // Cadastros
    case 'cliente_criado':   return { texto: `Cadastrou o cliente ${txt(d.nome)}` }
    case 'cliente_excluido': return { texto: `Excluiu o cliente ${txt(d.nome)}` }
    case 'produto_criado':   return { texto: `Cadastrou o produto ${txt(d.nome)}` }
    case 'produto_excluido': return { texto: `Excluiu o produto ${txt(d.nome)}` }

    // Estoque
    case 'estoque_entrada':
    case 'estoque_saida':
    case 'estoque_ajuste': {
      const verbo = e.acao === 'estoque_entrada' ? 'Deu entrada no estoque' : e.acao === 'estoque_saida' ? 'Deu baixa no estoque' : 'Ajustou o estoque'
      const motivo = txt(d.motivo).trim()
      return {
        texto: `${verbo}: ${rotulo}${motivo ? ` · "${motivo}"` : ''}`,
        antes: qtd(d.antes, d.unidade),
        depois: qtd(d.depois, d.unidade),
      }
    }

    // Acessos
    case 'acesso_entrou':     return { texto: 'Entrou na loja pelo convite' }
    case 'acesso_permissoes': return linhaPermissoes(d, rotulo)
    case 'acesso_tirado':     return { texto: `Tirou o acesso de ${rotulo}` }
    case 'acesso_devolvido':  return { texto: `Devolveu o acesso de ${rotulo}` }
    case 'convite_criado':    return { texto: `Convidou ${rotulo}` }
    case 'convite_cancelado': return { texto: `Cancelou o convite de ${rotulo}` }

    default: return { texto: e.acao }
  }
}

// ── Datas (sempre no fuso do aparelho) ────────────────────────────────
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** 'YYYY-MM-DD' local de um timestamp. */
export const diaLocal = (iso: string) => isoLocal(new Date(iso))
export const horaLocal = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })

function diasAtras(dia: string, hoje: string) {
  const [a1, m1, d1] = dia.split('-').map(Number)
  const [a2, m2, d2] = hoje.split('-').map(Number)
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86400000)
}

/** Cabeçalho do dia: "Hoje · quarta, 16 de dezembro". */
export function tituloDoDia(dia: string, hoje: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  const data = new Date(a, m - 1, d)
  const extenso = `${DIAS[data.getDay()]}, ${d} de ${MESES[m - 1]}${a !== Number(hoje.slice(0, 4)) ? ` de ${a}` : ''}`
  const atras = diasAtras(dia, hoje)
  if (atras === 0) return `Hoje · ${extenso}`
  if (atras === 1) return `Ontem · ${extenso}`
  return extenso.charAt(0).toUpperCase() + extenso.slice(1)
}

/** "Hoje às 14:31", "Ontem às 09:40", "14/12 às 17:20". */
export function quandoCurto(iso: string, hoje: string): string {
  const dia = diaLocal(iso)
  const atras = diasAtras(dia, hoje)
  const rotulo = atras === 0 ? 'Hoje' : atras === 1 ? 'Ontem' : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`
  return `${rotulo} às ${horaLocal(iso)}`
}
