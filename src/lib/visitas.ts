import { diasDesde } from './dateUtils'
import { isOSEmAberto } from './osStatus'
import type { Agendamento, Cliente, OrdemServico } from '../types'

/** Última vez que um carro do cliente passou pela loja ('' = nunca). */
export const ultimaVisita = (ordens: OrdemServico[], clienteId: string): string =>
  ordens
    .filter(o => o.clienteId === clienteId && o.status !== 'cancelado')
    .map(o => o.dataFinalizacao ?? o.dataCriacao)
    .sort()
    .pop() ?? ''

/** Veio, faz mais de 30 dias que não volta e não tem nada marcado: é quem vale chamar. */
export const valeChamar = (
  c: Cliente, ultima: string, ordens: OrdemServico[], agendamentos: Agendamento[], hoje: string,
): boolean =>
  (c.status ?? 'ativo') === 'ativo' && ultima !== '' && diasDesde(ultima, hoje) > 30
  && !ordens.some(o => o.clienteId === c.id && isOSEmAberto(o))
  && !agendamentos.some(a => a.clienteId === c.id && a.data >= hoje)
