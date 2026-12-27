import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { buscarDaLoja } from '../lib/dadosDaLoja'
import type { Orcamento } from '../types'
import { erroAoGravar } from '../lib/avisos'

const uid = () => Math.random().toString(36).slice(2, 10)

function normalizar(row: Record<string, unknown>): Orcamento {
  return {
    id:                 row.id as string,
    numero:             Number(row.numero),
    clienteId:          (row.clienteId as string | null) ?? undefined,
    veiculoId:          (row.veiculoId as string | null) ?? undefined,
    clienteNome:        (row.clienteNome as string) ?? '',
    clienteTelefone:    (row.clienteTelefone as string | null) ?? undefined,
    veiculo:            (row.veiculo as Orcamento['veiculo'] | null) ?? undefined,
    itens:              ((row.itens as Orcamento['itens'] | null) ?? []).map(i => ({ ...i, valor: Number(i.valor) || 0 })),
    descontoTipo:       row.descontoTipo === 'percentual' ? 'percentual' : 'valor',
    descontoValor:      Number(row.descontoValor) || 0,
    valorTotal:         Number(row.valorTotal) || 0,
    condicoesPagamento: (row.condicoesPagamento as string | null) ?? undefined,
    prazoExecucao:      (row.prazoExecucao as string | null) ?? undefined,
    validadeDias:       Number(row.validadeDias) || 7,
    observacoes:        (row.observacoes as string | null) ?? undefined,
    status:             row.status as Orcamento['status'],
    osNumero:           row.osNumero == null ? undefined : Number(row.osNumero),
    // Timestamp no Postgres → 'YYYY-MM-DD', mesmo cuidado de dataCriacao da OS
    dataCriacao:        String(row.dataCriacao ?? '').slice(0, 10),
  }
}

type Dados = Omit<Orcamento, 'id' | 'numero'>

function paraLinha(d: Partial<Dados>) {
  const linha: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(d)) linha[k] = v === undefined ? null : v
  return linha
}

/**
 * Orçamentos da loja (migration 026). Fica fora do AppContext de propósito:
 * só a tela de Orçamentos usa a lista, então ela carrega ao abrir a tela.
 * O número vem do banco (proximo_numero_orcamento, contagem por loja) e a
 * criação espera o banco confirmar — a tela abre o documento logo depois e
 * ele precisa do número de verdade.
 */
export function useOrcamentosSupabase(lojaId: string) {
  const [orcamentos, setOrcamentos] = useState<Orcamento[]>([])
  const [carregando, setCarregando] = useState(true)
  // Última lista renderizada: as funções leem daqui o "antes" pra desfazer
  // em caso de erro (nunca de dentro do updater do setState — ver CLAUDE.md, Estoque).
  const atual = useRef<Orcamento[]>(orcamentos)
  atual.current = orcamentos

  useEffect(() => {
    let cancelado = false
    setCarregando(true)
    void buscarDaLoja('orcamentos', lojaId).then(r => {
      if (cancelado) return
      setCarregando(false)
      if ('erro' in r) {
        toast.error('Não foi possível carregar os orçamentos. Verifique sua conexão.')
        return
      }
      setOrcamentos(r.linhas.map(normalizar).sort((a, b) => b.numero - a.numero))
    })
    return () => { cancelado = true }
  }, [lojaId])

  const criar = async (dados: Dados): Promise<Orcamento> => {
    const { data: numero, error: erroNumero } = await supabase.rpc('proximo_numero_orcamento', { loja_id_param: lojaId })
    if (erroNumero || numero == null) throw new Error('Não foi possível gerar o número do orçamento.')

    const novo: Orcamento = { ...dados, id: uid(), numero: Number(numero) }
    const { error } = await supabase.from('orcamentos').insert({ ...paraLinha(dados), id: novo.id, numero: novo.numero, lojaId })
    if (error) throw new Error('Não foi possível salvar o orçamento.')

    setOrcamentos(prev => [novo, ...prev])
    return novo
  }

  /** Atualiza na hora e desfaz se o banco recusar. */
  const editar = (id: string, patch: Partial<Dados>) => {
    const anterior = atual.current.find(o => o.id === id)
    if (!anterior) return
    setOrcamentos(prev => prev.map(o => (o.id === id ? { ...o, ...patch } : o)))

    supabase.from('orcamentos').update(paraLinha(patch)).eq('id', id).eq('lojaId', lojaId).then(({ error }) => {
      if (!error) return
      setOrcamentos(prev => prev.map(o => (o.id === id ? anterior : o)))
      erroAoGravar('Não foi possível salvar a alteração do orçamento.')
    })
  }

  const remover = (id: string) => {
    const lista = atual.current
    if (!lista.some(o => o.id === id)) return
    setOrcamentos(prev => prev.filter(o => o.id !== id))

    supabase.from('orcamentos').delete().eq('id', id).eq('lojaId', lojaId).then(({ error }) => {
      if (!error) return
      setOrcamentos(lista)
      erroAoGravar('Não foi possível excluir o orçamento.')
    })
  }

  return { orcamentos, carregando, criar, editar, remover }
}

/**
 * Marca o orçamento como aprovado e guarda o número da OS aberta a partir
 * dele. Chamado pela tela de OS (useOrdemServico) logo depois de salvar a OS
 * que veio de um orçamento — por isso é uma função solta, sem estado.
 */
export async function vincularOSAoOrcamento(lojaId: string, orcamentoId: string, osNumero: number): Promise<void> {
  const { error } = await supabase.from('orcamentos')
    .update({ status: 'aprovado', osNumero })
    .eq('id', orcamentoId).eq('lojaId', lojaId)
  if (error) toast.error('A OS foi criada, mas não deu pra marcar o orçamento como aprovado.')
}
