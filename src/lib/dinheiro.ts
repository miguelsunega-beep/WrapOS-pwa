/** "160", "160,50" ou "1.600" viram número; vazio vira null. */
export function lerValor(texto: string): number | null {
  const t = texto.trim()
  if (!t) return null
  const milhar = /^\d{1,3}(\.\d{3})+$/.test(t)
  const n = Number(t.includes(',') || milhar ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) && n >= 0 ? n : null
}

// Montar um formatador custa caro (dezenas de ms num celular): um de cada, feito uma vez só
const INTEIRO  = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const CENTAVOS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

/** "R$ 160,00", sempre com centavos (documento, recibo). */
export const reaisCheio = (v: number) => CENTAVOS.format(v || 0)

/** "R$ 6.060", sempre sem centavos (números grandes, pra bater o olho). */
export const reaisInteiro = (v: number) => INTEIRO.format(v || 0)

/** "R$ 160" ou "R$ 160,50": os centavos só aparecem quando existem. */
export const reaisCurto = (v: number) => ((v || 0) % 1 ? CENTAVOS : INTEIRO).format(v || 0)
