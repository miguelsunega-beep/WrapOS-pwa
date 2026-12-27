import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useHoje } from './useHoje'
import { isOSAtrasada } from '../lib/osStatus'
import { getStatusEfetivo } from '../lib/agendamentoStatus'
import type { OrdemServico, StatusOS } from '../types'
import type { EtapaPatio } from '../lib/patioEtapa'
import { reaisInteiro as fmt } from '../lib/dinheiro'

// ── Public interfaces ──────────────────────────────────────────────

export interface ConcluidaHojeItem extends OrdemServico {
  valorTotalStr: string
}

// ── Hook ───────────────────────────────────────────────────────────

export function usePatio() {
  const navigate = useNavigate()
  const {
    ordens, clientes, veiculos, agendamentos, instaladores,
    lancamentos, mudarStatusOS, deletarOS,
  } = useApp()

  const todayStr = useHoje()

  const atrasadosCount = ordens.filter(o => isOSAtrasada(o)).length

  // ── Mover etapa via DnD ou ação manual ───────────────────────────
  const moverEtapa = (osId: string, novaEtapa: EtapaPatio) => {
    if (novaEtapa === 'execucao') {
      mudarStatusOS(osId, 'em_andamento' as StatusOS)
    } else if (novaEtapa === 'aguardando') {
      mudarStatusOS(osId, 'aguardando_material' as StatusOS)
    }
    // 'concluido' nunca é chamado aqui — quem abre o ConcluirOSModal é o chamador
  }

  // ── Financeiro / Agenda ─────────────────────────────────────────
  const faturamentoHojeStr = fmt(
    lancamentos
      .filter(l => l.tipo === 'entrada' && l.data === todayStr)
      .reduce((s, l) => s + l.valor, 0)
  )

  const todayAgendamentos = agendamentos
    .filter(a => {
      if (a.data !== todayStr) return false
      const ef = getStatusEfetivo(a, ordens)
      return ef === 'agendado' || ef === 'em_andamento'
    })
    .sort((a, b) => a.horario.localeCompare(b.horario))

  const concluidasHoje: ConcluidaHojeItem[] = ordens
    .filter(o => o.status === 'concluido' && o.dataFinalizacao === todayStr)
    .map(o => ({ ...o, valorTotalStr: fmt(o.valorTotal) }))

  // Lookups
  const getCliente    = (id: string) => clientes.find(c => c.id === id) ?? null
  const getVeiculo    = (id: string) => veiculos.find(v => v.id === id) ?? null

  // ── Drawer ──────────────────────────────────────────────────────
  const [drawerOS, setDrawerOS] = useState<OrdemServico | null>(null)

  useEffect(() => {
    setDrawerOS(prev => {
      if (!prev) return prev
      const updated = ordens.find(o => o.id === prev.id)
      return updated ?? prev
    })
  }, [ordens])

  const abrirDrawer  = (os: OrdemServico) => setDrawerOS(os)
  const fecharDrawer = () => setDrawerOS(null)
  /** A confirmação é da própria OS aberta. */
  const excluirOS = (id: string) => { deletarOS(id); toast('OS removida.') }

  // Navigation
  const irParaFinanceiro  = () => navigate('/financeiro')
  const irParaAgendamento = () => navigate('/agendamento')

  return {
    atrasadosCount,
    faturamentoHojeStr,
    todayAgendamentos,
    concluidasHoje,
    getCliente,
    getVeiculo,
    drawerOS,
    abrirDrawer,
    fecharDrawer,
    excluirOS,
    moverEtapa,
    instaladores,
    irParaFinanceiro,
    irParaAgendamento,
  }
}
