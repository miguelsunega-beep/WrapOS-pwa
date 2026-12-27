/**
 * Busca do jeito que se digita no celular: sem acento, sem maiúscula e sem o
 * traço da placa. "vinicius" acha "Vinícius" e "abc1d23" acha "ABC-1D23".
 */
export const semAcento = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Só letras e números ("T-Cross" → "tcross", "ABC-1D23" → "abc1d23"). */
export const compacto = (s: string) => semAcento(s).replace(/[^a-z0-9]/g, '')

const soDigitos = (s: string) => s.replace(/\D/g, '')

/**
 * Todas as palavras digitadas aparecem em algum dos textos? A ordem não
 * importa: "jetta marina" acha o Jetta da Marina. Busca vazia casa com tudo.
 */
export function casa(busca: string, ...textos: (string | number | null | undefined)[]): boolean {
  const q = semAcento(busca)
  if (!q) return true
  const juntos = textos.filter(t => t !== null && t !== undefined && t !== '').map(t => semAcento(String(t)))
  const colados = juntos.map(t => t.replace(/[^a-z0-9]/g, ''))
  const palavras = q.split(/\s+/)
  const tem = (p: string) => {
    const c = p.replace(/[^a-z0-9]/g, '')
    return juntos.some(t => t.includes(p)) || (c.length > 1 && colados.some(t => t.includes(c)))
  }
  // "t cross" e "abc 1d23" também acham o que é escrito junto
  return palavras.every(tem) || (compacto(q).length > 2 && colados.some(t => t.includes(compacto(q))))
}

/** Telefone pelos números, com ou sem parênteses e traço (a partir de 4 dígitos). */
export function casaTelefone(busca: string, telefone: string): boolean {
  const d = soDigitos(busca)
  return d.length >= 4 && /^[\d\s()+-]+$/.test(busca.trim()) && soDigitos(telefone).includes(d)
}

/** Placa antiga (ABC1234) ou Mercosul (ABC1D23), com ou sem traço. */
export const parecePlaca = (s: string) => /^[a-z]{3}\d[a-z0-9]\d{2}$/.test(compacto(s))

/** Guarda a placa sempre igual: maiúscula, sem traço nem espaço, no máximo 7 letras/números. */
export const limparPlaca = (s: string) => compacto(s).toUpperCase().slice(0, 7)

export type ModeloPlaca = 'antiga' | 'mercosul'
/** Reconhece o modelo pelo 5º caractere (número = antiga, letra = Mercosul) e escreve do jeito de cada uma. */
export function lerPlaca(placa?: string | null): { texto: string; modelo: ModeloPlaca | null } {
  const p = compacto(placa ?? '').toUpperCase()
  if (/^[A-Z]{3}\d{4}$/.test(p)) return { texto: `${p.slice(0, 3)}-${p.slice(3)}`, modelo: 'antiga' }
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(p)) return { texto: p, modelo: 'mercosul' }
  return { texto: (placa ?? '').trim().toUpperCase(), modelo: null }
}
