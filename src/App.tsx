import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { ThemeProvider } from './context/ThemeContext'
import { AppProvider } from './context/AppContext'
import { MainLayout }      from './layouts/MainLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { PortaoPrimeirosPassos } from './components/PortaoPrimeirosPassos'
import { RedefinirSenha } from './components/RedefinirSenha'
import { Cadastro } from './components/Cadastro'
import { AceitarConvite } from './components/AceitarConvite'
import { PerfilProvider, usePerfil } from './context/PerfilContext'
import type { Usuario } from './hooks/useAuth'
import { useIsMobile } from './hooks/useBreakpoint'

// Lazy Loading das páginas pesadas (Code Splitting)
const OrdemServico  = lazy(() => import('./pages/OrdemServico').then(m => ({ default: m.OrdemServico })))
const Orcamentos    = lazy(() => import('./pages/Orcamentos').then(m => ({ default: m.Orcamentos })))
const Agendamento   = lazy(() => import('./pages/Agendamento').then(m => ({ default: m.Agendamento })))
const Clientes      = lazy(() => import('./pages/Clientes').then(m => ({ default: m.Clientes })))
const Financeiro    = lazy(() => import('./pages/Financeiro').then(m => ({ default: m.Financeiro })))
const Estoque       = lazy(() => import('./pages/Estoque').then(m => ({ default: m.Estoque })))
const Equipe        = lazy(() => import('./pages/Equipe').then(m => ({ default: m.Equipe })))
const Configuracoes = lazy(() => import('./pages/Configuracoes').then(m => ({ default: m.Configuracoes })))
const Patio         = lazy(() => import('./pages/Patio').then(m => ({ default: m.Patio })))
const Home          = lazy(() => import('./pages/Home').then(m => ({ default: m.Home })))

/** Tela fora do perfil de quem está logado (ex.: técnico abrindo /financeiro) volta pra tela inicial dele. */
function Permitida({ rota, children }: { rota: string; children: ReactNode }) {
  const { podeAbrir, rotaInicial } = usePerfil()
  return podeAbrir(rota) ? <>{children}</> : <Navigate to={rotaInicial} replace />
}

/**
 * usuario.lojaId é o identificador que hoje faz o papel do antigo
 * "perfilId": os hooks `use*Supabase.ts` em AppContext.tsx continuam lendo
 * sessionStorage['wrapos_perfil_ativo'] normalmente, só que agora essa
 * chave é preenchida com a loja do usuário logado em vez de um id
 * escolhido na extinta tela SelecionarPerfil.
 */
function AppAutenticado({ usuario }: { usuario: Usuario }) {
  if (sessionStorage.getItem('wrapos_perfil_ativo') !== usuario.lojaId) {
    sessionStorage.setItem('wrapos_perfil_ativo', usuario.lojaId)
  }

  return (
    <PerfilProvider usuario={usuario}>
    <AppProvider usuarioId={usuario.id} usuarioNome={usuario.nome}>
      {/* Conta nova sem serviço: tela de primeiros passos antes do sistema */}
      <PortaoPrimeirosPassos>
      <Suspense fallback={<div className="flex h-app items-center justify-center text-ui-text font-medium text-sm">Carregando módulo...</div>}>
        <Routes>
          <Route path="/" element={<MainLayout />}>
            <Route index               element={<Permitida rota="/"><Home /></Permitida>} />
            <Route path="patio"        element={<Permitida rota="/patio"><Patio /></Permitida>} />
            <Route path="ordens"       element={<Permitida rota="/ordens"><OrdemServico /></Permitida>} />
            <Route path="orcamentos"   element={<Permitida rota="/orcamentos"><Orcamentos /></Permitida>} />
            <Route path="agendamento"  element={<Permitida rota="/agendamento"><Agendamento /></Permitida>} />
            <Route path="clientes"     element={<Permitida rota="/clientes"><Clientes /></Permitida>} />
            <Route path="financeiro"   element={<Permitida rota="/financeiro"><Financeiro /></Permitida>} />
            <Route path="estoque"      element={<Permitida rota="/estoque"><Estoque /></Permitida>} />
            <Route path="equipe"       element={<Permitida rota="/equipe"><Equipe /></Permitida>} />
            <Route path="configuracoes" element={<Permitida rota="/configuracoes"><Configuracoes usuarioRole={usuario.role} /></Permitida>} />
            {/* Legacy redirects */}
            <Route path="operacional"  element={<Navigate to="/patio"         replace />} />
            <Route path="relatorios"   element={<Navigate to="/financeiro"    replace />} />
            <Route path="garantia"     element={<Navigate to="/clientes"      replace />} />
            <Route path="precificacao" element={<Navigate to="/configuracoes" replace />} />
            <Route path="metas"        element={<Navigate to="/equipe"        replace />} />
            <Route path="avisos"       element={<Navigate to="/patio"         replace />} />
          </Route>
        </Routes>
      </Suspense>
      </PortaoPrimeirosPassos>
    </AppProvider>
    </PerfilProvider>
  )
}

/**
 * /redefinir-senha fica FORA do ProtectedRoute de propósito: o link do
 * email de recuperação abre uma sessão do Supabase Auth como outra
 * qualquer, e ProtectedRoute trataria isso como login normal (levando pra
 * dentro do app, sem lugar pra digitar a senha nova). RedefinirSenha.tsx
 * já se auto-protege: só libera o formulário depois de observar o evento
 * PASSWORD_RECOVERY do próprio Supabase, então navegar direto pra essa
 * rota sem vir do link do email não abre a troca de senha.
 *
 * /cadastro também fica FORA do ProtectedRoute, pelo motivo oposto: é
 * intencionalmente pública (cadastro self-serve, ver migration 023 e
 * Cadastro.tsx) — quem abre essa rota ainda não tem sessão nenhuma.
 *
 * /convite/:token é pública pelo mesmo motivo: é o link que o dono manda pro
 * funcionário criar a conta dele dentro da loja (migration 028).
 */
export default function App() {
  const isMobile = useIsMobile()

  return (
    <ThemeProvider>
      {/* Celular: avisos no topo — embaixo eles tampavam a barra e os botões das janelas */}
      <Toaster
        position={isMobile ? 'top-center' : 'bottom-right'}
        mobileOffset={{ top: 'calc(10px + var(--safe-top))' }}
        toastOptions={{
          style: {
            background: 'var(--surface-700)',
            border: '1px solid var(--ui-border)',
            color: 'var(--ui-text)',
            fontSize: '13px',
          },
        }}
      />
      <BrowserRouter>
        <Routes>
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          <Route path="/cadastro" element={<Cadastro />} />
          <Route path="/convite/:token" element={<AceitarConvite />} />
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                {usuario => <AppAutenticado usuario={usuario} />}
              </ProtectedRoute>
            }
          />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  )
}
