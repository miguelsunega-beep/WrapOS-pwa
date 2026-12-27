import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useListaDaLoja } from '../lib/dadosDaLoja'
import type { Servico } from '../types'
import { erroAoGravar } from '../lib/avisos'

const uid = () => Math.random().toString(36).slice(2, 10)

function normalizarServico(row: Record<string, unknown>): Servico {
  return {
    id:           row.id as string,
    nome:         row.nome as string,
    preco:        (row.preco as number | null) ?? undefined,
    tempEstimado: (row.tempEstimado as number | null) ?? undefined,
    duracaoDias:  (row.duracaoDias as number | null) ?? undefined,
  }
}

function paraLinha(id: string, lojaId: string, s: Omit<Servico, 'id'>) {
  return {
    id, lojaId,
    nome: s.nome, preco: s.preco ?? null, tempEstimado: s.tempEstimado ?? null, duracaoDias: s.duracaoDias ?? null,
  }
}

/**
 * Fonte de dados de `servicos` — décima primeira e última entidade migrada de
 * localStorage pro Supabase nesta fase (ver CLAUDE.md, "Migração de
 * entidades pro Supabase"), seguindo o mesmo modelo de useVeiculosSupabase.ts.
 */
export function useServicosSupabase(lojaId: string) {
  const [servicos, setServicos] = useState<Servico[]>([])

  useListaDaLoja({ tabela: 'servicos', lojaId, lista: servicos, setLista: setServicos, normalizar: normalizarServico })

  const adicionarServico = (s: Omit<Servico, 'id'>): void => {
    const id = uid()
    setServicos(prev => [...prev, { ...s, id }])

    supabase.from('servicos').insert(paraLinha(id, lojaId, s)).then(({ error }) => {
      if (error) {
        setServicos(prev => prev.filter(x => x.id !== id))
        erroAoGravar('Não foi possível salvar o serviço na nuvem. Tente novamente.')
      }
    })
  }

  const editarServico = (id: string, patch: Partial<Omit<Servico, 'id'>>) => {
    let anterior: Servico | undefined
    setServicos(prev => prev.map(x => {
      if (x.id !== id) return x
      anterior = x
      return { ...x, ...patch }
    }))

    // `undefined` some no JSON: sem virar null, apagar o preço na tela não apagava no banco
    const linha = {
      ...patch,
      ...('preco'        in patch ? { preco:        patch.preco        ?? null } : {}),
      ...('tempEstimado' in patch ? { tempEstimado: patch.tempEstimado ?? null } : {}),
    }
    supabase.from('servicos').update(linha).eq('id', id).eq('lojaId', lojaId).then(({ error }) => {
      if (error && anterior) {
        const snapshot = anterior
        setServicos(prev => prev.map(x => x.id === id ? snapshot : x))
        erroAoGravar('Não foi possível salvar a alteração do serviço na nuvem.')
      }
    })
  }

  const removerServico = (id: string) => {
    let removido: Servico | undefined
    let posicao = -1
    setServicos(prev => {
      posicao = prev.findIndex(x => x.id === id)
      removido = prev[posicao]
      return prev.filter(x => x.id !== id)
    })

    supabase.from('servicos').delete().eq('id', id).eq('lojaId', lojaId).then(({ error }) => {
      if (error && removido) {
        const item = removido
        const pos = posicao
        setServicos(prev => {
          const copia = [...prev]
          copia.splice(Math.min(pos, copia.length), 0, item)
          return copia
        })
        erroAoGravar('Não foi possível excluir o serviço na nuvem.')
      }
    })
  }

  return { servicos, adicionarServico, editarServico, removerServico }
}
