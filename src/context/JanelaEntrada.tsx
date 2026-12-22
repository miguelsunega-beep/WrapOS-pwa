import { createContext, useContext } from 'react'

/** O que abrir: a entrada de um carro ou um horário na agenda (é a mesma janela). */
export interface PedidoEntrada {
  modo: 'entrada' | 'agenda'
  /** Entrada: a OS nasce desse agendamento. Agenda: é ele que está sendo mudado. */
  agendamentoId?: string
  /** Já vem com o carro desse cliente (se ele tem mais de um, mostra só os dele pra escolher). */
  clienteId?: string
  /** Já vem com esse carro. */
  veiculoId?: string
  /** Agenda: dia e hora já marcados. */
  data?: string
  hora?: string
}

/** Abre a janela a partir de qualquer tela. Quem desenha é o MainLayout, uma vez só. */
export const JanelaEntradaContext = createContext<(p: PedidoEntrada) => void>(() => {})
export const useAbrirEntrada = () => useContext(JanelaEntradaContext)
