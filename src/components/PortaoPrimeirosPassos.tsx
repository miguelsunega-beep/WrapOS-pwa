import { lazy, Suspense, type ReactNode } from 'react'
import { usePrimeirosPassos } from '../hooks/usePrimeirosPassos'

const PrimeirosPassos = lazy(() => import('./PrimeirosPassos').then(m => ({ default: m.PrimeirosPassos })))

/**
 * Conta nova sem serviço passa pela tela de primeiros passos antes de entrar
 * no sistema. Todo o resto (lojas antigas, ou nova que já escolheu serviços)
 * entra direto. Ver usePrimeirosPassos.ts.
 */
export function PortaoPrimeirosPassos({ children }: { children: ReactNode }) {
  const { estado, concluir } = usePrimeirosPassos()

  if (estado === 'verificando') {
    return <div className="flex h-app items-center justify-center text-ui-text font-medium text-sm">Carregando...</div>
  }
  if (estado === 'portao') return <Suspense fallback={null}><PrimeirosPassos onConcluir={concluir} /></Suspense>
  return <>{children}</>
}
