import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useListaDaLoja } from '../lib/dadosDaLoja'
import type { Instalador } from '../types'
import { erroAoGravar } from '../lib/avisos'

const uid = () => Math.random().toString(36).slice(2, 10)

function normalizarInstalador(row: Record<string, unknown>): Instalador {
  return {
    id:             row.id as string,
    nome:           row.nome as string,
    // `especialidades` é `String[]` no Postgres — confirmado via teste manual
    // contra o projeto DEV que supabase-js/PostgREST já retorna array nativo,
    // sem precisar de JSON.parse (mesmo comportamento de `servicos`/
    // `materiaisUsados` em ordens_servico, que também não precisam de parse).
    especialidades: row.especialidades as string[],
    comissaoPadrao: row.comissaoPadrao as number,
    ativo:          row.ativo as boolean,
  }
}

function paraLinha(id: string, lojaId: string, i: Omit<Instalador, 'id'>) {
  return {
    id, lojaId,
    nome: i.nome, especialidades: i.especialidades, comissaoPadrao: i.comissaoPadrao, ativo: i.ativo,
  }
}

/**
 * Fonte de dados de `instaladores` — sétima entidade migrada de localStorage
 * pro Supabase (ver CLAUDE.md, "Migração de entidades pro Supabase"),
 * seguindo o mesmo modelo de useVeiculosSupabase.ts.
 */
export function useInstaladoresSupabase(lojaId: string) {
  const [instaladores, setInstaladores] = useState<Instalador[]>([])

  useListaDaLoja({ tabela: 'instaladores', lojaId, lista: instaladores, setLista: setInstaladores, normalizar: normalizarInstalador })

  const adicionarInstalador = (i: Omit<Instalador, 'id'>): void => {
    const id = uid()
    setInstaladores(prev => [...prev, { ...i, id }])

    supabase.from('instaladores').insert(paraLinha(id, lojaId, i)).then(({ error }) => {
      if (error) {
        setInstaladores(prev => prev.filter(x => x.id !== id))
        erroAoGravar('Não foi possível salvar o instalador na nuvem. Tente novamente.')
      }
    })
  }

  const editarInstalador = (id: string, patch: Partial<Omit<Instalador, 'id'>>) => {
    let anterior: Instalador | undefined
    setInstaladores(prev => prev.map(x => {
      if (x.id !== id) return x
      anterior = x
      return { ...x, ...patch }
    }))

    supabase.from('instaladores').update(patch).eq('id', id).eq('lojaId', lojaId).then(({ error }) => {
      if (error && anterior) {
        const snapshot = anterior
        setInstaladores(prev => prev.map(x => x.id === id ? snapshot : x))
        erroAoGravar('Não foi possível salvar a alteração do instalador na nuvem.')
      }
    })
  }

  const removerInstalador = (id: string) => {
    let removido: Instalador | undefined
    let posicao = -1
    setInstaladores(prev => {
      posicao = prev.findIndex(x => x.id === id)
      removido = prev[posicao]
      return prev.filter(x => x.id !== id)
    })

    supabase.from('instaladores').delete().eq('id', id).eq('lojaId', lojaId).then(({ error }) => {
      if (error && removido) {
        const item = removido
        const pos = posicao
        setInstaladores(prev => {
          const copia = [...prev]
          copia.splice(Math.min(pos, copia.length), 0, item)
          return copia
        })
        erroAoGravar('Não foi possível excluir o instalador na nuvem.')
      }
    })
  }

  return { instaladores, adicionarInstalador, editarInstalador, removerInstalador }
}
