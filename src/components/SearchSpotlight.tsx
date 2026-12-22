import { useState, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ChevronRight, Search, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { casa, casaTelefone } from '../lib/busca'
import { nomeCarro } from '../lib/carro'
import { STATUS_OS_LABEL } from '../lib/osStatus'
import { buscarCarros, ultimosCarros } from '../lib/sugestoes'
import { Placa } from './Placa'
import type { ReactNode } from 'react'

interface Resultado {
  chave:  string
  grupo:  'Carros' | 'Clientes' | 'Ordens de serviço'
  icone:  ReactNode
  titulo: string
  sub:    string
  /** Atalho lido pela tela de destino: abre direto a OS ou o cliente. */
  ir:     { to: string; state: Record<string, string> }
}

const iniciais = (nome: string) => nome.split(' ').map(w => w[0] ?? '').join('').slice(0, 2).toUpperCase()

/** Busca do sistema inteiro: placa, carro, cliente, telefone ou número da OS (Ctrl+K no computador, lupa no celular). */
export function SearchSpotlight({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { clientes, veiculos, ordens } = useApp()
  const { podeAbrir } = usePerfil()
  const navigate  = useNavigate()
  const [query, setQuery] = useState('')

  useEffect(() => { if (open) setQuery('') }, [open])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    if (open) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const veClientes = podeAbrir('/clientes'), veOrdens = podeAbrir('/ordens')
  const buscando = query.trim().length > 0

  const resultados = useMemo((): Resultado[] => {
    if (!open) return []
    const saida: Resultado[] = []

    // Carros: o que mais se procura (placa na mão, carro na frente)
    const carros = buscando ? buscarCarros(query, ordens, veiculos, clientes, 6) : ultimosCarros(ordens, veiculos, clientes, 5)
    for (const c of carros) {
      if (!c.veiculo) continue
      const os = c.naLoja ?? c.ultima
      const ir: Resultado['ir'] | null = veOrdens && c.naLoja
        ? { to: '/ordens', state: { openOSId: c.naLoja.id } }
        : veClientes
          ? { to: '/clientes', state: { openClienteId: c.veiculo.clienteId, aba: 'veiculos' } }
          : os ? { to: '/ordens', state: { openOSId: os.id } } : null
      if (!ir) continue
      saida.push({
        chave: `v-${c.veiculo.id}`, grupo: 'Carros', icone: <Placa placa={c.veiculo.placa} />,
        titulo: nomeCarro(c.veiculo), sub: [c.cliente?.nome, c.naLoja ? 'está na loja' : ''].filter(Boolean).join(' · '), ir,
      })
    }
    if (!buscando) return saida

    if (veClientes) {
      clientes
        .filter(c => casa(query, c.nome, c.email, c.cpf) || casaTelefone(query, c.telefone))
        .slice(0, 5)
        .forEach(c => saida.push({
          chave: `c-${c.id}`, grupo: 'Clientes',
          icone: <span className="w-10 h-10 mx-auto rounded-full bg-surface-600 text-gray-400 text-[13px] font-bold flex items-center justify-center">{iniciais(c.nome)}</span>,
          titulo: c.nome, sub: c.telefone || c.email || 'sem telefone', ir: { to: '/clientes', state: { openClienteId: c.id } },
        }))
    }

    if (veOrdens) {
      const nq = query.replace(/\D/g, '')
      ;[...ordens]
        .sort((a, b) => b.numero - a.numero)
        .filter(o => {
          const v = veiculos.find(x => x.id === o.veiculoId)
          const c = clientes.find(x => x.id === o.clienteId)
          return (nq.length > 0 && String(o.numero) === nq) || casa(query, c?.nome, v?.placa, v?.marca, v?.modelo, ...o.servicos.map(s => s.nome))
        })
        .slice(0, 5)
        .forEach(o => saida.push({
          chave: `o-${o.id}`, grupo: 'Ordens de serviço',
          icone: <span className="text-[14px] font-extrabold text-ui-text">{o.numero}</span>,
          titulo: [nomeCarro(veiculos.find(x => x.id === o.veiculoId)), o.servicos[0]?.nome].filter(Boolean).join(' · '),
          sub: [clientes.find(x => x.id === o.clienteId)?.nome, STATUS_OS_LABEL[o.status].toLowerCase(), new Date(o.dataCriacao + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })].filter(Boolean).join(' · '),
          ir: { to: '/ordens', state: { openOSId: o.id } },
        }))
    }
    return saida
  }, [open, buscando, query, clientes, veiculos, ordens, veClientes, veOrdens])

  const grupos = (['Carros', 'Clientes', 'Ordens de serviço'] as const)
    .map(g => ({ g, itens: resultados.filter(r => r.grupo === g) }))
    .filter(x => x.itens.length > 0)

  const abrir = (r: Resultado) => { navigate(r.ir.to, { state: r.ir.state }); onClose() }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 tela-cheia-mobile z-[100] flex items-stretch md:items-start justify-center md:px-4 md:pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
        >
          <div className="absolute inset-0 bg-black/60" onClick={onClose} />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="Buscar"
            className="relative z-10 w-full md:max-w-xl max-md:h-full bg-surface-800 md:rounded-2xl md:border md:border-ui-border md:shadow-2xl flex flex-col overflow-hidden"
          >
            <div
              className="bg-surface-statusbar flex items-center gap-1 pl-3 pr-1.5 shrink-0 border-b border-ui-border"
              style={{ height: 'calc(60px + var(--safe-top))', paddingTop: 'var(--safe-top)' }}
            >
              <Search size={19} className="text-gray-500 shrink-0 ml-1" />
              <input
                autoFocus
                autoComplete="off"
                autoCorrect="off"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && resultados[0]) abrir(resultados[0]) }}
                placeholder="Placa, cliente, carro ou nº da OS"
                aria-label="Buscar placa, cliente, carro ou OS"
                className="flex-1 min-w-0 h-full bg-transparent outline-none text-[16px] font-semibold text-ui-text placeholder-gray-600 placeholder:font-medium px-2"
              />
              <button onClick={() => (query ? setQuery('') : onClose())} aria-label={query ? 'Limpar busca' : 'Fechar busca'} className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 shrink-0">
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 min-h-0 md:max-h-[60vh] overflow-y-auto overscroll-contain pb-3" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>
              {grupos.map(({ g, itens }) => (
                <div key={g}>
                  <p className="px-4 pt-4 pb-1 text-[13px] font-semibold text-gray-500">{buscando ? g : 'Vieram por último'}</p>
                  {itens.map(r => (
                    <button key={r.chave} onClick={() => abrir(r)} className="w-full min-h-[58px] grid grid-cols-[78px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 text-left active:bg-surface-600 md:hover:bg-surface-600">
                      <span className="flex justify-center">{r.icone}</span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-bold text-ui-text truncate">{r.titulo}</span>
                        <span className="block text-[13px] text-gray-500 truncate">{r.sub}</span>
                      </span>
                      <ChevronRight size={17} className="text-gray-500" />
                    </button>
                  ))}
                </div>
              ))}
              {buscando && resultados.length === 0 && (
                <p className="px-4 py-12 text-center text-[14px] text-gray-500">Nada encontrado pra “{query.trim()}”.</p>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
