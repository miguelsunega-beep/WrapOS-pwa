import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Usuario } from '../hooks/useAuth'
import {
  nomeDoAcesso, permissoesDe, podeAbrir as podeAbrirLista, rotaInicial as rotaInicialLista,
  type Permissao,
} from '../lib/permissoes'

interface PerfilContextType {
  usuario:     Usuario
  /** Dono da loja: tudo liberado, e só ele mexe nos acessos. */
  dono:        boolean
  permissoes:  Permissao[]
  /** "Dono", nome do modelo (Gerente/Atendente/Técnico) ou "Personalizado". */
  nomeAcesso:  string
  pode:        (p: Permissao) => boolean
  podeAbrir:   (rota: string) => boolean
  rotaInicial: string
}

const PerfilContext = createContext<PerfilContextType | null>(null)

/**
 * Permissões de quem está logado. Fica fora do AppContext de propósito: vem
 * do `usuario` que o ProtectedRoute já resolveu.
 */
export function PerfilProvider({ usuario, children }: { usuario: Usuario; children: ReactNode }) {
  const valor = useMemo<PerfilContextType>(() => {
    const dono = usuario.role === 'OWNER'
    const permissoes = permissoesDe(usuario.role, usuario.permissoes)
    return {
      usuario,
      dono,
      permissoes,
      nomeAcesso:  nomeDoAcesso(dono, permissoes),
      pode:        p => permissoes.includes(p),
      podeAbrir:   rota => podeAbrirLista(permissoes, rota),
      rotaInicial: rotaInicialLista(permissoes),
    }
  }, [usuario])

  return <PerfilContext.Provider value={valor}>{children}</PerfilContext.Provider>
}

export function usePerfil(): PerfilContextType {
  const ctx = useContext(PerfilContext)
  if (!ctx) throw new Error('usePerfil precisa estar dentro do PerfilProvider')
  return ctx
}
