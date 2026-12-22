import { isoLocal } from './dateUtils'

/** Períodos dos Relatórios, sempre com um pedaço igual de antes pra comparar. */
export type Periodo = 'mes' | 'mes_passado' | 'trimestre' | 'ano'

export const PERIODO_LABEL: Record<Periodo, string> = {
  mes:         'Este mês',
  mes_passado: 'Mês passado',
  trimestre:   '3 meses',
  ano:         'Ano',
}

export interface Intervalo {
  de: string; ate: string
  /** Mesmo tamanho, logo antes: "dias 1 a 22" compara com "dias 1 a 22" do mês passado. */
  antesDe: string; antesAte: string
  /** Completa "12% a mais que…". */
  antes: string
}

const iso = isoLocal
const primeiroDia = (ano: number, mes: number) => iso(new Date(ano, mes, 1, 12))
const ultimoDia   = (ano: number, mes: number) => iso(new Date(ano, mes + 1, 0, 12))
/** Dia 31 num mês de 30 vira o dia 30. */
const mesmoDia = (ano: number, mes: number, dia: number) =>
  iso(new Date(ano, mes, Math.min(dia, new Date(ano, mes + 1, 0).getDate()), 12))
const nomeMes = (ano: number, mes: number) => new Date(ano, mes, 1).toLocaleDateString('pt-BR', { month: 'long' })

export function intervalo(p: Periodo, hoje: string): Intervalo {
  const [ano, mes1, dia] = hoje.split('-').map(Number)
  const mes = mes1 - 1
  switch (p) {
    case 'mes_passado': return {
      de: primeiroDia(ano, mes - 1), ate: ultimoDia(ano, mes - 1),
      antesDe: primeiroDia(ano, mes - 2), antesAte: ultimoDia(ano, mes - 2),
      antes: `que em ${nomeMes(ano, mes - 2)}`,
    }
    case 'trimestre': return {
      de: primeiroDia(ano, mes - 2), ate: hoje,
      antesDe: primeiroDia(ano, mes - 5), antesAte: mesmoDia(ano, mes - 3, dia),
      antes: 'que nos 3 meses antes',
    }
    case 'ano': return {
      de: primeiroDia(ano, 0), ate: hoje,
      antesDe: primeiroDia(ano - 1, 0), antesAte: mesmoDia(ano - 1, mes, dia),
      antes: `que em ${ano - 1} até aqui`,
    }
    default: return {
      de: primeiroDia(ano, mes), ate: hoje,
      antesDe: primeiroDia(ano, mes - 1), antesAte: mesmoDia(ano, mes - 1, dia),
      antes: `que em ${nomeMes(ano, mes - 1)} até o dia ${dia}`,
    }
  }
}

export const dentro = (data: string | undefined | null, de: string, ate: string) => !!data && data >= de && data <= ate
