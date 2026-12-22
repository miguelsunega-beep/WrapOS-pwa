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

type Rgb = [number, number, number]

const paraRgb = (hex: string) => hexToRgb(hex).split(' ').map(Number) as Rgb
const paraHex = (c: Rgb) => `#${c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
const misturar = (a: Rgb, b: Rgb, quanto: number) => a.map((v, i) => v + (b[i] - v) * quanto) as Rgb

function luminancia(c: Rgb): number {
  const [r, g, b] = c.map(v => {
    const x = v / 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Quanto uma cor se destaca da outra (4,5 é o mínimo pra ler texto sem esforço). */
export function contraste(a: Rgb, b: Rgb): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

const BRANCO: Rgb = [255, 255, 255]
const PRETO:  Rgb = [0, 0, 0]
/** Fundo mais difícil de cada tema onde a cor aparece como texto (surface-800 no claro, surface-600 no escuro). */
const FUNDO: Record<'light' | 'dark', Rgb> = { light: BRANCO, dark: [35, 40, 51] }
const MINIMO = 4.55

/**
 * A cor da loja em dois papéis, pra continuar legível seja qual for:
 * - `fundo`: botões e marcações com letra branca em cima (escurece se for clara demais);
 * - `texto`: letra, ícone e barra em cima do fundo do tema, inclusive sobre a própria
 *   cor bem clarinha (escurece no claro, clareia no escuro, só o quanto precisa).
 */
export function coresDoTema(hex: string, tema: 'dark' | 'light'): { texto: string; fundo: string } {
  const cor = paraRgb(hex)
  const ajustar = (de: Rgb, alvo: Rgb, serve: (c: Rgb) => boolean) => {
    for (let q = 0; q <= 1; q += 0.02) {
      const c = misturar(de, alvo, q)
      if (serve(c)) return c
    }
    return alvo
  }
  const legivel = ajustar(cor, PRETO, c => contraste(c, BRANCO) >= MINIMO)
  // Loja de cor preta no tema escuro: o botão sumiria no fundo
  const fundo = tema === 'dark' ? ajustar(legivel, BRANCO, c => contraste(c, FUNDO.dark) >= 2) : legivel
  const texto = ajustar(cor, tema === 'light' ? PRETO : BRANCO, c =>
    contraste(c, misturar(FUNDO[tema], fundo, 0.15)) >= MINIMO)
  return { texto: paraHex(texto), fundo: paraHex(fundo) }
}
