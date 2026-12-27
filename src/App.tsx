import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { RelogioDosAvisos } from './lib/avisos'
import { ThemeProvider } from './context/ThemeContext'
import { AppProvider } from './context/AppContext'
import { MainLayout }      from './layouts/MainLayout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { PortaoPrimeirosPassos } from './components/PortaoPrimeirosPassos'
import { PortaoAssinatura } from './components/PortaoAssinatura'
import { RedefinirSenha } from './components/RedefinirSenha'
import { PerfilProvider, usePerfil } from './context/PerfilContext'
import type { Usuario } from './hooks/useAuth'
import { useIsMobile } from './hooks/useBreakpoint'
import { EsqueletoTela } from './components/Esqueleto'
import { useCarregado } from './lib/dadosDaLoja'

/** Cada página é baixada quando alguém abre; as outras vêm depois, com o app parado (ver baixarOResto). */
const PAGINAS = {
  '/':              () => import('./pages/Home').then(m => ({ default: m.Home })),
  '/patio':         () => import('./pages/Patio').then(m => ({ default: m.Patio })),
  '/ordens':        () => import('./pages/OrdemServico').then(m => ({ default: m.OrdemServico })),
  '/agendamento':   () => import('./pages/Agendamento').then(m => ({ default: m.Agendamento })),
  '/clientes':      () => import('./pages/Clientes').then(m => ({ default: m.Clientes })),
  '/orcamentos':    () => import('./pages/Orcamentos').then(m => ({ default: m.Orcamentos })),
  '/estoque':       () => import('./pages/Estoque').then(m => ({ default: m.Estoque })),
  '/financeiro':    () => import('./pages/Financeiro').then(m => ({ default: m.Financeiro })),
  '/equipe':        () => import('./pages/Equipe').then(m => ({ default: m.Equipe })),
  '/configuracoes': () => import('./pages/Configuracoes').then(m => ({ default: m.Configuracoes })),
}
// Só pra quem está criando conta. (RedefinirSenha não pode ser assim: ela lê o # do endereço no primeiro instante.)
const Cadastro       = lazy(() => import('./components/Cadastro').then(m => ({ default: m.Cadastro })))
const AceitarConvite = lazy(() => import('./components/AceitarConvite').then(m => ({ default: m.AceitarConvite })))
const PainelLojas    = lazy(() => import('./pages/PainelLojas').then(m => ({ default: m.PainelLojas })))

const Home          = lazy(PAGINAS['/'])
const Patio         = lazy(PAGINAS['/patio'])
const OrdemServico  = lazy(PAGINAS['/ordens'])
const Agendamento   = lazy(PAGINAS['/agendamento'])
const Clientes      = lazy(PAGINAS['/clientes'])
const Orcamentos    = lazy(PAGINAS['/orcamentos'])
const Estoque       = lazy(PAGINAS['/estoque'])
const Financeiro    = lazy(PAGINAS['/financeiro'])
const Equipe        = lazy(PAGINAS['/equipe'])
const Configuracoes = lazy(PAGINAS['/configuracoes'])

/** Baixa as outras páginas uma a uma, depois que a primeira já está na tela: trocar de aba fica instantâneo. */
let baixou = false
async function baixarOResto() {
  if (baixou) return
  baixou = true
  for (const baixar of Object.values(PAGINAS)) {
    await new Promise(r => setTimeout(r, 150))
    try { await baixar() } catch { return /* sem internet: baixa quando a pessoa abrir */ }
  }
}

/** Listas que cada tela precisa ter em mãos antes de aparecer. */
const PRECISA: Record<string, string[]> = {
  '/':            ['ordens_servico', 'veiculos', 'clientes', 'lancamentos_financeiro', 'agendamentos', 'metas'],
  '/patio':       ['ordens_servico', 'veiculos', 'clientes'],
  '/ordens':      ['ordens_servico', 'veiculos', 'clientes'],
  '/agendamento': ['agendamentos', 'ordens_servico', 'veiculos', 'clientes', 'servicos'],
  '/clientes':    ['clientes', 'veiculos', 'ordens_servico'],
  '/financeiro':  ['lancamentos_financeiro', 'ordens_servico'],
  '/estoque':     ['produtos'],
  '/equipe':      ['instaladores', 'ordens_servico'],
}

/**
 * Tela fora do perfil de quem está logado (ex.: técnico abrindo /financeiro)
 * volta pra tela inicial dele. A que pode abrir espera os dados dela chegarem.
 */
function Permitida({ rota, children }: { rota: keyof typeof PAGINAS; children: ReactNode }) {
  const { podeAbrir, rotaInicial } = usePerfil()
  const pode = podeAbrir(rota)
  const pronta = useCarregado(...(PRECISA[rota] ?? []))

  // A página vem junto com os dados, não depois deles
  useEffect(() => { if (pode) void PAGINAS[rota]().catch(() => {}) }, [pode, rota])
  useEffect(() => {
    if (!pronta) return
    const t = setTimeout(() => { void baixarOResto() }, 1200)
    return () => clearTimeout(t)
  }, [pronta])

  if (!pode) return <Navigate to={rotaInicial} replace />
  // A página já monta por baixo enquanto os dados vêm: quando chegam, é só mostrar
  return (
    <>
      {!pronta && <EsqueletoTela />}
      <div style={{ display: pronta ? 'contents' : 'none' }}>{children}</div>
    </>
  )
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
    {/* Teste grátis: avisos e, no fim, a tela dos planos */}
    <PortaoAssinatura>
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
    </PortaoAssinatura>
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
 *
 * /painel é a tela de quem administra o WrapOS (migration 033): pede login e o
 * banco só responde pra quem está em `administradores`.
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
            fontFamily: 'Manrope, system-ui, sans-serif',
            fontSize: '14px',
          },
        }}
      />
      <RelogioDosAvisos />
      <BrowserRouter>
        <Routes>
          <Route path="/redefinir-senha" element={<RedefinirSenha />} />
          <Route path="/cadastro" element={<Suspense fallback={null}><Cadastro /></Suspense>} />
          <Route path="/convite/:token" element={<Suspense fallback={null}><AceitarConvite /></Suspense>} />
          <Route path="/painel" element={<ProtectedRoute>{() => <Suspense fallback={null}><PainelLojas /></Suspense>}</ProtectedRoute>} />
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
