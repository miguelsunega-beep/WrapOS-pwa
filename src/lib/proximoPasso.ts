import { getEtapaPatio } from './patioEtapa'
import type { OrdemServico } from '../types'

/**
 * O que falta fazer com o carro que está na loja. É o botão que aparece do
 * lado de cada carro no Início e no Pátio: um toque e ele anda.
 */
export type Passo = 'completar' | 'comecar' | 'concluir' | 'entregar'

export const PASSO_LABEL: Record<Passo, string> = {
  completar: 'Completar',
  comecar:   'Começar',
  concluir:  'Concluir',
  entregar:  'Entregar',
}

/** Null = o carro não está mais na loja (entregue ou OS cancelada). */
export function proximoPasso(os: Pick<OrdemServico, 'status' | 'entregue' | 'servicos'>): Passo | null {
  switch (getEtapaPatio(os.status, os.entregue)) {
    case 'concluido':  return 'entregar'
    case 'execucao':   return 'concluir'
    case 'aguardando': return os.servicos.length === 0 ? 'completar' : 'comecar'
    default:           return null
  }
}

const diasEntre = (de: string, ate: string) =>
  Math.round((new Date(ate + 'T12:00:00').getTime() - new Date(de + 'T12:00:00').getTime()) / 86_400_000)

/** Prazo em palavras: "entrega hoje", "atrasado 2 dias". Vazio quando não tem data ou já ficou pronto. */
export function textoPrazo(
  os: Pick<OrdemServico, 'status' | 'dataSaidaPrevista'>, hoje: string,
): { texto: string; atrasado: boolean } {
  if (!os.dataSaidaPrevista || os.status === 'concluido' || os.status === 'cancelado') return { texto: '', atrasado: false }
  const d = diasEntre(hoje, os.dataSaidaPrevista)
  if (d < 0) return { texto: d === -1 ? 'era pra ontem' : `atrasado ${-d} dias`, atrasado: true }
  if (d === 0) return { texto: 'entrega hoje', atrasado: false }
  if (d === 1) return { texto: 'entrega amanhã', atrasado: false }
  const data = new Date(os.dataSaidaPrevista + 'T12:00:00')
    .toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')
  return { texto: `entrega ${data}`, atrasado: false }
}
