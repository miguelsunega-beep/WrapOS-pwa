import { useState } from 'react'
import type { ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Banknote, CalendarPlus, Car, Check, ChevronLeft, FilePlus2 } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { useIsMobile } from '../hooks/useBreakpoint'
import { EscolherServicos } from './EscolherServicos'

/**
 * Tela cheia, antes do sistema, só pra conta nova sem serviço (ver
 * usePrimeirosPassos.ts): 3 telas de "como funciona" (dá pra pular) e a
 * escolha dos serviços (obrigatória, pelo menos 1). Depois disso entra no app.
 */
export function PrimeirosPassos({ onConcluir }: { onConcluir: () => void }) {
  const { usuarioNome, configuracoes } = useApp()
  const isMobile = useIsMobile()
  const [passo, setPasso] = useState(0)

  const nome = (usuarioNome || '').trim().split(' ')[0]
  const nomeLoja = configuracoes.nomeLoja?.trim()
  const SERVICOS = 3

  const slides: { eyebrow: string; titulo: string; texto: string; ilustracao: ReactNode }[] = [
    {
      eyebrow:    `Boas-vindas${nome ? `, ${nome}` : ''}! Veja em 1 minuto como funciona`,
      titulo:     'O carro chegou? Dê entrada',
      texto:      isMobile
        ? 'Toque no + lá embaixo e em Dar entrada. Só o cliente e o carro, em segundos. Serviço, prazo e telefone você completa depois, na OS.'
        : 'Clique em Check-in, no topo da tela. Só o cliente e o carro, em segundos. Serviço, prazo e telefone você completa depois, na OS.',
      ilustracao: <IlustraEntrada />,
    },
    {
      eyebrow:    'Como funciona · 2 de 3',
      titulo:     'Acompanhe tudo no pátio',
      texto:      'Cada carro vira um cartão: Aguardando, Execução e Concluído. Se uma OS passar do prazo, o Início te avisa.',
      ilustracao: <IlustraPatio />,
    },
    {
      eyebrow:    'Como funciona · 3 de 3',
      titulo:     'Concluiu? Entregue e receba',
      texto:      'Ao concluir a OS, o valor entra no caixa (ou fica a receber), o carro fica pronto pra entrega e a meta do mês anda sozinha.',
      ilustracao: <IlustraEntrega />,
    },
  ]

  return (
    <div className="h-app flex flex-col md:items-center md:justify-center md:p-6" style={{ background: 'var(--wrap-bg)' }}>
      <div
        className="flex flex-col flex-1 min-h-0 w-full overflow-hidden md:flex-none md:max-w-[640px] md:h-[min(760px,calc(100dvh_-_3rem))] md:rounded-2xl md:border md:shadow-xl"
        style={{ background: 'var(--wrap-surface)', borderColor: 'var(--wrap-border2)' }}
      >
        {/* Topo */}
        <header className="shrink-0 px-5 md:px-7 pt-[calc(14px_+_var(--safe-top))] md:pt-5 pb-3 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center"
              style={{ background: 'rgb(var(--wrap-accent-rgb) / 0.15)' }}
            >
              <Car size={14} style={{ color: 'var(--wrap-accent)' }} />
            </span>
            <span className="font-display font-bold text-[16px] tracking-tight">
              <span style={{ color: 'var(--wrap-text)' }}>Wrap</span>
              <span style={{ color: 'var(--wrap-accent)' }}>OS</span>
            </span>
          </span>
          {passo < SERVICOS ? (
            <button
              onClick={() => setPasso(SERVICOS)}
              className="px-2.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors hover:bg-[var(--wrap-surface2)]"
              style={{ color: 'var(--wrap-muted)' }}
            >
              Pular
            </button>
          ) : (
            <button
              onClick={() => setPasso(SERVICOS - 1)}
              className="flex items-center gap-0.5 px-2 py-1.5 rounded-lg text-[13px] font-semibold transition-colors hover:bg-[var(--wrap-surface2)]"
              style={{ color: 'var(--wrap-muted)' }}
            >
              <ChevronLeft size={15} /> Como funciona
            </button>
          )}
        </header>

        {/* Progresso: 3 telas + serviços */}
        <div className="shrink-0 px-5 md:px-7 flex gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map(i => (
            <span
              key={i}
              className="h-1 flex-1 rounded-full transition-colors duration-300"
              style={{ background: i <= passo ? 'var(--wrap-accent)' : 'var(--wrap-border2)' }}
            />
          ))}
        </div>

        {/* Conteúdo */}
        <main className="flex-1 min-h-0 flex flex-col px-5 md:px-7 pt-5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={passo}
              className="flex-1 min-h-0 flex flex-col"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {passo < SERVICOS ? (
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <div className="min-h-full flex flex-col justify-center pb-6">
                  <div
                    className="shrink-0 rounded-2xl h-[250px] md:h-[260px] flex items-center justify-center overflow-hidden px-4"
                    style={{ background: 'var(--wrap-surface2)', border: '1px solid var(--wrap-border)' }}
                    aria-hidden="true"
                  >
                    {slides[passo].ilustracao}
                  </div>
                  <p className="text-[12px] font-semibold mt-6" style={{ color: 'var(--wrap-accent)' }}>
                    {slides[passo].eyebrow}
                  </p>
                  <h1 className="text-[24px] leading-tight font-bold mt-1.5" style={{ color: 'var(--wrap-text)' }}>
                    {slides[passo].titulo}
                  </h1>
                  <p className="text-[15px] leading-relaxed mt-2" style={{ color: 'var(--wrap-muted)' }}>
                    {slides[passo].texto}
                  </p>
                  </div>
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col">
                  <p className="text-[12px] font-semibold" style={{ color: 'var(--wrap-accent)' }}>Último passo</p>
                  <h1 className="text-[22px] leading-tight font-bold mt-1" style={{ color: 'var(--wrap-text)' }}>
                    Quais serviços {nomeLoja ? <>a {nomeLoja}</> : 'sua loja'} faz?
                  </h1>
                  <p className="text-[14px] mt-1.5 mb-4" style={{ color: 'var(--wrap-muted)' }}>
                    Marque os seus. Eles aparecem na hora de abrir a OS.
                  </p>
                  <div className="flex-1 min-h-0 pb-[calc(16px_+_var(--safe-bottom))] md:pb-6">
                    <EscolherServicos
                      preencher
                      rotuloVazio="Marque pelo menos 1"
                      rotuloSalvar={n => (n === 1 ? 'Salvar 1 serviço e entrar' : `Salvar ${n} serviços e entrar`)}
                      onConcluido={onConcluir}
                    />
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Rodapé das telas de "como funciona" */}
        {passo < SERVICOS && (
          <footer className="shrink-0 px-5 md:px-7 pt-3 pb-[calc(16px_+_var(--safe-bottom))] md:pb-6 flex gap-2">
            {passo > 0 && (
              <button
                onClick={() => setPasso(p => p - 1)}
                className="px-4 py-3 rounded-[10px] text-sm font-semibold bg-surface-600 hover:bg-surface-500 text-ui-text border border-ui-border transition-colors"
              >
                Voltar
              </button>
            )}
            <button
              onClick={() => setPasso(p => p + 1)}
              className="flex-1 py-3 rounded-[10px] text-sm font-semibold text-white bg-accent hover:opacity-90 transition-opacity shadow-sm shadow-accent/20"
            >
              {passo === SERVICOS - 1 ? 'Escolher meus serviços' : 'Próximo'}
            </button>
          </footer>
        )}
      </div>
    </div>
  )
}

// ── Ilustrações (desenhadas com os mesmos estilos do app) ───────────

const cartao = { background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }

function IlustraEntrada() {
  const linhas = [
    { icon: Car,          label: 'Dar entrada',     sub: 'o carro chegou',  destaque: true },
    { icon: FilePlus2,    label: 'Nova OS',         sub: 'serviço e valor' },
    { icon: CalendarPlus, label: 'Agendar',         sub: 'dia e horário' },
    { icon: Banknote,     label: 'Lançar no caixa', sub: 'entrou ou saiu' },
  ]
  return (
    <div className="w-full max-w-[280px] rounded-xl p-2 space-y-1.5 shadow-sm" style={cartao}>
      {linhas.map(l => {
        const Icon = l.icon
        return (
          <div
            key={l.label}
            className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg"
            style={l.destaque
              ? { background: 'rgb(var(--wrap-accent-rgb) / 0.10)', border: '1px solid rgb(var(--wrap-accent-rgb) / 0.35)' }
              : { border: '1px solid transparent' }}
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: l.destaque ? 'var(--wrap-accent)' : 'var(--wrap-surface2)' }}
            >
              <Icon size={14} style={{ color: l.destaque ? '#fff' : 'var(--wrap-muted)' }} />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-bold" style={{ color: 'var(--wrap-text)' }}>{l.label}</span>
              <span className="block text-[10px]" style={{ color: 'var(--wrap-muted)' }}>{l.sub}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

function IlustraPatio() {
  const colunas = [
    { nome: 'Aguardando', cor: 'var(--wrap-ambar)', carros: [['Golf GTI', 'PPF Full'], ['Civic', 'Insulfilm']] },
    { nome: 'Execução',   cor: 'var(--wrap-accent)', carros: [['Compass', 'Envelopamento']] },
    { nome: 'Concluído',  cor: 'var(--wrap-ok)',    carros: [['Onix', 'Vitrificação']] },
  ]
  return (
    <div className="w-full max-w-[330px] grid grid-cols-3 gap-1.5">
      {colunas.map(c => (
        <div key={c.nome} className="rounded-lg p-1.5 space-y-1.5" style={{ background: 'var(--wrap-coluna)' }}>
          <p className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wide px-0.5" style={{ color: 'var(--wrap-muted)' }}>
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: c.cor }} />
            {c.nome}
          </p>
          {c.carros.map(([modelo, servico]) => (
            <div key={modelo} className="rounded-md px-1.5 py-1.5 shadow-sm" style={cartao}>
              <p className="text-[10.5px] font-bold truncate" style={{ color: 'var(--wrap-text)' }}>{modelo}</p>
              <p className="text-[9px] truncate" style={{ color: 'var(--wrap-muted)' }}>{servico}</p>
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}

function IlustraEntrega() {
  return (
    <div className="w-full max-w-[280px] space-y-2">
      <div className="rounded-xl p-3 shadow-sm" style={cartao}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[12px] font-bold" style={{ color: 'var(--wrap-text)' }}>OS #12 · Rafael</p>
            <p className="text-[10.5px]" style={{ color: 'var(--wrap-muted)' }}>Compass · PPF Frontal</p>
          </div>
          <p className="text-[13px] font-bold shrink-0" style={{ color: 'var(--wrap-text)' }}>R$ 4.200</p>
        </div>
        <div className="mt-2.5 py-1.5 rounded-lg text-center text-[11px] font-bold" style={{ background: 'var(--wrap-ok)', color: 'var(--wrap-sobre-ok)' }}>
          Concluir OS
        </div>
      </div>
      <div className="flex gap-1.5">
        {['Receita lançada', 'Pronto pra entrega'].map(t => (
          <span key={t} className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[10px] font-semibold" style={{ ...cartao, color: 'var(--wrap-ok)' }}>
            <Check size={11} strokeWidth={3} /> {t}
          </span>
        ))}
      </div>
      <div className="rounded-lg px-3 py-2" style={cartao}>
        <div className="flex justify-between text-[10px] font-semibold" style={{ color: 'var(--wrap-muted)' }}>
          <span>Meta do mês</span><span style={{ color: 'var(--wrap-text)' }}>62%</span>
        </div>
        <div className="h-1.5 rounded-full mt-1.5 overflow-hidden" style={{ background: 'var(--wrap-border2)' }}>
          <div className="h-full rounded-full" style={{ width: '62%', background: 'var(--wrap-accent)' }} />
        </div>
      </div>
    </div>
  )
}
