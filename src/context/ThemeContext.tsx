import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

type Theme = 'dark' | 'light'

interface ThemeCtx {
  theme: Theme
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeCtx>({} as ThemeCtx)

// Chave nova (a antiga era 'wrapos_theme'): no visual novo todo mundo começa no
// claro, inclusive quem já tinha 'dark' salvo. Quem preferir o escuro troca no botão.
const CHAVE_TEMA = 'wrapos_tema_v2'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    return (localStorage.getItem(CHAVE_TEMA) as Theme) ?? 'light'
  })

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    localStorage.setItem(CHAVE_TEMA, theme)

    // Safari no iPhone pinta a área da barra de status/endereço com o
    // theme-color: acompanha a cor do fundo do tema atual.
    const surface = getComputedStyle(root).getPropertyValue('--wrap-bg').trim()
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', surface || (theme === 'dark' ? '#101217' : '#f1f2f5'))
  }, [theme])

  const toggleTheme = () => setTheme(t => (t === 'dark' ? 'light' : 'dark'))

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
