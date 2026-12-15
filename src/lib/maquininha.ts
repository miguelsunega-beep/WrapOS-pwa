import type { TaxasMaquininha } from '../types'

/**
 * Contas da taxa da maquininha (dez/2026). Funções puras, usadas no
 * recebimento da OS, no Financeiro, em Configurações e no orçamento.
 *
 * Regra única (padrão de sistema de gestão): entra no Financeiro o que o
 * cliente pagou e sai, separada, a taxa da maquininha. Quando a loja repassa,
 * o cliente paga a mais exatamente o que a taxa leva, e o que sobra é o valor
 * da OS.
 */

export const TAXAS_VAZIAS: TaxasMaquininha = {
  repassar: false, pix: 0, debito: 0, creditoVista: 0, parcelado: {}, parcelasMax: 12,
}

export const PARCELAS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]

const centavos = (v: number) => Math.round(v * 100) / 100
/** Arredonda pra cima no centavo (preço com repasse nunca fica 1 centavo abaixo). */
const centavosAcima = (v: number) => Math.ceil(Math.round(v * 10000) / 100) / 100

/** A loja preencheu alguma taxa de cartão? (Pix sozinho não conta.) */
export function maquininhaConfigurada(t?: TaxasMaquininha): t is TaxasMaquininha {
  if (!t) return false
  return t.debito > 0 || t.creditoVista > 0 || Object.values(t.parcelado ?? {}).some(v => v > 0)
}

export type TipoRecebimento = 'dinheiro' | 'pix' | 'debito' | 'credito'

/** Liga a forma de pagamento do app (lista FORMAS_PAGAMENTO) ao tipo de taxa. */
export function tipoDaForma(forma: string): TipoRecebimento {
  const f = forma.toLowerCase()
  if (f.includes('débito') || f.includes('debito')) return 'debito'
  if (f.includes('crédito') || f.includes('credito') || f.includes('parcelado')) return 'credito'
  if (f.includes('pix')) return 'pix'
  return 'dinheiro'
}

/** Taxa em % pra essa forma e número de parcelas (0 = sem taxa ou não preenchida). */
export function percentualTaxa(t: TaxasMaquininha | undefined, forma: string, parcelas: number): number {
  if (!t) return 0
  switch (tipoDaForma(forma)) {
    case 'pix':    return t.pix || 0
    case 'debito': return t.debito || 0
    case 'credito':
      return parcelas <= 1 ? (t.creditoVista || 0) : (t.parcelado?.[String(parcelas)] || 0)
    default:       return 0
  }
}

export interface RecebimentoCalculado {
  /** O que o cliente pagou (com o acréscimo, se a loja repassou a taxa). */
  valorCobrado: number
  parcelas: number
  /** % da taxa aplicada (0 = sem taxa). */
  percentual: number
  /** Taxa em R$ que a maquininha fica. */
  taxa: number
  /** O que cai na conta. */
  liquido: number
  /** A taxa foi repassada ao cliente nesta venda. */
  repassado: boolean
  /** Valor de cada parcela no cartão. */
  valorParcela: number
  /** "Crédito 10x", "Débito", "Pix"... (vai na descrição do lançamento da taxa). */
  rotulo: string
}

export function rotuloForma(forma: string, parcelas: number): string {
  switch (tipoDaForma(forma)) {
    case 'pix':    return 'Pix'
    case 'debito': return 'Débito'
    case 'credito': return parcelas <= 1 ? 'Crédito à vista' : `Crédito ${parcelas}x`
    default:       return forma || 'Dinheiro'
  }
}

/**
 * Quanto cobrar, quanto a maquininha leva e quanto sobra.
 * Repassando: cobrado = valor ÷ (1 − taxa), pra que cobrado − taxa = valor.
 */
export function calcularRecebimento(
  valor: number, forma: string, parcelas: number, t: TaxasMaquininha | undefined, repassar: boolean,
): RecebimentoCalculado {
  const tipo = tipoDaForma(forma)
  const nParcelas = tipo === 'credito' ? Math.max(1, Math.round(parcelas) || 1) : 1
  const percentual = percentualTaxa(t, forma, nParcelas)
  const repassado = repassar && percentual > 0 && percentual < 100
  const valorCobrado = repassado ? centavosAcima(valor / (1 - percentual / 100)) : centavos(valor)
  // Repassando, a taxa é exatamente o acréscimo: o que sobra é o valor da OS, sem o
  // "R$ 5.000,01" de arredondamento (a diferença pro % exato é de no máximo 1 centavo).
  const taxa = repassado ? centavos(valorCobrado - valor) : centavos(valorCobrado * percentual / 100)
  return {
    valorCobrado, parcelas: nParcelas, percentual, taxa,
    liquido: centavos(valorCobrado - taxa), repassado,
    valorParcela: centavos(valorCobrado / nParcelas),
    rotulo: rotuloForma(forma, nParcelas),
  }
}

/**
 * Linha do orçamento quando a loja repassa a taxa: maior parcelamento que a
 * loja aceita, já com o acréscimo. Null quando não se aplica.
 */
export function precoNoCartao(total: number, t?: TaxasMaquininha): { parcelas: number; valorParcela: number; total: number } | null {
  if (!maquininhaConfigurada(t) || !t.repassar || total <= 0) return null
  const parcelas = Math.min(Math.max(t.parcelasMax || 1, 1), 12)
  const r = calcularRecebimento(total, 'Cartão de Crédito', parcelas, t, true)
  return { parcelas, valorParcela: r.valorParcela, total: r.valorCobrado }
}

/** "3,19%" */
export const formatarPercentual = (v: number) =>
  `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(v || 0)}%`

/** Normaliza o que veio do banco (jsonb) — campos faltando viram 0. */
export function normalizarTaxas(bruto: unknown): TaxasMaquininha | undefined {
  if (!bruto || typeof bruto !== 'object') return undefined
  const b = bruto as Record<string, unknown>
  const num = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) && n >= 0 && n < 100 ? n : 0
  }
  const parcelado: Record<string, number> = {}
  const p = (b.parcelado && typeof b.parcelado === 'object') ? b.parcelado as Record<string, unknown> : {}
  PARCELAS.forEach(n => { const v = num(p[String(n)]); if (v > 0) parcelado[String(n)] = v })
  const max = Math.round(Number(b.parcelasMax))
  return {
    repassar: b.repassar === true,
    pix: num(b.pix), debito: num(b.debito), creditoVista: num(b.creditoVista),
    parcelado,
    parcelasMax: max >= 1 && max <= 12 ? max : 12,
  }
}

/** Categoria das saídas de taxa no Financeiro (lançada sozinha ao receber a OS). */
export const CATEGORIA_TAXA_MAQUININHA = 'Taxa da maquininha'
