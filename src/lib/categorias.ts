import { CATEGORIA_TAXA_MAQUININHA } from './maquininha'
import type { LancamentoFinanceiro } from '../types'

/**
 * Categorias do caixa. A chave é o que fica gravado no banco (não mudar: os
 * lançamentos antigos usam as mesmas); o nome é o que aparece na tela.
 */
export const CATEGORIAS: Record<LancamentoFinanceiro['tipo'], string[]> = {
  entrada: ['OS', 'Adiantamento', 'Outros'],
  saida:   ['Estoque', 'Folha', 'Aluguel', 'Marketing', 'Utilities', 'Manutenção', 'Outros', CATEGORIA_TAXA_MAQUININHA],
}

const NOMES: Record<string, string> = {
  OS:           'Serviço',
  Adiantamento: 'Sinal',
  Estoque:      'Material',
  Folha:        'Salários e diárias',
  Utilities:    'Luz, água e internet',
}

export const nomeCategoria = (c: string) => NOMES[c] ?? c

/** As categorias do tipo, da mais usada pela loja pra menos usada (empate: ordem de sempre). */
export function categoriasPorUso(tipo: LancamentoFinanceiro['tipo'], lancamentos: LancamentoFinanceiro[]): string[] {
  const usos = new Map<string, number>()
  // Só o que alguém lançou na mão: recebimento de OS e taxa entram sozinhos
  for (const l of lancamentos) if (l.tipo === tipo && !l.osId) usos.set(l.categoria, (usos.get(l.categoria) ?? 0) + 1)
  return CATEGORIAS[tipo]
    .map((c, i) => ({ c, i, n: usos.get(c) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map(x => x.c)
}
