import { MODELOS_POPULARES } from './modelosPopulares'
import { casa, compacto, semAcento } from './busca'

/**
 * Nome do carro pra bater o olho. O cadastro pode vir da FIPE ("VW -
 * VolksWagen" + "JETTA GLI 350 TSI 2.0 16V 4p Aut."): nas listas aparece
 * "VW Jetta GLI". O cadastro continua inteiro no banco, no orçamento e na OS
 * impressa — aqui só muda o que se lê na tela.
 */
interface CarroBasico { marca: string; modelo: string }

/** Como a marca é chamada no dia a dia. Chave: marca sem acento e minúscula. */
const APELIDO_MARCA: Record<string, string> = {
  'vw - volkswagen': 'VW', 'volkswagen': 'VW', 'vw': 'VW',
  'gm - chevrolet': 'Chevrolet', 'gm': 'Chevrolet',
  'mercedes-benz': 'Mercedes', 'mercedes benz': 'Mercedes',
  'caoa chery': 'Chery', 'caoa chery/chery': 'Chery',
}

const espacos = (s: string) => s.replace(/\s+/g, ' ').trim()

export function marcaCurta(marca: string): string {
  const m = espacos(marca ?? '')
  const apelido = APELIDO_MARCA[semAcento(m)]
  if (apelido) return apelido
  return MARCA_POR_CHAVE[compacto(m)] ?? m
}

const MARCA_POR_CHAVE: Record<string, string> = Object.fromEntries(
  Object.keys(MODELOS_POPULARES).map(m => [compacto(m), m]),
)

/** Marca da lista correspondente ("VW - VolksWagen" → "Volkswagen"), se houver. */
function marcaDaLista(marca: string): string | undefined {
  const curta = marcaCurta(marca)
  const inteira = { VW: 'Volkswagen', Mercedes: 'Mercedes-Benz', Chery: 'Caoa Chery' }[curta] ?? curta
  return MODELOS_POPULARES[inteira] ? inteira : undefined
}

/** Daqui pra frente no nome da FIPE é motor, câmbio e versão: "1.4", "16V", "TSI", "200", "Aut."... */
const VERSAO = /^(\d+[.,]\d+|\d{2,3}|\d+(v|cv|p)|td\d+|tsi|tfsi|tb|turbo|flex\w*|total|die\.?|dies\.?|diesel|aut\.?|mec\.?|manual|4x[24]|[af]wd|xdrive|sdrive|\(.*)$/i

const arrumarPalavra = (p: string) =>
  p.length > 3 && p === p.toUpperCase() && /^[A-ZÀ-Ý]+$/.test(p) ? p[0] + p.slice(1).toLowerCase() : p

export function modeloCurto(marca: string, modelo: string): string {
  const m = espacos(modelo ?? '')
  if (!m) return ''

  // 1. Modelo conhecido: o nome mais comprido que o texto começa ("Corolla Cross" antes de "Corolla")
  const lista = marcaDaLista(marca)
  const texto = semAcento(m)
  const conhecido = (lista ? MODELOS_POPULARES[lista] : [])
    .filter(n => {
      const nome = semAcento(n)
      if (!texto.startsWith(nome)) return false
      const depois = texto[nome.length]
      // BMW na FIPE termina em A de automático: "320iA", "118iA/"
      return depois === undefined || !/[a-z0-9]/.test(depois) || (lista === 'BMW' && /^a(\W|$)/.test(texto.slice(nome.length)))
    })
    .sort((a, b) => b.length - a.length)[0]
  if (conhecido) return conhecido

  // 2. Fora da lista: corta na versão e deixa no máximo 3 palavras
  const palavras: string[] = []
  for (const p of m.split('/')[0].split(' ')) {
    if (palavras.length > 0 && VERSAO.test(p)) break
    palavras.push(arrumarPalavra(p))
    if (palavras.length === 3) break
  }
  return palavras.join(' ')
}

/** "VW Jetta GLI" */
export function nomeCarro(v: CarroBasico | null | undefined): string {
  if (!v) return 'Sem carro'
  const marca = marcaCurta(v.marca)
  const modelo = modeloCurto(v.marca, v.modelo)
  // "RAM RAM 1500" não: o modelo já traz a marca
  if (marca && `${semAcento(modelo)} `.startsWith(`${semAcento(marca)} `)) return modelo
  return espacos(`${marca} ${modelo}`) || 'Carro sem nome'
}

/** Só o modelo ("Jetta GLI"), pra frases curtas. Sem modelo, a marca. */
export const modeloDoCarro = (v: CarroBasico | null | undefined): string =>
  (v && (modeloCurto(v.marca, v.modelo) || marcaCurta(v.marca))) || 'o carro'

/** Cadastro inteiro, com ano só quando ele existe (0 = não informado). */
export const nomeCompletoCarro = (v: (CarroBasico & { ano?: number }) | null | undefined): string =>
  v ? espacos([v.marca, v.modelo, v.ano || ''].filter(Boolean).join(' ')) : ''

export interface OpcaoCarro extends CarroBasico {
  /** Texto que não está em lista nenhuma: entra do jeito que foi digitado. */
  digitado?: boolean
}

const maiuscula = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : '')

/** Separa "vw fusca 68" em marca (se der pra reconhecer) e modelo. */
export function lerCarroDigitado(texto: string): CarroBasico {
  const t = espacos(texto)
  const palavras = t.split(' ')
  for (const n of [2, 1]) {
    const inicio = palavras.slice(0, n).join(' ')
    const marca = marcaDaLista(inicio)
    if (marca && palavras.length > n) return { marca, modelo: maiuscula(palavras.slice(n).join(' ')) }
    if (marca && palavras.length === n) return { marca, modelo: '' }
  }
  // Só o modelo: a marca sai da lista ("jetta" → Volkswagen)
  for (const [marca, modelos] of Object.entries(MODELOS_POPULARES)) {
    const achou = modelos.find(m => compacto(m) === compacto(t))
    if (achou) return { marca, modelo: achou }
  }
  return { marca: '', modelo: maiuscula(t) }
}

/**
 * Sugestões enquanto digita o carro. Os que a loja já atendeu vêm primeiro
 * (cada loja tem seus carros), depois os que começam com o texto.
 */
export function sugerirCarros(texto: string, daLoja: CarroBasico[], limite = 6): OpcaoCarro[] {
  const usos = new Map<string, number>()
  for (const v of daLoja) {
    const chave = compacto(nomeCarro(v))
    usos.set(chave, (usos.get(chave) ?? 0) + 1)
  }
  const q = semAcento(texto)
  const todos = Object.entries(MODELOS_POPULARES).flatMap(([marca, ms]) => ms.map((modelo, ordem) => ({ marca, modelo, ordem })))
  const nota = (o: { marca: string; modelo: string; ordem: number }) =>
    (usos.get(compacto(nomeCarro(o))) ?? 0) * 100
    + (q && (semAcento(o.modelo).startsWith(q) || compacto(o.modelo).startsWith(compacto(q))) ? 50 : 0)
    - o.ordem
  return todos
    .filter(o => (q ? casa(q, o.marca, marcaCurta(o.marca), o.modelo) : usos.has(compacto(nomeCarro(o)))))
    .sort((a, b) => nota(b) - nota(a))
    .slice(0, limite)
    .map(({ marca, modelo }) => ({ marca, modelo }))
}
