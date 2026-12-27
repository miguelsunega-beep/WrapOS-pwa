import { createContext, useContext } from 'react'

export interface AcoesChecklist {
  /** Abre o checklist da OS por cima do que estiver na tela. (Quem acabou de criar a OS só sabe o número.) */
  abrir: (alvo: { osId: string } | { numero: number }) => void
  /** Imprime a folha: da OS (já com os dados) ou em branco, pra prancheta. */
  imprimir: (osId?: string) => void
}

/** Checklist a partir de qualquer tela. Quem desenha é o MainLayout, uma vez só. */
export const JanelaChecklistContext = createContext<AcoesChecklist>({ abrir: () => {}, imprimir: () => {} })
export const useJanelaChecklist = () => useContext(JanelaChecklistContext)
