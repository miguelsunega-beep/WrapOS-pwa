import { useEffect, useState, ElementType } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  Banknote, Calendar, CalendarPlus, Car, ChevronRight, CircleUser, ClipboardList, DollarSign, FileText,
  Home, LayoutGrid, LogOut, Moon, Package, Plus, Settings, Sun, UserCheck, Users,
} from 'lucide-react'
import { BottomSheet } from './BottomSheet'
import { useTheme } from '../context/ThemeContext'
import { usePerfil } from '../context/PerfilContext'

type Folha = 'atalhos' | 'mais' | null

interface BarraMobileProps {
  onDarEntrada:   () => void
  onAgendar:      () => void
  temAlerta:      boolean
  estoqueCritico: number
  nomeLoja:       string
  avatar:         string
  email?:         string
  /** "Fulano · Gerente" — só pra quem não é o dono */
  nomeUsuario?:   string
  onSair:         () => void
}

const ITENS_MAIS: { to: string; label: string; icon: ElementType }[] = [
  { to: '/patio',         label: 'Pátio',         icon: Car        },
  { to: '/clientes',      label: 'Clientes',      icon: Users      },
  { to: '/financeiro',    label: 'Financeiro',    icon: DollarSign },
  { to: '/estoque',       label: 'Estoque',       icon: Package    },
  { to: '/equipe',        label: 'Equipe',        icon: UserCheck  },
  { to: '/configuracoes', label: 'Configurações', icon: Settings   },
]
// Quem acende na barra com o Pátio aberto é a aba OS, que abre nele.
const ROTAS_MAIS = ['/clientes', '/financeiro', '/estoque', '/equipe', '/configuracoes']
const ROTAS_OS   = ['/ordens', '/patio', '/orcamentos']

/** Navegação do celular: barra de baixo, atalhos do botão "+" e menu "Mais". */
export function BarraMobile({
  onDarEntrada, onAgendar, temAlerta, estoqueCritico, nomeLoja, avatar, email, nomeUsuario, onSair,
}: BarraMobileProps) {
  const { pode, podeAbrir } = usePerfil()
  // Abas conforme o que a pessoa pode abrir: sem Início, a 1ª aba é o Pátio
  const temInicio = podeAbrir('/')
  const temOS     = podeAbrir('/ordens')
  const temAgenda = podeAbrir('/agendamento')
  const [folha, setFolha] = useState<Folha>(null)
  const { theme, toggleTheme } = useTheme()
  const { key, pathname } = useLocation()
  const navigate = useNavigate()

  // `key` muda em toda navegação, inclusive pra mesma rota
  useEffect(() => { setFolha(null) }, [key])

  const fechar = () => setFolha(null)
  const alternar = (f: Exclude<Folha, null>) => setFolha(atual => (atual === f ? null : f))

  const atalhos: { label: string; sub: string; icon: ElementType; acao: () => void; destaque?: boolean; liberado: boolean }[] = [
    { label: 'Dar entrada',     sub: 'chegou, ou já está pronto', icon: Car,          acao: () => { fechar(); onDarEntrada() }, destaque: true, liberado: pode('entrada') },
    { label: 'Orçamento',       sub: 'PDF pro cliente', icon: FileText,     acao: () => navigate('/orcamentos',  { state: { novoOrcamento: true } }),  liberado: pode('orcamentos') },
    { label: 'Agendar',         sub: 'dia e horário',   icon: CalendarPlus, acao: () => { fechar(); onAgendar() }, liberado: pode('agenda') },
    { label: 'Caixa',           sub: 'entrou ou saiu',  icon: Banknote,     acao: () => navigate('/financeiro',  { state: { novoLancamento: true } }), liberado: pode('financeiro') },
  ].filter(a => a.liberado)

  // O Pátio só fica no "Mais" pra quem não chega nele pela barra
  const itensMais = ITENS_MAIS.filter(i => podeAbrir(i.to) && !((!temInicio || temOS) && i.to === '/patio'))
  const soConta   = itensMais.length === 0
  const colunas   = 2 + (temOS ? 1 : 0) + (atalhos.length > 0 ? 1 : 0) + (temAgenda ? 1 : 0)
  const COLS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5' }

  const aba = (ativa: boolean) => ({
    className: `relative flex flex-col items-center justify-center gap-[3px] h-[52px] text-[12px] ${ativa ? 'font-extrabold' : 'font-bold'}`,
    style:     { color: ativa ? 'var(--wrap-accent)' : 'var(--wrap-muted)' },
  })
  const ponto = <span className="absolute top-1 right-1/2 translate-x-[16px] w-2 h-2 rounded-full bg-red-500" />

  return (
    <>
      <BottomSheet aberto={folha === 'atalhos'} onFechar={fechar} titulo="O que você quer fazer?">
        <div className={`grid gap-2.5 ${atalhos.length % 2 === 0 ? 'grid-cols-3' : 'grid-cols-2'}`}>
          {atalhos.map(a => (
            <button
              key={a.label}
              onClick={a.acao}
              className={`flex flex-col items-start gap-3 p-3.5 rounded-2xl text-left transition-transform active:scale-[0.98] ${
                a.destaque ? 'text-white col-span-full !flex-row !items-center !py-4' : 'bg-surface-600 text-ui-text'
              }`}
              style={a.destaque ? { background: 'var(--wrap-accent-fundo)' } : undefined}
            >
              <a.icon size={26} strokeWidth={1.9} style={a.destaque ? undefined : { color: 'var(--wrap-accent)' }} />
              <span className="flex flex-col">
                <span className="text-[16px] font-extrabold leading-snug">{a.label}</span>
                <span className={`text-[13px] font-medium ${a.destaque ? 'text-white/90' : 'text-gray-400'}`}>{a.sub}</span>
              </span>
            </button>
          ))}
        </div>
      </BottomSheet>

      <BottomSheet aberto={folha === 'mais'} onFechar={fechar} titulo={soConta ? 'Conta' : 'Mais'}>
        <div className="divide-y divide-ui-border -mx-1">
          {itensMais.map(item => {
            const ativa = pathname === item.to
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={fechar}
                className="flex items-center gap-3 h-[52px] px-1 text-[15px] font-bold"
                style={{ color: ativa ? 'var(--wrap-accent)' : 'var(--wrap-text)' }}
              >
                <span className="w-9 h-9 rounded-[10px] bg-surface-600 flex items-center justify-center shrink-0">
                  <item.icon size={19} strokeWidth={1.9} />
                </span>
                <span className="flex-1">{item.label}</span>
                {item.to === '/estoque' && estoqueCritico > 0 && (
                  <span className="min-w-[20px] h-5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center px-1.5">
                    {estoqueCritico}
                  </span>
                )}
                <ChevronRight size={18} style={{ color: 'var(--wrap-muted)' }} />
              </NavLink>
            )
          })}
        </div>

        <div className={`flex items-center gap-2 ${itensMais.length > 0 ? 'mt-3 pt-3 border-t border-ui-border' : ''}`}>
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[12px] font-bold"
            style={{ background: 'rgb(var(--wrap-accent-fundo-rgb) / 0.15)', color: 'var(--wrap-accent)' }}
          >
            {avatar}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[14px] font-bold truncate text-ui-text">{nomeLoja}</p>
            {nomeUsuario && <p className="text-[12px] font-semibold truncate text-ui-text">{nomeUsuario}</p>}
            <p className="text-[12px] truncate" style={{ color: 'var(--wrap-muted)' }}>{email}</p>
          </div>
          <button
            onClick={toggleTheme}
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ color: 'var(--wrap-muted)' }}
            aria-label={theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
          >
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          <button
            onClick={onSair}
            className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
            style={{ color: 'var(--wrap-muted)' }}
            aria-label="Sair da conta"
          >
            <LogOut size={20} />
          </button>
        </div>
      </BottomSheet>

      <nav
        aria-label="Navegação principal"
        // Com uma folha aberta, a barra sobe por cima do fundo escuro (z-40) pra continuar clicável.
        className={`relative grid ${COLS[colunas]} items-start shrink-0 px-2 pt-1.5 ${folha ? 'z-[45]' : ''}`}
        style={{
          height:        'calc(var(--barra-altura) + var(--safe-bottom))',
          paddingBottom: 'var(--safe-bottom)',
          background:    'var(--wrap-surface)',
          borderTop:     '1px solid var(--wrap-border)',
        }}
      >
        {temInicio ? (
          <NavLink to="/" end {...aba(pathname === '/' && folha !== 'mais')}>
            <Home size={23} strokeWidth={1.9} />
            Início
            {temAlerta && ponto}
          </NavLink>
        ) : (
          <NavLink to="/patio" {...aba(pathname === '/patio' && folha !== 'mais')}>
            <Car size={23} strokeWidth={1.9} />
            Pátio
          </NavLink>
        )}
        {temOS && (
          // Abre no Pátio, onde dá pra concluir e entregar. Sem Início, o Pátio já é a 1ª aba: aí vai pra lista.
          <NavLink to={temInicio ? '/patio' : '/ordens'} {...aba(ROTAS_OS.includes(pathname) && folha !== 'mais')}>
            <ClipboardList size={23} strokeWidth={1.9} />
            OS
          </NavLink>
        )}

        {atalhos.length > 0 && (
          <button
            // Quem só pode fazer uma coisa vai direto, sem menu de um item
            onClick={() => (atalhos.length === 1 ? atalhos[0].acao() : alternar('atalhos'))}
            aria-label={folha === 'atalhos' ? 'Fechar' : atalhos.length === 1 ? atalhos[0].label : 'Novo'}
            aria-expanded={folha === 'atalhos'}
            className="w-[58px] h-[58px] -mt-[18px] mx-auto rounded-[20px] flex items-center justify-center text-white transition-transform active:scale-95"
            style={{ background: 'var(--wrap-accent-fundo)', boxShadow: '0 6px 14px -4px rgb(var(--wrap-accent-rgb) / 0.5)' }}
          >
            <Plus size={28} strokeWidth={2.4} className={`transition-transform duration-200 ${folha === 'atalhos' ? 'rotate-45' : ''}`} />
          </button>
        )}

        {temAgenda && (
          <NavLink to="/agendamento" {...aba(pathname === '/agendamento' && folha !== 'mais')}>
            <Calendar size={23} strokeWidth={1.9} />
            Agenda
          </NavLink>
        )}
        <button onClick={() => alternar('mais')} aria-expanded={folha === 'mais'} {...aba(folha === 'mais' || ROTAS_MAIS.includes(pathname))}>
          {soConta ? <CircleUser size={23} strokeWidth={1.9} /> : <LayoutGrid size={23} strokeWidth={1.9} />}
          {soConta ? 'Conta' : 'Mais'}
        </button>
      </nav>
    </>
  )
}
