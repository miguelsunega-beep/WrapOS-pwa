import { useRef, useState } from 'react'

/**
 * Como useState, mas espelha o valor em sessionStorage a cada mudança e restaura
 * automaticamente ao montar. Existe porque páginas são desmontadas pelo React Router
 * a cada troca de rota (App.tsx troca o <Outlet/> inteiro) — um modal/formulário com
 * estado só em useState local perde tudo ao navegar para outra tela e voltar, e o
 * mesmo acontece se o navegador/PWA recarregar a página em segundo plano no mobile.
 * sessionStorage (não localStorage) é proposital: o rascunho sobrevive à navegação e
 * a esse reload em segundo plano, mas some ao fechar a aba — não fica "assombrando"
 * o usuário com um formulário preenchido dias depois.
 */
export function useDraftState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(key)
      if (raw !== null) return JSON.parse(raw) as T
    } catch {
      // rascunho corrompido/ilegível — ignora e cai no valor inicial
    }
    return initial instanceof Function ? initial() : initial
  })

  // Valor mais recente (inclui mudanças feitas neste mesmo clique, antes do React redesenhar).
  const atual = useRef(value)
  atual.current = value

  // Grava no sessionStorage NA HORA, fora do updater do setState: o updater só
  // roda no próximo desenho, e se a tela fechar antes (ex.: fechar o orçamento e
  // navegar pra OS no mesmo clique) o rascunho velho ficava gravado e reabria
  // depois. Mesmo cuidado do ajuste de estoque (ver CLAUDE.md, Estoque).
  const update = (next: T | ((prev: T) => T)) => {
    const resolved = next instanceof Function ? (next as (p: T) => T)(atual.current) : next
    atual.current = resolved
    try { sessionStorage.setItem(key, JSON.stringify(resolved)) } catch {
      // sessionStorage indisponível (modo privado, quota) — segue só em memória
    }
    setValue(resolved)
  }

  const clearDraft = () => {
    try { sessionStorage.removeItem(key) } catch { /* ignore */ }
  }

  return [value, update, clearDraft] as const
}
