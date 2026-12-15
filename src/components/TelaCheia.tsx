import { ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'

interface TelaCheiaProps {
  aberta: boolean
  onFechar: () => void
  titulo: ReactNode
  /** Botões à direita do título (computador). */
  acoes?: ReactNode
  /** Barra presa embaixo (celular: total + salvar, enviar...). */
  rodape?: ReactNode
  children: ReactNode
}

/**
 * Tela que cobre o app inteiro (formulário e documento do orçamento). Vai
 * direto pro <body> (portal): dentro da página ela ficaria presa à animação
 * de troca de tela do MainLayout. Respeita as áreas seguras do iPhone.
 */
export function TelaCheia({ aberta, onFechar, titulo, acoes, rodape, children }: TelaCheiaProps) {
  useEffect(() => {
    if (!aberta) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [aberta, onFechar])

  return createPortal(
    <AnimatePresence>
      {aberta && (
        <motion.div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col h-app"
          style={{ background: 'var(--wrap-bg)' }}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        >
          <header
            className="shrink-0 flex items-center gap-3 px-3 md:px-5 border-b"
            style={{
              paddingTop: 'var(--safe-top)',
              minHeight: 'calc(56px + var(--safe-top))',
              background: 'var(--wrap-surface)',
              borderColor: 'var(--wrap-border)',
            }}
          >
            <button
              onClick={onFechar}
              aria-label="Fechar"
              className="w-10 h-10 -ml-1 rounded-xl flex items-center justify-center text-gray-500 hover:text-ui-text hover:bg-surface-600 transition-colors shrink-0"
            >
              <X size={20} />
            </button>
            <div className="flex-1 min-w-0">{titulo}</div>
            {acoes && <div className="hidden md:flex items-center gap-2 shrink-0">{acoes}</div>}
          </header>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">{children}</div>

          {rodape && (
            <footer
              className="shrink-0 border-t px-4 pt-3"
              style={{
                paddingBottom: 'calc(12px + var(--safe-bottom))',
                background: 'var(--wrap-surface)',
                borderColor: 'var(--wrap-border)',
              }}
            >
              {rodape}
            </footer>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
