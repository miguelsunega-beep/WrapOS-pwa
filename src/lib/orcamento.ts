import type { ItemOrcamento, Orcamento, TipoDesconto, VeiculoOrcamento } from '../types'

/**
 * Regras do orçamento, usadas na tela, no documento (PDF/impressão) e na
 * passagem pra OS. Funções puras: nada de estado nem rede aqui.
 */

export type StatusOrcamentoEfetivo = 'pendente' | 'vencido' | 'aprovado' | 'recusado'

export const STATUS_ORCAMENTO: Record<StatusOrcamentoEfetivo, { label: string; cor: string }> = {
  pendente: { label: 'Aguardando',  cor: 'var(--wrap-ambar)'  },
  vencido:  { label: 'Vencido',     cor: 'var(--wrap-muted)'  },
  aprovado: { label: 'Aprovado',    cor: 'var(--wrap-ok)'     },
  recusado: { label: 'Recusado',    cor: 'var(--wrap-danger)' },
}

/** Dados da loja que saem no cabeçalho e no rodapé do documento. */
export interface DadosLojaDocumento {
  nome: string
  cnpj?: string
  endereco?: string
  cidade?: string
  telefone?: string
  email?: string
  logo?: string
}

/** O que o documento precisa — serve tanto pro orçamento salvo quanto pro rascunho do formulário. */
export interface OrcamentoDocumento {
  numero?: number
  clienteNome: string
  clienteTelefone?: string
  veiculo?: VeiculoOrcamento
  itens: ItemOrcamento[]
  descontoTipo: TipoDesconto
  descontoValor: number
  condicoesPagamento?: string
  prazoExecucao?: string
  validadeDias: number
  observacoes?: string
  dataCriacao: string
}

/** Só o que aparece no papel (mudar status não refaz o PDF). */
export const documentoDe = (o: Orcamento): OrcamentoDocumento => ({
  numero: o.numero, clienteNome: o.clienteNome, clienteTelefone: o.clienteTelefone, veiculo: o.veiculo,
  itens: o.itens, descontoTipo: o.descontoTipo, descontoValor: o.descontoValor,
  condicoesPagamento: o.condicoesPagamento, prazoExecucao: o.prazoExecucao,
  validadeDias: o.validadeDias, observacoes: o.observacoes, dataCriacao: o.dataCriacao,
})

const centavos = (v: number) => Math.round(v * 100) / 100

export interface TotaisOrcamento {
  subtotal: number
  /** Valor do desconto em R$ (sempre ≥ 0 e nunca maior que o subtotal). */
  desconto: number
  total: number
}

export function calcularTotais(itens: ItemOrcamento[], descontoTipo: TipoDesconto, descontoValor: number): TotaisOrcamento {
  const subtotal = centavos(itens.reduce((s, i) => s + (Number(i.valor) || 0), 0))
  const bruto = descontoTipo === 'percentual'
    ? subtotal * Math.min(Math.max(descontoValor || 0, 0), 100) / 100
    : Math.max(descontoValor || 0, 0)
  const desconto = centavos(Math.min(bruto, subtotal))
  return { subtotal, desconto, total: centavos(subtotal - desconto) }
}

/** Soma dias a uma data 'YYYY-MM-DD' sem passar por UTC (mesmo cuidado de todayLocal). */
export function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split('-').map(Number)
  return new Date(a, m - 1, d + dias).toLocaleDateString('sv-SE')
}

export function validoAte(o: Pick<Orcamento, 'dataCriacao' | 'validadeDias'>): string {
  return somarDias(o.dataCriacao, o.validadeDias)
}

export function statusEfetivo(o: Pick<Orcamento, 'status' | 'dataCriacao' | 'validadeDias'>, hoje: string): StatusOrcamentoEfetivo {
  if (o.status !== 'pendente') return o.status
  return validoAte(o) < hoje ? 'vencido' : 'pendente'
}

/** Dias até vencer (0 = vence hoje, negativo = já venceu). */
export function diasParaVencer(o: Pick<Orcamento, 'dataCriacao' | 'validadeDias'>, hoje: string): number {
  const [a1, m1, d1] = hoje.split('-').map(Number)
  const [a2, m2, d2] = validoAte(o).split('-').map(Number)
  return Math.round((new Date(a2, m2 - 1, d2).getTime() - new Date(a1, m1 - 1, d1).getTime()) / 86_400_000)
}

/** "0012" — número com 4 dígitos, como sai no documento. */
export const numeroOrcamento = (n: number) => String(n).padStart(4, '0')

export const reais = (v: number) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v || 0)

/** R$ sem centavos quando o valor é redondo ("R$ 4.500"), com centavos quando não ("R$ 4.512,50"). */
export const reaisCurto = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'currency', currency: 'BRL',
    minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2,
  }).format(v || 0)

export const dataBR = (d: string) => {
  const [a, m, dia] = d.split('-')
  return `${dia}/${m}/${a}`
}

export function descricaoVeiculo(v?: VeiculoOrcamento): string {
  if (!v) return ''
  return [v.marca, v.modelo, v.ano || ''].filter(Boolean).join(' ').trim()
}

/**
 * Valor de cada item já com o desconto — usado ao abrir a OS a partir do
 * orçamento: a OS não tem campo de desconto, então o total dela só bate com o
 * combinado se o desconto entrar nos itens. O desconto sai do serviço mais
 * caro (e, se passar do valor dele, do próximo), como o lojista faria à mão —
 * espalhar em todos deixava centavos quebrados em cada linha.
 */
export function valoresComDesconto(itens: ItemOrcamento[], total: number): number[] {
  const valores = itens.map(i => Number(i.valor) || 0)
  let falta = centavos(valores.reduce((s, v) => s + v, 0) - total)
  const ordem = valores.map((v, n) => ({ v, n })).sort((a, b) => b.v - a.v)
  for (const { n } of ordem) {
    if (falta <= 0) break
    const tira = Math.min(valores[n], falta)
    valores[n] = centavos(valores[n] - tira)
    falta = centavos(falta - tira)
  }
  return valores
}

/** Texto que acompanha o PDF quando compartilha (WhatsApp, e-mail...). */
export function mensagemOrcamento(o: Orcamento, nomeLoja: string): string {
  const primeiroNome = o.clienteNome.trim().split(/\s+/)[0] ?? ''
  const carro = descricaoVeiculo(o.veiculo)
  return [
    `Olá${primeiroNome ? `, ${primeiroNome}` : ''}! Segue o orçamento nº ${numeroOrcamento(o.numero)} da ${nomeLoja}${carro ? ` para o ${carro}` : ''}.`,
    `Total: ${reais(o.valorTotal)} · válido até ${dataBR(validoAte(o))}.`,
  ].join('\n')
}

/** Nome do arquivo PDF: só letras, números, espaço e "-" (o app do celular estraga outros caracteres). */
export function nomeArquivoOrcamento(o: Pick<Orcamento, 'numero' | 'clienteNome'>, nomeLoja: string): string {
  const limpar = (t: string) => t.normalize('NFC').replace(/[^\p{L}\p{N} -]/gu, '').replace(/\s+/g, ' ').trim()
  const partes = [`Orcamento ${numeroOrcamento(o.numero)}`, limpar(nomeLoja), limpar(o.clienteNome)].filter(Boolean)
  return `${partes.join(' - ')}.pdf`
}

/** Cor do texto em cima da cor da loja: branco, ou quase preto se a cor for clara demais (ex.: amarelo). */
export function textoSobreCor(hex: string): string {
  const limpo = hex.replace('#', '')
  if (limpo.length !== 6) return '#ffffff'
  const [r, g, b] = [0, 2, 4].map(i => parseInt(limpo.slice(i, i + 2), 16) / 255)
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
  return lum > 0.45 ? '#15171a' : '#ffffff'
}

/** Atalhos de texto oferecidos no formulário (o lojista pode escrever o que quiser). */
export const ATALHOS_PAGAMENTO = [
  'Pix à vista',
  'Cartão em até 10x',
  '50% na entrada e 50% na entrega',
  'Dinheiro',
]

export const ATALHOS_PRAZO = [
  'No mesmo dia',
  '1 dia útil',
  '2 dias úteis',
  '3 dias úteis',
  '5 dias úteis',
]

export const OPCOES_VALIDADE = [7, 15, 30]

/** O que a tela de OS recebe pra abrir a Nova OS já preenchida a partir do orçamento aprovado. */
export interface OrcamentoParaOS {
  orcamentoId: string
  clienteId: string
  clienteNome: string
  veiculoId?: string
  servicosSel: { servicoId: string; valor: number }[]
  observacoes: string
}

/**
 * Monta a Nova OS a partir do orçamento: valores já com o desconto
 * espalhado (a OS não tem desconto), detalhes dos itens e condições nas
 * observações. Serviço que saiu do cadastro desde o orçamento não pode ir
 * pra OS — volta em `faltando` pra tela avisar.
 */
export function montarOrcamentoParaOS(
  o: Orcamento,
  clienteId: string,
  veiculoId: string | undefined,
  servicosExistentes: { id: string }[],
): { dados: OrcamentoParaOS; faltando: string[] } {
  const valores = valoresComDesconto(o.itens, o.valorTotal)
  const existe = (id: string) => servicosExistentes.some(s => s.id === id)
  const servicosSel = o.itens
    .map((item, n) => ({ item, valor: valores[n] }))
    .filter(({ item }) => existe(item.servicoId))
    .map(({ item, valor }) => ({ servicoId: item.servicoId, valor }))
  const faltando = o.itens.filter(i => !existe(i.servicoId)).map(i => i.nome)

  const { desconto } = calcularTotais(o.itens, o.descontoTipo, o.descontoValor)
  const linhas = [
    `Orçamento nº ${numeroOrcamento(o.numero)} aprovado${desconto > 0 ? ` (desconto de ${reais(desconto)} já aplicado nos valores)` : ''}.`,
    ...o.itens.filter(i => i.detalhe?.trim()).map(i => `${i.nome}: ${i.detalhe!.trim()}`),
    o.condicoesPagamento?.trim() ? `Pagamento combinado: ${o.condicoesPagamento.trim().replace(/\n/g, ' · ')}` : '',
    o.observacoes?.trim() ?? '',
  ].filter(Boolean)

  return {
    dados: { orcamentoId: o.id, clienteId, clienteNome: o.clienteNome, veiculoId, servicosSel, observacoes: linhas.join('\n') },
    faltando,
  }
}
