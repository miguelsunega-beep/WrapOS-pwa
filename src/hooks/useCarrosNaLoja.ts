import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { usePerfil } from '../context/PerfilContext'
import { useHoje } from './useHoje'
import { useFinalizarOS } from './useFinalizarOS'
import { getEtapaPatio, type EtapaPatio } from '../lib/patioEtapa'
import { nomeCarro, modeloDoCarro } from '../lib/carro'
import { proximoPasso, textoPrazo, type Passo } from '../lib/proximoPasso'
import { linkConversa, msgCarroPronto } from '../lib/whatsapp'
import type { OrdemServico } from '../types'

export interface CarroNaLoja {
  os:       OrdemServico
  etapa:    EtapaPatio
  passo:    Passo
  carro:    string
  placa:    string
  cliente:  string
  servico:  string
  prazo:    string
  atrasado: boolean
  /** Conversa com o cliente já com "está pronto" escrito (só carro pronto com telefone). */
  avisar:   string | null
}

const PESO: Record<EtapaPatio, number> = { execucao: 0, aguardando: 1, concluido: 2 }

/** Carros que estão na loja agora, com o próximo passo de cada um (Início e Pátio). */
export function useCarrosNaLoja() {
  const { ordens, clientes, veiculos, configuracoes, mudarStatusOS } = useApp()
  const { pode } = usePerfil()
  const { entregar } = useFinalizarOS()
  const hoje = useHoje()

  /** OS na janela de concluir / de receber na entrega. */
  const [concluindoId, setConcluindoId] = useState<string | null>(null)
  const [entregandoId, setEntregandoId] = useState<string | null>(null)

  const carros = useMemo((): CarroNaLoja[] => {
    const saida: CarroNaLoja[] = []
    for (const os of ordens) {
      const etapa = getEtapaPatio(os.status, os.entregue)
      const passo = proximoPasso(os)
      if (!etapa || !passo) continue
      const veiculo = veiculos.find(v => v.id === os.veiculoId)
      const cliente = clientes.find(c => c.id === os.clienteId)
      const prazo = textoPrazo(os, hoje)
      saida.push({
        os, etapa, passo,
        carro:   nomeCarro(veiculo),
        placa:   veiculo?.placa ?? '',
        cliente: cliente?.nome ?? '',
        servico: os.servicos.map(s => s.nome).join(' + '),
        prazo:   etapa === 'concluido' ? (os.statusPagamento === 'a_receber' ? 'falta receber' : 'pago') : prazo.texto,
        atrasado: prazo.atrasado,
        // O link leva o telefone do cliente: só pra quem cuida de cliente ou de receber
        avisar:  etapa === 'concluido' && cliente && (pode('clientes') || pode('receber'))
          ? linkConversa(cliente.telefone, msgCarroPronto(cliente.nome, modeloDoCarro(veiculo), configuracoes.nomeLoja))
          : null,
      })
    }
    // Atrasado primeiro, depois quem está sendo feito, quem espera e quem está pronto
    return saida.sort((a, b) =>
      Number(b.atrasado) - Number(a.atrasado) || PESO[a.etapa] - PESO[b.etapa] || a.os.numero - b.os.numero)
  }, [ordens, clientes, veiculos, configuracoes.nomeLoja, hoje])

  /** Quem pode dar esse passo: concluir e entregar são de quem recebe; completar, de quem monta OS. */
  const podeDar = (passo: Passo) =>
    passo === 'comecar' ? true : passo === 'completar' ? pode('os') : pode('receber')

  /** Dá o próximo passo. Devolve true quando a tela precisa abrir a OS (falta escolher o serviço). */
  const andar = (c: CarroNaLoja): boolean => {
    switch (c.passo) {
      case 'completar': return true
      case 'comecar':
        mudarStatusOS(c.os.id, 'em_andamento')
        toast.success(`${c.carro} em execução`, { duration: 2500 })
        return false
      case 'concluir':
        setConcluindoId(c.os.id)
        return false
      case 'entregar':
        if (c.os.statusPagamento === 'a_receber') setEntregandoId(c.os.id)
        else entregar(c.os)
        return false
    }
  }

  const porId = (id: string | null) => (id ? ordens.find(o => o.id === id) ?? null : null)

  return {
    carros, podeDar, andar,
    concluindo: porId(concluindoId), abrirConcluir: setConcluindoId, fecharConcluir: () => setConcluindoId(null),
    entregando: porId(entregandoId), fecharEntregar: () => setEntregandoId(null),
  }
}
