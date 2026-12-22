import { casa, casaTelefone, compacto, semAcento } from './busca'
import { getEtapaPatio } from './patioEtapa'
import type { Cliente, OrdemServico, Servico, Veiculo } from '../types'

/**
 * Sugestões tiradas do histórico da própria loja, pra escolher com um toque o
 * que antes era digitado: serviço mais feito, preços já cobrados, prazo de
 * costume e carros que vieram por último. Nada disso é gravado.
 */

const validas = (ordens: OrdemServico[]) => ordens.filter(o => o.status !== 'cancelado')
const maisNovaPrimeiro = (a: OrdemServico, b: OrdemServico) => b.numero - a.numero

const ehDoServico = (i: { servicoId: string; nome: string }, s: Pick<Servico, 'id' | 'nome'>) =>
  i.servicoId === s.id || semAcento(i.nome) === semAcento(s.nome)

/** Serviços do mais feito pro menos feito; os nunca feitos ficam no fim, na ordem do cadastro. */
export function servicosPorUso(ordens: OrdemServico[], servicos: Servico[]): Servico[] {
  const usos = new Map<string, number>()
  for (const o of validas(ordens)) for (const i of o.servicos) {
    const s = servicos.find(x => ehDoServico(i, x))
    if (s) usos.set(s.id, (usos.get(s.id) ?? 0) + 1)
  }
  return servicos
    .map((s, i) => ({ s, i, n: usos.get(s.id) ?? 0 }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map(x => x.s)
}

export interface PrecoSugerido {
  valor: number
  /** De onde veio: o que esse carro pagou da última vez, a tabela da loja ou o costume. */
  origem: 'ultima' | 'tabela' | 'costume'
}

/** Até `limite` preços pra tocar: o da última vez desse carro, o da tabela e os mais cobrados. */
export function precosSugeridos(
  ordens: OrdemServico[], servico: Servico, veiculoId?: string, limite = 4,
): PrecoSugerido[] {
  const feitas = validas(ordens)
    .sort(maisNovaPrimeiro)
    .flatMap(o => o.servicos.filter(i => i.preco > 0 && ehDoServico(i, servico)).map(i => ({ preco: i.preco, veiculoId: o.veiculoId })))

  const saida: PrecoSugerido[] = []
  const por = (valor: number | undefined, origem: PrecoSugerido['origem']) => {
    if (valor && valor > 0 && !saida.some(p => p.valor === valor)) saida.push({ valor, origem })
  }

  if (veiculoId) por(feitas.find(f => f.veiculoId === veiculoId)?.preco, 'ultima')
  por(servico.preco, 'tabela')

  // Costume: conta as últimas 30 vezes; empate fica com o cobrado há menos tempo
  const contagem = new Map<number, number>()
  feitas.slice(0, 30).forEach(f => contagem.set(f.preco, (contagem.get(f.preco) ?? 0) + 1))
  ;[...contagem.entries()].sort((a, b) => b[1] - a[1]).forEach(([valor]) => por(valor, 'costume'))

  return saida.slice(0, limite)
}

const dias = (de: string, ate: string) =>
  Math.round((new Date(ate + 'T12:00:00').getTime() - new Date(de + 'T12:00:00').getTime()) / 86_400_000)

/** Quantos dias esse serviço costuma levar na loja (mediana das 10 últimas). Nunca feito: entra e sai hoje. */
export function diasDeCostume(ordens: OrdemServico[], servico: Pick<Servico, 'id' | 'nome'>): number {
  const levou = validas(ordens)
    .filter(o => o.status === 'concluido' && o.dataFinalizacao && o.servicos.some(i => ehDoServico(i, servico)))
    .sort(maisNovaPrimeiro)
    .slice(0, 10)
    .map(o => Math.max(0, dias(o.dataCriacao, o.dataFinalizacao!)))
    .sort((a, b) => a - b)
  return levou.length ? Math.min(levou[Math.floor((levou.length - 1) / 2)], 15) : 0
}

export interface CarroEncontrado {
  chave: string
  veiculo: Veiculo | null
  cliente: Cliente | null
  /** Última OS desse carro (não cancelada). */
  ultima: OrdemServico | null
  /** OS aberta agora: o carro já está na loja. */
  naLoja: OrdemServico | null
}

function montar(veiculo: Veiculo | null, cliente: Cliente | null, ordens: OrdemServico[]): CarroEncontrado {
  const dele = veiculo ? validas(ordens).filter(o => o.veiculoId === veiculo.id).sort(maisNovaPrimeiro) : []
  return {
    chave: veiculo?.id ?? `cliente-${cliente?.id}`,
    veiculo, cliente,
    ultima: dele[0] ?? null,
    naLoja: dele.find(o => getEtapaPatio(o.status, o.entregue) !== null) ?? null,
  }
}

const ativo = (c: Cliente | null | undefined) => !!c && (c.status ?? 'ativo') === 'ativo'

/** O mesmo item das listas, a partir do id do carro. */
export function carroPorId(
  id: string, ordens: OrdemServico[], veiculos: Veiculo[], clientes: Cliente[],
): CarroEncontrado | null {
  const veiculo = veiculos.find(v => v.id === id)
  const cliente = veiculo && clientes.find(c => c.id === veiculo.clienteId)
  return veiculo && cliente ? montar(veiculo, cliente, ordens) : null
}

/** Carros que vieram por último e já foram embora: quem volta quase sempre está aqui. */
export function ultimosCarros(
  ordens: OrdemServico[], veiculos: Veiculo[], clientes: Cliente[], limite = 5,
): CarroEncontrado[] {
  const vistos = new Set<string>()
  const saida: CarroEncontrado[] = []
  for (const o of validas(ordens).sort(maisNovaPrimeiro)) {
    if (vistos.has(o.veiculoId)) continue
    vistos.add(o.veiculoId)
    const veiculo = veiculos.find(v => v.id === o.veiculoId)
    const cliente = clientes.find(c => c.id === (veiculo?.clienteId ?? o.clienteId))
    if (!veiculo || !ativo(cliente)) continue
    const item = montar(veiculo, cliente!, ordens)
    if (item.naLoja) continue
    saida.push(item)
    if (saida.length === limite) break
  }
  return saida
}

/** Busca por placa, carro, nome ou telefone. Cliente sem carro cadastrado também aparece. */
export function buscarCarros(
  busca: string, ordens: OrdemServico[], veiculos: Veiculo[], clientes: Cliente[], limite = 6,
): CarroEncontrado[] {
  if (!semAcento(busca)) return []
  const porId = new Map(clientes.map(c => [c.id, c]))
  const achados: CarroEncontrado[] = []

  for (const v of veiculos) {
    const c = porId.get(v.clienteId)
    if (!ativo(c)) continue
    if (casa(busca, v.placa, v.marca, v.modelo, c!.nome) || casaTelefone(busca, c!.telefone)) achados.push(montar(v, c!, ordens))
  }
  const comCarro = new Set(veiculos.map(v => v.clienteId))
  for (const c of clientes) {
    if (!ativo(c) || comCarro.has(c.id)) continue
    if (casa(busca, c.nome) || casaTelefone(busca, c.telefone)) achados.push(montar(null, c, ordens))
  }

  // Placa ou nome que começa com o que foi digitado vem antes; depois, quem veio por último
  const q = semAcento(busca)
  const nota = (a: CarroEncontrado) =>
    (a.veiculo?.placa && compacto(a.veiculo.placa).startsWith(compacto(q)) ? 1_000_000 : 0)
    + (a.cliente && semAcento(a.cliente.nome).startsWith(q) ? 500_000 : 0)
    + (a.ultima?.numero ?? 0)
  return achados.sort((a, b) => nota(b) - nota(a)).slice(0, limite)
}

/** Já existe alguém com esse nome ou telefone? Pra oferecer usar em vez de repetir o cadastro. */
export function clienteParecido(nome: string, telefone: string, clientes: Cliente[]): Cliente | null {
  const tel = telefone.replace(/\D/g, '')
  return clientes.find(c => ativo(c) && (
    (nome.trim().length > 2 && semAcento(c.nome) === semAcento(nome)) ||
    (tel.length >= 8 && c.telefone.replace(/\D/g, '').endsWith(tel))
  )) ?? null
}
