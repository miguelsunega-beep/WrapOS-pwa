import { UserX } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

/** O dono tirou o acesso desta pessoa (Equipe → Acessos). */
export function AcessoDesativado() {
  const { user, signOut } = useAuth()

  return (
    <div className="min-h-app bg-surface-900 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm bg-surface-800 border border-ui-border rounded-2xl p-6 sm:p-7 text-center">
        <div className="w-12 h-12 mx-auto mb-4 bg-surface-600 rounded-xl flex items-center justify-center">
          <UserX size={22} className="text-gray-500" />
        </div>

        <h1 className="text-lg font-bold text-ui-text mb-1.5">Seu acesso foi desativado</h1>
        <p className="text-gray-500 text-sm mb-6">
          O responsável pela loja tirou seu acesso ao WrapOS. Se for engano, é só falar com ele.
        </p>

        {user?.email && <p className="text-xs text-gray-600 mb-5 break-all">{user.email}</p>}

        <button
          onClick={signOut}
          className="w-full py-2.5 text-sm font-semibold bg-accent text-white rounded-xl hover:opacity-90 transition-all"
        >
          Sair
        </button>
      </div>
    </div>
  )
}
