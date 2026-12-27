/** Checklist de entrada: o estado do carro na hora que ele chegou. Uma por OS, sempre opcional. */
import { CORES_VEICULO } from './coresVeiculo'
import type { Vista } from './carroArte'

export type TipoMarca = 'risco' | 'amassado' | 'quebrado' | 'pintura'

/** Uma marca no desenho do carro: em que lado (vista), onde tocou (x, y na medida da vista, ver VISTAS em carroArte.ts) e o que é. */
export interface Marca {
  /** Curto e só deste checklist: a foto que ainda está subindo acha a marca dela por aqui. */
  id: string
  v: Vista
  x: number
  y: number
  parte: string
  tipo: TipoMarca
  /** Nomes dos arquivos no balde `checklist` (ver useFotosChecklist.ts). */
  fotos?: string[]
}

export interface DadosChecklist {
  marcas: Marca[]
  /** Fotos do carro inteiro, sem ligação com uma marca. */
  fotos?: string[]
  /** 0 = reserva … 4 = cheio. */
  combustivel?: number
  km?: number
  /** O que ficou no carro (nomes da lista da loja). */
  itens: string[]
  outros?: string
  observacao?: string
  /** Feito à caneta, na folha impressa: o sistema só sabe que foi feito. */
  noPapel?: boolean
}

export interface Checklist extends DadosChecklist {
  osId: string
  feitoPor: string
  /** Data e hora completas (ISO). */
  feitoEm: string
  /** Mexeram depois de pronto: quem e quando (o original não muda). */
  alteradoPor?: string
  alteradoEm?: string
}

export interface ConfigChecklist { usar: boolean; itens: string[] }

/** Quantas fotos cabem: o bastante pra provar, sem encher o banco. */
export const MAX_FOTOS_MARCA = 3
export const MAX_FOTOS_CARRO = 6

export const CHECKLIST_VAZIO: DadosChecklist = { marcas: [], itens: [] }

export const ITENS_PADRAO = ['Documento', 'Chave reserva', 'Estepe', 'Macaco e chave de roda', 'Triângulo', 'Tapetes', 'Cadeirinha', 'Controle do portão']

/** Mais que isso a folha impressa fica com o desenho pequeno demais pra marcar na caneta. */
export const MAX_ITENS = 20

export const CONFIG_PADRAO: ConfigChecklist = { usar: true, itens: ITENS_PADRAO }

export const TIPOS_MARCA: { tipo: TipoMarca; letra: string; nome: string; porExtenso?: string }[] = [
  { tipo: 'risco',    letra: 'R', nome: 'Risco' },
  { tipo: 'amassado', letra: 'A', nome: 'Amassado' },
  { tipo: 'quebrado', letra: 'Q', nome: 'Quebrado' },
  { tipo: 'pintura',  letra: 'P', nome: 'Pintura', porExtenso: 'Falha na pintura' },
]
export const tipoMarca = (t: TipoMarca) => TIPOS_MARCA.find(x => x.tipo === t) ?? TIPOS_MARCA[0]

export const COMBUSTIVEL = ['Reserva', '1/4', '1/2', '3/4', 'Cheio']

const LADO: Record<string, string> = { e: 'do motorista', d: 'do passageiro' }
const PARTES: Record<string, string> = {
  parachoque_f: 'Para-choque dianteiro', capo: 'Capô', parabrisa: 'Para-brisa', teto: 'Teto',
  vidro_t: 'Vidro traseiro', portamalas: 'Porta-malas', parachoque_t: 'Para-choque traseiro',
}
const PARTES_LATERAIS: Record<string, string> = {
  canto_f: 'Para-choque dianteiro', paralama: 'Para-lama dianteiro', porta_f: 'Porta dianteira', vidro_f: 'Vidro dianteiro',
  porta_t: 'Porta traseira', vidro_p: 'Vidro traseiro', lateral: 'Lateral traseira', canto_t: 'Para-choque traseiro',
  coluna: 'Coluna do teto', soleira: 'Soleira', retrovisor: 'Retrovisor', roda_f: 'Roda dianteira', roda_t: 'Roda traseira', farol: 'Farol', lanterna: 'Lanterna',
}
/** "porta_f-e" → "Porta dianteira do lado do motorista". */
export function nomeParte(id: string): string {
  const [parte, lado] = id.split('-')
  return lado ? `${PARTES_LATERAIS[parte] ?? parte} do lado ${LADO[lado]}` : PARTES[parte] ?? parte
}
/** Em duas partes, pra tela: ["Porta dianteira", "Lado do motorista"]. */
export function parteELado(id: string): [string, string] {
  const [parte, lado] = id.split('-')
  return lado ? [PARTES_LATERAIS[parte] ?? parte, `Lado ${LADO[lado]}`] : [PARTES[parte] ?? parte, '']
}

/** O código de cada marca, na ordem: R1, R2, A1… É o mesmo na tela, na folha e na foto. */
export function codigosDasMarcas(marcas: Marca[]): string[] {
  const vez: Record<string, number> = {}
  return marcas.map(m => { const l = tipoMarca(m.tipo).letra; vez[l] = (vez[l] ?? 0) + 1; return `${l}${vez[l]}` })
}

/** A cor do carro no desenho. "Vermelho fosco" acha o Vermelho; cor que não está na lista fica prata. */
export function corDoDesenho(cor?: string): string {
  const texto = (cor ?? '').trim().toLowerCase()
  const achadas = CORES_VEICULO.filter(c => texto.includes(c.nome.toLowerCase())).sort((a, b) => b.nome.length - a.nome.length)
  return achadas[0]?.hex ?? '#c4c8cc'
}

/** Uma linha por tipo, com os lugares repetidos somados: Risco → "capô (2), teto". */
export function marcasPorTipo(marcas: Marca[]) {
  return TIPOS_MARCA.flatMap(t => {
    const vezes = new Map<string, number>()
    marcas.filter(m => m.tipo === t.tipo).forEach(m => { const lugar = nomeParte(m.parte).toLowerCase(); vezes.set(lugar, (vezes.get(lugar) ?? 0) + 1) })
    if (vezes.size === 0) return []
    return [{ ...t, lugares: [...vezes].map(([lugar, n]) => (n > 1 ? `${lugar} (${n})` : lugar)).join(', ') }]
  })
}

/** Só o que vai pro banco, sempre na mesma ordem (comparar dois também diz se algo mudou). */
export const soOsDados = (d: DadosChecklist): DadosChecklist => ({
  marcas: d.marcas.map(m => ({ id: m.id, v: m.v, x: m.x, y: m.y, parte: m.parte, tipo: m.tipo, fotos: m.fotos?.length ? m.fotos : undefined })),
  fotos: d.fotos?.length ? d.fotos : undefined, itens: d.itens, combustivel: d.combustivel, km: d.km,
  outros: d.outros?.trim() || undefined, observacao: d.observacao?.trim() || undefined,
  noPapel: (d.noPapel && d.marcas.length === 0) || undefined,
})

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** "2 marcas", "Sem marcas" ou "Feito no papel". */
export const resumoMarcas = (c: DadosChecklist) =>
  c.noPapel && c.marcas.length === 0 ? 'Feito no papel' : c.marcas.length === 0 ? 'Sem marcas' : plural(c.marcas.length, 'marca', 'marcas')

/** Todas as fotos: as das marcas e as do carro inteiro. */
export const fotosDoChecklist = (c: DadosChecklist): string[] => [...c.marcas.flatMap(m => m.fotos ?? []), ...(c.fotos ?? [])]

/** O resumo da linha na OS: "3 marcas, 2 fotos". */
export function resumoChecklist(c: DadosChecklist): string {
  const n = fotosDoChecklist(c).length
  return resumoMarcas(c) + (n ? `, ${plural(n, 'foto', 'fotos')}` : '')
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? ''

/** O que o cliente recebe no WhatsApp: fica com data e hora na conversa dos dois. */
export function msgChecklist(nomeCliente: string, carro: string, loja: string, c: DadosChecklist): string {
  const linhas = [`Oi, ${primeiroNome(nomeCliente)}! Recebemos seu carro${carro && carro !== 'o carro' ? ` (${carro})` : ''}.`, '']
  if (c.marcas.length) {
    linhas.push('Ele chegou com estas marcas:')
    marcasPorTipo(c.marcas).forEach(t => linhas.push(`• ${t.porExtenso ?? t.nome}: ${t.lugares}`))
  } else linhas.push('Ele chegou sem marcas na lataria.')
  const extras = [
    c.combustivel !== undefined && `Combustível: ${COMBUSTIVEL[c.combustivel].toLowerCase()}`,
    c.km && `Km: ${c.km.toLocaleString('pt-BR')}`,
    (c.itens.length || c.outros?.trim()) && `Ficou no carro: ${[...c.itens, c.outros?.trim()].filter(Boolean).join(', ').toLowerCase()}`,
    c.observacao?.trim() && `Observação: ${c.observacao.trim()}`,
  ].filter(Boolean) as string[]
  if (extras.length) linhas.push('', ...extras)
  linhas.push('', `Se algo estiver diferente, me avisa por aqui. ${loja}`.trim())
  return linhas.join('\n')
}
