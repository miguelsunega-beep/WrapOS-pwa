export function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return '232 48 74'
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `${r} ${g} ${b}`
}

/** Cor que toda loja recebia ao nascer até dez/2026. Quem ainda está com ela nunca escolheu cor. */
const COR_PADRAO_ANTIGA = '#E94560'

/** Azul do visual "Acetinado" — mesmo valor de --wrap-accent em styles/tokens.css. */
export const COR_PADRAO = '#2C4BC7'

/**
 * Cor de destaque da loja. Quem escolheu uma cor em Configurações continua com ela;
 * quem está com o padrão antigo passa pro azul do visual novo (sem mexer no banco).
 */
export function corDaLoja(corPrimaria: string): string {
  return corPrimaria.toUpperCase() === COR_PADRAO_ANTIGA ? COR_PADRAO : corPrimaria
}

/** No tema escuro, clareia cores muito escuras pra continuarem legíveis. No claro, devolve a própria cor. */
export function corParaTema(hex: string, tema: 'dark' | 'light'): string {
  if (tema === 'light') return hex
  const [r, g, b] = hexToRgb(hex).split(' ').map(Number)
  const canal = (v: number) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  const luminancia = 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b)
  if (luminancia >= 0.16) return hex
  const clarear = (v: number) => Math.round(v + (255 - v) * 0.2).toString(16).padStart(2, '0')
  return `#${clarear(r)}${clarear(g)}${clarear(b)}`
}
