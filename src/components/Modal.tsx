import { ReactNode, useEffect } from 'react'
import { X } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

const sizes = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
}

export function Modal({ isOpen, onClose, title, children, size = 'md' }: ModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    if (isOpen) {
      document.addEventListener('keydown', onKey)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [isOpen, onClose])

  return (
    <AnimatePresence>
      {isOpen && (
        // No computador, janela mais alta que a tela rola junto com o fundo
        // (antes ficava cortada em cima e embaixo, sem como chegar nos botões).
        // Janela curta continua centralizada como sempre.
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <motion.div
            className="fixed inset-0 bg-black/65 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
          />
          <div className="relative min-h-full flex items-center justify-center modal-overlay-safe pointer-events-none">
          <motion.div
            className={`relative pointer-events-auto max-md:flex max-md:flex-col modal-panel-mobile bg-surface-800 border border-ui-border rounded-2xl shadow-2xl w-full ${sizes[size]}`}
            style={{ borderColor: 'var(--wrap-border2)' }}
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-ui-border shrink-0">
              <h2 className="text-[15px] font-semibold text-ui-text">{title}</h2>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg hover:bg-surface-700 text-gray-500 hover:text-ui-text transition-colors"
              >
                <X size={15} />
              </button>
            </div>
            {/* No celular o corpo rola por dentro (o painel tem altura máxima); no desktop fica como sempre foi */}
            <div className="p-6 max-md:overflow-y-auto max-md:min-h-0">{children}</div>
          </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  )
}
