import type { Produto } from '../types'

/**
 * Formatação e nível de estoque (tela de Estoque). Funções puras.
 * Quantidades vêm do banco como numeric(10,2): 38.5 vira "38,5".
 */

export function formatarQtd(n: number): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

/** Unidade curta pra ir colada no número: 38,5 m · 3 un · 2 rolos. */
export function unidadeCurta(unidade: string, qtd: number): string {
  const plural = Math.abs(qtd) !== 1
  switch (unidade) {
    case 'metro':   return 'm'
    case 'unidade': return 'un'
    case 'litro':   return 'L'
    case 'caixa':   return plural ? 'cxs' : 'cx'
    case 'rolo':    return plural ? 'rolos' : 'rolo'
    case 'frasco':  return plural ? 'frascos' : 'frasco'
    default:        return unidade
  }
}

export function formatarQtdUnidade(qtd: number, unidade: string): string {
  return `${formatarQtd(qtd)} ${unidadeCurta(unidade, qtd)}`
}

/**
 * crítico = no mínimo ou abaixo (mesma regra de sempre, `quantidade <= minimo`);
 * baixo   = até 50% acima do mínimo (só muda a cor da barra, o selo continua "Normal").
 */
export type NivelEstoque = 'critico' | 'baixo' | 'ok'

export function nivelEstoque(p: Pick<Produto, 'quantidade' | 'minimo'>): NivelEstoque {
  if (p.quantidade <= p.minimo) return 'critico'
  if (p.minimo > 0 && p.quantidade <= p.minimo * 1.5) return 'baixo'
  return 'ok'
}

/**
 * Quanto da barra fica cheio (0 a 1).
 * Bobina com metragem original: quanto sobrou do rolo.
 * Resto: o mínimo fica em 1/3 da barra (3× o mínimo = cheia).
 */
export function preenchimentoEstoque(p: Pick<Produto, 'quantidade' | 'minimo' | 'tipoControle' | 'quantidadeOriginal'>): number {
  const limitar = (x: number) => Math.max(0, Math.min(1, x))
  if (p.tipoControle === 'bobina' && p.quantidadeOriginal && p.quantidadeOriginal > 0) {
    return limitar(p.quantidade / p.quantidadeOriginal)
  }
  if (p.minimo > 0) return limitar(p.quantidade / (p.minimo * 3))
  return p.quantidade > 0 ? 1 : 0
}
