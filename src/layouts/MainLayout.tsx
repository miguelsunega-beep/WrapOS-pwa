import { lazy, useState, useEffect, Suspense, CSSProperties } from 'react'
import { hexToRgb, corDaLoja, coresDoTema } from '../utils/colors'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ClipboardList, FileText, Calendar, Users,
  DollarSign, Package, UserCheck, Settings,
  LogOut, Bell, Sun, Moon, ChevronLeft, ChevronRight, Car,
  Search, Plus, AlertCircle, Home,
} from 'lucide-react'
import { useApp }   from '../context/AppContext'
import { useHoje }  from '../hooks/useHoje'
import { nomeCarro } from '../lib/carro'
import { isOSAtrasada } from '../lib/osStatus'
import { textoPrazo } from '../lib/proximoPasso'
import { useCarregado } from '../lib/dadosDaLoja'
import { useTheme } from '../context/ThemeContext'
import { useAuth }  from '../hooks/useAuth'
import { usePerfil } from '../context/PerfilContext'
import { useBreakpoint } from '../hooks/useBreakpoint'
import { CamadaChecklist } from '../components/CamadaChecklist'
import { JanelaEntradaContext, type PedidoEntrada } from '../context/JanelaEntrada'
import { useDraftState } from '../hooks/useDraftState'
import { EsqueletoTela } from '../components/Esqueleto'
import { BarraMobile }      from '../components/BarraMobile'

// ── Nav structure ────────────────────────────────────────────────

interface NavItem {
  to: string
  label: string
  icon: React.ElementType
  end?: boolean
  badgeKey?: 'estoque' | 'avisos'
}

interface NavGroup {
  label: string | null
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'OPERAÇÃO',
    items: [
      { to: '/',      label: 'Início', icon: Home, end: true },
      { to: '/patio', label: 'Pátio',  icon: Car,  end: true },
    ],
  },
  {
    label: 'GESTÃO',
    items: [
      { to: '/ordens',      label: 'Ordens de Serviço', icon: ClipboardList                    },
      { to: '/orcamentos',  label: 'Orçamentos',         icon: FileText                         },
      { to: '/agendamento', label: 'Agenda',             icon: Calendar                         },
      { to: '/clientes',    label: 'Clientes',           icon: Users                            },
      { to: '/financeiro',  label: 'Financeiro',         icon: DollarSign                       },
      { to: '/estoque',     label: 'Estoque',            icon: Package, badgeKey: 'estoque'     },
    ],
  },
  {
    label: 'NEGÓCIO',
    items: [
      { to: '/equipe', label: 'Equipe', icon: UserCheck },
    ],
  },
  {
    label: 'SISTEMA',
    items: [
      { to: '/configuracoes', label: 'Configurações', icon: Settings },
    ],
  },
]

const CheckinRapido   = lazy(() => import('../components/CheckinRapido').then(m => ({ default: m.CheckinRapido })))
const SearchSpotlight = lazy(() => import('../components/SearchSpotlight').then(m => ({ default: m.SearchSpotlight })))

// ── Styles ───────────────────────────────────────────────────────

const sidebarBg: CSSProperties     = { background: 'var(--wrap-surface)', borderRight: '1px solid var(--wrap-border)' }
const topbarStyle: CSSProperties   = { background: 'var(--wrap-surface)', borderBottom: '1px solid var(--wrap-border)', height: 52 }
// iPhone: topo e fundo ganham a área segura (barra de status / barra de gestos) — 0 fora do atalho da tela inicial
const topbarMobileStyle: CSSProperties = { borderBottom: '1px solid var(--wrap-border)', height: 'calc(52px + var(--safe-top))', paddingTop: 'var(--safe-top)' }
const rootStyle: CSSProperties     = { background: 'var(--wrap-bg)', color: 'var(--wrap-text)', paddingLeft: 'var(--safe-left)', paddingRight: 'var(--safe-right)' }
const mutedText: CSSProperties     = { color: 'var(--wrap-muted)' }
const wrapText: CSSProperties      = { color: 'var(--wrap-text)' }
const accentText: CSSProperties    = { color: 'var(--wrap-accent)' }
function activeItemStyle(): CSSProperties {
  return {
    backgroundColor: 'rgb(var(--wrap-accent-fundo-rgb) / 0.12)',
    borderLeftColor: 'var(--wrap-accent)',
    color: 'var(--wrap-accent)',
  }
}
function inactiveItemStyle(): CSSProperties {
  return { borderLeftColor: 'transparent' }
}

// ── Component ────────────────────────────────────────────────────

export function MainLayout() {
  const { configuracoes, produtos, ordens, veiculos } = useApp()
  const hoje = useHoje()
  const { theme, toggleTheme } = useTheme()
  const { user, signOut } = useAuth()
  const { usuario, nomeAcesso, pode, podeAbrir, rotaInicial } = usePerfil()
  // Busca rápida acha clientes e OS: só pra quem vê um dos dois
  const temBusca = pode('clientes') || pode('os')
  const location  = useLocation()
  const navigate  = useNavigate()

  const breakpoint = useBreakpoint()
  const isMobile  = breakpoint === 'mobile'
  const isTablet  = breakpoint === 'tablet'

  const [collapsed,     setCollapsed]     = useState(() =>
    localStorage.getItem('wrapos_sidebar_collapsed') === 'true',
  )

  // tablet: sidebar sempre colapsada (desktop reduzido)
  const sidebarCollapsed = isTablet || collapsed
  // Rascunho: se o iPhone recarregar o app com a janela aberta, ela volta aberta
  const [pedido, setPedido] = useDraftState<PedidoEntrada | null>(`wrapos_draft_entrada_${usuario.lojaId}`, null)
  const [bellOpen,      setBellOpen]      = useState(false)
  const [spotlightOpen, setSpotlightOpen] = useState(false)

  // As duas janelas não pesam na abertura do app: são baixadas depois que a primeira tela já
  // apareceu, ou na hora se a pessoa tocar antes
  const dadosProntos = useCarregado('ordens_servico', 'veiculos', 'clientes')
  const [baixarJanelas, setBaixarJanelas] = useState(false)
  useEffect(() => {
    if (!dadosProntos) return
    const t = setTimeout(() => setBaixarJanelas(true), 900)
    return () => clearTimeout(t)
  }, [dadosProntos])
  const janelas = baixarJanelas || pedido !== null || spotlightOpen

  // ── Inject dynamic accent color ──────────────────────────────
  useEffect(() => {
    const { texto, fundo } = coresDoTema(corDaLoja(configuracoes.corPrimaria), theme)
    const raiz = document.documentElement.style
    raiz.setProperty('--wrap-accent', texto)
    raiz.setProperty('--wrap-accent-rgb', hexToRgb(texto))
    raiz.setProperty('--wrap-accent-fundo', fundo)
    raiz.setProperty('--wrap-accent-fundo-rgb', hexToRgb(fundo))
  }, [configuracoes.corPrimaria, theme])

  // ── Ctrl+K / Cmd+K → spotlight ───────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k' && temBusca) {
        e.preventDefault()
        setSpotlightOpen(o => !o)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [temBusca])

  // ── Avisos ────────────────────────────────────────────────────
  const estoqueCritico  = produtos.filter(p => p.quantidade <= p.minimo)
  const atrasadas       = ordens.filter(o => isOSAtrasada(o))

  type AlertItem = { id: string; text: string; sub: string; grave?: boolean; to: string; state?: Record<string, string> }
  const allAlerts: AlertItem[] = [
    ...atrasadas.map(o => ({
      id: o.id, grave: true,
      text: nomeCarro(veiculos.find(v => v.id === o.veiculoId)),
      sub:  `${textoPrazo(o, hoje).texto} · OS ${o.numero}`,
      to: podeAbrir('/ordens') ? '/ordens' : '/patio', state: { openOSId: o.id },
    })),
    ...estoqueCritico.map(p => ({ id: p.id, text: p.nome, sub: 'acabando no estoque', to: '/estoque' })),
    // Aviso de garantia vencendo escondido junto com a garantia (dez/2026)
  ].filter(a => podeAbrir(a.to))
  // Bolinha vermelha só pro que é urgente (carro atrasado): com o estoque junto, ela
  // ficava acesa o tempo todo e ninguém mais olhava. O estoque tem o próprio número.
  const temUrgente = atrasadas.length > 0

  // Menu só com as telas do perfil de quem está logado
  const navGroups = NAV_GROUPS
    .map(g => ({ ...g, items: g.items.filter(i => podeAbrir(i.to)) }))
    .filter(g => g.items.length > 0)

  const navBadges: Record<string, number> = {}
  if (estoqueCritico.length  > 0) navBadges['/estoque'] = estoqueCritico.length

  // ── Sidebar helpers ───────────────────────────────────────────
  const avatar = configuracoes.nomeLoja
    .split(' ')
    .map(w => w[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev
      localStorage.setItem('wrapos_sidebar_collapsed', String(next))
      return next
    })
  }

  // ── Render ────────────────────────────────────────────────────
  return (
    <CamadaChecklist>
    <div className="app-raiz flex h-app overflow-hidden" style={rootStyle}>

      {/* ══════════════════════ SIDEBAR (desktop only) ══════════════════════ */}
      {/* Mudança 4: sidebar só no desktop */}
      {!isMobile && (
        <aside
          style={{ ...sidebarBg, width: sidebarCollapsed ? 56 : 220 }}
          className="flex flex-col shrink-0 transition-[width] duration-200 ease-in-out overflow-hidden"
        >
          {/* Logo */}
          <button
            onClick={() => navigate(rotaInicial)}
            style={{ borderBottom: '1px solid var(--wrap-border)', minHeight: 52 }}
            className="flex items-center gap-2.5 px-3 hover:bg-[var(--wrap-surface2)] transition-colors w-full text-left shrink-0"
          >
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.15)' }}
            >
              <Car size={14} style={accentText} />
            </div>
            {!sidebarCollapsed && (
              <span className="flex items-baseline gap-0 font-display font-bold text-[17px] tracking-tight whitespace-nowrap">
                <span style={wrapText}>Wrap</span>
                <span style={accentText}>OS</span>
              </span>
            )}
          </button>

          {/* Nav — em tela baixa (notebook) aperta um pouco pra caber inteiro, sem rolar */}
          <nav className="flex-1 overflow-y-auto overflow-x-hidden py-2 [@media(max-height:690px)]:py-1">
            {navGroups.map((group, gi) => (
              <div key={gi} className={gi > 0 ? 'mt-3 [@media(max-height:690px)]:mt-1.5' : ''}>
                {group.label && !sidebarCollapsed && (
                  <p
                    className="px-3 py-1 [@media(max-height:690px)]:py-0.5 text-[11px] font-semibold tracking-wider uppercase"
                    style={mutedText}
                  >
                    {group.label}
                  </p>
                )}
                {group.label && sidebarCollapsed && <div className="my-1.5 mx-2.5 h-px" style={{ background: 'var(--wrap-border)' }} />}

                <div className="space-y-0.5 px-1.5">
                  {group.items.map(item => {
                    const badge = item.badgeKey ? (navBadges[item.to] ?? 0) : 0
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        end={!!item.end}
                        title={sidebarCollapsed ? item.label : undefined}
                        style={({ isActive }) =>
                          isActive ? activeItemStyle() : inactiveItemStyle()
                        }
                        className={({ isActive }) =>
                          [
                            'flex items-center py-1.5 [@media(max-height:690px)]:py-1 text-[13px] font-medium transition-colors border-l-2 rounded-r-lg',
                            sidebarCollapsed ? 'justify-center px-0 w-full' : 'gap-2.5 px-2.5',
                            isActive
                              ? ''
                              : 'hover:bg-[var(--wrap-surface2)] hover:text-[var(--wrap-text)] text-[var(--wrap-muted)]',
                          ].join(' ')
                        }
                      >
                        <item.icon size={15} className="shrink-0" />
                        {!sidebarCollapsed && (
                          <>
                            <span className="truncate flex-1">{item.label}</span>
                            {badge > 0 && (
                              <span className="ml-auto min-w-[18px] h-[18px] rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center px-1">
                                {badge}
                              </span>
                            )}
                          </>
                        )}
                        {sidebarCollapsed && badge > 0 && (
                          <span className="absolute top-0 right-0 w-1.5 h-1.5 rounded-full bg-red-500" />
                        )}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            ))}
          </nav>

          {/* Footer */}
          <div style={{ borderTop: '1px solid var(--wrap-border)' }}>
            {!sidebarCollapsed ? (
              <div className="p-3 flex items-center gap-2">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-[11px] font-bold"
                  style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.14)', color: 'var(--wrap-accent)' }}
                >
                  {avatar}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold truncate" style={wrapText}>{configuracoes.nomeLoja}</p>
                  <p className="text-[12px] truncate" style={mutedText}>{configuracoes.cidade}</p>
                </div>
              </div>
            ) : (
              <div className="py-2 flex flex-col items-center gap-2">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold"
                  style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.14)', color: 'var(--wrap-accent)' }}
                >
                  {avatar}
                </div>
              </div>
            )}

            {/* Conta logada (Supabase Auth) */}
            <div
              className={`px-3 py-2 flex items-center gap-2 ${sidebarCollapsed ? 'justify-center' : ''}`}
              style={{ borderTop: '1px solid var(--wrap-border)' }}
            >
              {!sidebarCollapsed && (
                <div className="min-w-0 flex-1" title={user?.email ?? undefined}>
                  <p className="text-[11px] font-semibold truncate" style={wrapText}>
                    {usuario.nome} <span className="font-medium" style={mutedText}>· {nomeAcesso}</span>
                  </p>
                  <p className="text-[12px] truncate" style={mutedText}>{user?.email}</p>
                </div>
              )}
              <button
                onClick={signOut}
                title={sidebarCollapsed ? (user?.email ? `Sair (${user.email})` : 'Sair da conta') : 'Sair da conta'}
                aria-label="Sair da conta"
                className="w-8 h-8 -mr-1 flex items-center justify-center rounded hover:bg-[var(--wrap-surface2)] transition-colors shrink-0"
                style={mutedText}
              >
                <LogOut size={15} />
              </button>
            </div>

            {/* Collapse toggle */}
            {!isTablet && (
              <button
                onClick={toggleCollapsed}
                className="w-full flex items-center justify-center py-2 hover:bg-[var(--wrap-surface2)] transition-colors"
                style={{ ...mutedText, borderTop: '1px solid var(--wrap-border)' }}
                title={sidebarCollapsed ? 'Expandir menu' : 'Recolher menu'}
              >
                {sidebarCollapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
              </button>
            )}
          </div>
        </aside>
      )}

      {/* ══════════════════ MAIN COLUMN ══════════════════════ */}
      <div className="flex flex-col flex-1 min-w-0">

        {/* ─────────── TOPBAR (desktop only) ─────────── */}
        {/* Mudança 5: topbar só no desktop */}
        {!isMobile && (
          <header
            style={topbarStyle}
            className="flex items-center gap-4 px-5 shrink-0"
          >
            {/* Search → opens spotlight (só pra quem vê clientes ou OS) */}
            {temBusca ? <button
              className="flex-1 max-w-md mr-auto flex items-center gap-2.5 px-3.5 h-9 rounded-[10px] text-[13px] transition-colors text-left"
              style={{ background: 'var(--wrap-surface2)', border: '1px solid var(--wrap-border)', color: 'var(--wrap-muted)' }}
              onClick={() => setSpotlightOpen(true)}
            >
              <Search size={15} />
              <span>Buscar placa, cliente, carro ou OS</span>
              <kbd className="ml-auto text-[11px] px-1.5 py-0.5 rounded font-sans" style={{ background: 'var(--wrap-border)', color: 'var(--wrap-muted)' }}>{/Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
            </button> : <div className="flex-1" />}

            {/* Right actions */}
            <div className="flex items-center gap-2 shrink-0">
              {/* A ação mais usada da loja: sempre no mesmo lugar, em qualquer tela */}
              {pode('entrada') && (
                <button
                  onClick={() => setPedido({ modo: 'entrada' })}
                  className="flex items-center gap-1.5 px-4 h-9 rounded-[10px] text-[13px] font-extrabold text-white transition-opacity hover:opacity-90"
                  style={{ background: 'var(--wrap-accent-fundo)' }}
                >
                  <Plus size={16} strokeWidth={2.6} />
                  Dar entrada
                </button>
              )}

              {/* Bell */}
              <button
                onClick={() => setBellOpen(b => !b)}
                className="relative p-2 rounded-lg hover:bg-[var(--wrap-surface2)] transition-colors"
                style={mutedText}
                title="Avisos"
                aria-label="Avisos"
              >
                <Bell size={18} />
                {temUrgente && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />
                )}
              </button>

              {/* Theme toggle */}
              <button
                onClick={toggleTheme}
                className="p-2 rounded-lg hover:bg-[var(--wrap-surface2)] transition-colors"
                style={mutedText}
                title={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
                aria-label={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </div>
          </header>
        )}

        {/* ─────────── TOPO MOBILE ─────────── */}
        {/* Logo e sino só no Início; nas outras telas o título da página já é o topo
            e sobra só a faixa da barra de status do iPhone (0 fora do atalho). */}
        {isMobile && location.pathname !== '/' && (
          <div className="shrink-0" style={{ height: 'var(--safe-top)', background: 'var(--statusbar-bg)' }} />
        )}
        {isMobile && location.pathname === '/' && (
          <header
            style={topbarMobileStyle}
            className="bg-surface-statusbar flex items-center gap-2 pl-4 pr-2 shrink-0"
          >
            <span className="flex items-baseline gap-0 font-display font-extrabold text-[17px] tracking-tight">
              <span style={wrapText}>Wrap</span>
              <span style={accentText}>OS</span>
            </span>
            {temBusca && (
              <button
                onClick={() => setSpotlightOpen(true)}
                className="w-11 h-11 flex items-center justify-center rounded-lg ml-auto"
                style={mutedText}
                aria-label="Buscar placa, cliente, carro ou OS"
              >
                <Search size={21} />
              </button>
            )}
            <button
              onClick={() => setBellOpen(b => !b)}
              className={`relative w-11 h-11 flex items-center justify-center rounded-lg hover:bg-[var(--wrap-surface2)] transition-colors ${temBusca ? '' : 'ml-auto'}`}
              style={mutedText}
              aria-label="Avisos"
            >
              <Bell size={21} />
              {temUrgente && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500" />
              )}
            </button>
          </header>
        )}

        {/* ─────────── PAGE CONTENT ─────────── */}
        {/* Mudança 7: pb-2 no mobile para respirar acima da bottom nav */}
        {/* Sem animação de saída: com ela o <Outlet /> montava a tela nova duas vezes e a segunda
            perdia o location.state (os atalhos do "+" não abriam a janela).
            O Suspense fica aqui dentro pra que o menu e a barra não sumam enquanto a tela carrega. */}
        <motion.main
          key={location.pathname}
          className={`flex-1 overflow-y-auto bg-surface-900 ${isMobile ? 'pb-2' : ''}`}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <JanelaEntradaContext.Provider value={setPedido}>
            <Suspense fallback={<EsqueletoTela />}>
              <Outlet />
            </Suspense>
          </JanelaEntradaContext.Provider>
        </motion.main>

        {isMobile && (
          <BarraMobile
            onDarEntrada={() => setPedido({ modo: 'entrada' })}
            onAgendar={() => setPedido({ modo: 'agenda' })}
            temAlerta={temUrgente}
            estoqueCritico={estoqueCritico.length}
            nomeLoja={configuracoes.nomeLoja}
            avatar={avatar}
            nomeUsuario={`${usuario.nome} · ${nomeAcesso}`}
            email={user?.email ?? undefined}
            onSair={signOut}
          />
        )}
      </div>

      {/* ─────────── PAINEL DE ALERTAS (overlay único) ─────────── */}
      <AnimatePresence>
        {bellOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setBellOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.97 }}
              transition={{ duration: 0.14 }}
              style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border2)', top: 'calc(3.5rem + var(--safe-top))' }}
              className="fixed z-50 right-3 w-[min(20rem,calc(100vw-1.5rem))] rounded-xl shadow-2xl overflow-hidden"
            >
              <div className="px-4 py-2.5" style={{ borderBottom: '1px solid var(--wrap-border)' }}>
                <p className="text-[14px] font-extrabold" style={wrapText}>Avisos</p>
              </div>
              {allAlerts.length === 0 ? (
                <div className="px-4 py-4 text-center">
                  <p className="text-[14px]" style={mutedText}>Tudo certo por aqui.</p>
                </div>
              ) : (
                <div>
                  {allAlerts.slice(0, 5).map(a => (
                    <button
                      key={a.id}
                      onClick={() => { navigate(a.to, a.state ? { state: a.state } : undefined); setBellOpen(false) }}
                      className="w-full min-h-[52px] flex items-center gap-3 px-4 py-2 text-left hover:bg-[var(--wrap-surface2)] transition-colors"
                      style={{ borderBottom: '1px solid var(--wrap-border)' }}
                    >
                      <AlertCircle size={18} className={`${a.grave ? 'text-red-400' : 'text-amber-400'} shrink-0`} />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-bold truncate" style={wrapText}>{a.text}</span>
                        <span className="block text-[12px] truncate" style={mutedText}>{a.sub}</span>
                      </span>
                    </button>
                  ))}
                  {allAlerts.length > 5 && (
                    <button
                      onClick={() => { navigate('/estoque'); setBellOpen(false) }}
                      className="w-full px-4 py-3 text-center text-[13px] font-bold hover:bg-[var(--wrap-surface2)] transition-colors"
                      style={accentText}
                    >
                      Mais {allAlerts.length - 5} no estoque
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* "Dar entrada" e "Agendar" */}
      <Suspense fallback={null}>
        {janelas && <CheckinRapido pedido={pedido} onClose={() => setPedido(null)} />}
      </Suspense>

      {/* Search Spotlight global */}
      <Suspense fallback={null}>
        {janelas && <SearchSpotlight open={spotlightOpen} onClose={() => setSpotlightOpen(false)} />}
      </Suspense>
    </div>
    </CamadaChecklist>
  )
}
