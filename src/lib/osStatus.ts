import type { OrdemServico, StatusOS } from '../types'

/** Nome de cada etapa na tela. Um só pro sistema inteiro (antes o mesmo estado tinha 2 ou 3 nomes). */
export const STATUS_OS_LABEL: Record<StatusOS, string> = {
  checkin:              'Chegou',
  em_andamento:         'Em execução',
  aguardando_material:  'Aguardando material',
  aguardando_aprovacao: 'Aguardando aprovação',
  concluido:            'Concluído',
  cancelado:            'Cancelado',
}

const ATIVAS = ['checkin', 'em_andamento', 'aguardando_material', 'aguardando_aprovacao'] as const

/** OS está atrasada se tem entrega prevista no passado e ainda não foi concluída/cancelada. */
export function isOSAtrasada(
  os: Pick<OrdemServico, 'status' | 'dataSaidaPrevista'>,
  hoje: Date = new Date(),
): boolean {
  if (!os.dataSaidaPrevista) return false
  if (!ATIVAS.includes(os.status as typeof ATIVAS[number])) return false
  const prazo = new Date(os.dataSaidaPrevista + 'T23:59:59')
  return hoje.getTime() > prazo.getTime()
}

/**
 * OS em aberto: tudo que ainda não foi concluído nem cancelado — inclui
 * check-in e aguardando aprovação. É o mesmo conjunto de carros que está no
 * pátio esperando ou em execução (ver getEtapaPatio).
 */
export function isOSEmAberto(os: Pick<OrdemServico, 'status'>): boolean {
  return os.status !== 'concluido' && os.status !== 'cancelado'
}
