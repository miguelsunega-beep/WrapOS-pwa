import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useApp } from '../context/AppContext'
import { useAbrirEntrada } from '../context/JanelaEntrada'
import { chaveChecklistFechado, chaveLojaNova, gravarMarca, lerMarca } from '../lib/primeirosPassos'

/**
 * Cartão "Comece por aqui" no Início — só pra conta nova (ver
 * lib/primeirosPassos.ts), depois da tela de primeiros passos. Os serviços já
 * foram escolhidos lá; o cartão guia a 1ª entrada (cliente, carro e OS de uma vez).
 *
 * O progresso sai dos próprios dados da loja. Por que contar no banco em vez
 * de olhar só `servicos`/`ordens` do AppContext: as listas começam vazias até a
 * primeira busca voltar, e o cartão piscaria "pendente" numa loja que já fez.
 */

export type PassoId = 'servicos' | 'os'

export interface PassoChecklist {
  id: PassoId
  titulo: string
  descricao: string
  cta: string
  feito: boolean
  acao: () => void
}

interface Contagem { servicos: number; ordens: number }

export function useBoasVindas() {
  const abrirEntrada = useAbrirEntrada()
  const { servicos, ordens } = useApp()
  const lojaId = sessionStorage.getItem('wrapos_perfil_ativo') ?? ''

  const lojaNova = lerMarca(chaveLojaNova(lojaId)) === '1'
  const [fechado, setFechado]   = useState(() => lerMarca(chaveChecklistFechado(lojaId)) === '1')
  const [contagem, setContagem] = useState<Contagem | null>(null)
  const [servicosOpen, setServicosOpen] = useState(false)

  useEffect(() => {
    if (!lojaId || !lojaNova || fechado) return
    let cancelado = false
    const contar = (tabela: string) =>
      supabase.from(tabela).select('id', { count: 'exact', head: true }).eq('lojaId', lojaId)

    Promise.all([contar('servicos'), contar('ordens_servico')]).then(([s, o]) => {
      if (cancelado) return
      // Sem conexão ou erro: não mostra nada (melhor que mostrar errado).
      if (s.error || o.error) return
      setContagem({ servicos: s.count ?? 0, ordens: o.count ?? 0 })
    })
    return () => { cancelado = true }
  // Só na montagem / troca de loja: depois disso o progresso vem das listas ao vivo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lojaId])

  const feito = {
    servicos: servicos.length > 0 || (contagem?.servicos ?? 0) > 0,
    os:       ordens.length   > 0 || (contagem?.ordens   ?? 0) > 0,
  }

  const fecharChecklist = () => {
    gravarMarca(chaveChecklistFechado(lojaId))
    setFechado(true)
  }

  const passos: PassoChecklist[] = [
    {
      id:        'servicos',
      titulo:    'Escolha seus serviços',
      descricao: feito.servicos
        ? `${servicos.length || contagem?.servicos || 0} no catálogo`
        : 'Modelos prontos de PPF, envelopamento, insulfilm e estética',
      cta:       'Escolher',
      feito:     feito.servicos,
      acao:      () => setServicosOpen(true),
    },
    {
      id:        'os',
      titulo:    'Dê a primeira entrada',
      descricao: feito.os ? 'Feito' : 'Cliente, carro e serviço numa janela só',
      cta:       'Dar entrada',
      feito:     feito.os,
      acao:      () => abrirEntrada({ modo: 'entrada' }),
    },
  ]

  const feitos  = passos.filter(p => p.feito).length
  const proximo = passos.find(p => !p.feito)?.id ?? null

  return {
    mostrarChecklist: lojaNova && !fechado && contagem !== null,
    passos,
    feitos,
    total:            passos.length,
    proximo,
    tudoPronto:       feitos === passos.length,
    servicosOpen,
    fecharServicos:   () => setServicosOpen(false),
    fecharChecklist,
  }
}
