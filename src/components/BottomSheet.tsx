import { ReactNode, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'

interface BottomSheetProps {
  aberto:   boolean
  onFechar: () => void
  titulo:   string
  children: ReactNode
}

/**
 * Folha do celular que sobe por cima da tela e encosta na barra de baixo
 * (a barra continua visível e clicável — ver BarraMobile.tsx).
 */
export function BottomSheet({ aberto, onFechar, titulo, children }: BottomSheetProps) {
  useEffect(() => {
    if (!aberto) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onFechar() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [aberto, onFechar])

  return (
    <AnimatePresence>
      {aberto && (
        <>
          <motion.div
            key="fundo"
            className="fixed inset-0 z-40 bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onFechar}
          />
          <motion.div
            key="folha"
            role="dialog"
            aria-modal="true"
            aria-label={titulo}
            className="fixed left-0 right-0 z-[42] rounded-t-3xl px-4 pt-5 pb-9 overflow-y-auto"
            style={{
              background: 'var(--wrap-surface)',
              bottom: 'calc(var(--barra-altura) + var(--safe-bottom))',
              maxHeight: 'calc(100% - var(--barra-altura) - var(--safe-bottom) - var(--safe-top) - 24px)',
            }}
            initial={{ y: '110%' }}
            animate={{ y: 0 }}
            exit={{ y: '110%' }}
            transition={{ type: 'tween', duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <h2 className="text-lg font-extrabold tracking-tight text-ui-text mb-3.5">{titulo}</h2>
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
