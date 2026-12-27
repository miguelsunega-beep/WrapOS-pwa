import { useEffect, useState } from 'react'

// ── breakpoint com 3 faixas: mobile / tablet / desktop ──────────
export type Breakpoint = 'mobile' | 'tablet' | 'desktop'

function getBreakpoint(w: number): Breakpoint {
  if (w < 768) return 'mobile'
  if (w < 1024) return 'tablet'
  return 'desktop'
}

export function useBreakpoint(): Breakpoint {
  const [bp, setBp] = useState<Breakpoint>(
    () => (typeof window !== 'undefined' ? getBreakpoint(window.innerWidth) : 'desktop'),
  )
  useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>
    const onResize = () => {
      clearTimeout(timeoutId)
      timeoutId = setTimeout(() => setBp(getBreakpoint(window.innerWidth)), 150)
    }
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      clearTimeout(timeoutId)
    }
  }, [])
  return bp
}

/** Celular (< 768px, mesmo corte do `md:` do Tailwind). */
export function useIsMobile(): boolean {
  return useBreakpoint() === 'mobile'
}

/** Tela de toque (celular ou tablet, no navegador ou no atalho): lá a folha sai em PDF, pela janela de compartilhar. */
export const telaDeToque = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
