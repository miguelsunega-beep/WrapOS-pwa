import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useApp } from '../context/AppContext'
import { chaveChecklistFechado, chaveLojaNova, gravarMarca, lerMarca } from '../lib/primeirosPassos'

/**
 * Cartão "Comece por aqui" no Início — só pra conta nova (ver
 * lib/primeirosPassos.ts), depois da tela de primeiros passos. Os serviços já
 * foram escolhidos lá; o cartão guia o 1º cliente e a 1ª OS.
 *
 * O progresso sai dos próprios dados da loja. Por que contar no banco em vez
 * de olhar só `clientes`/`ordens` do AppContext: as listas começam vazias até a
 * primeira busca voltar, e o cartão piscaria "pendente" numa loja que já fez.
 */

export type PassoId = 'servicos' | 'cliente' | 'os'

export interface PassoChecklist {
  id: PassoId
  titulo: string
  descricao: string
  cta: string
  feito: boolean
  acao: () => void
}

interface Contagem { servicos: number; clientes: number; ordens: number }

export function useBoasVindas() {
  const navigate = useNavigate()
  const { servicos, clientes, ordens } = useApp()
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

    Promise.all([contar('servicos'), contar('clientes'), contar('ordens_servico')]).then(([s, c, o]) => {
      if (cancelado) return
      // Sem conexão ou erro: não mostra nada (melhor que mostrar errado).
      if (s.error || c.error || o.error) return
      setContagem({ servicos: s.count ?? 0, clientes: c.count ?? 0, ordens: o.count ?? 0 })
    })
    return () => { cancelado = true }
  // Só na montagem / troca de loja: depois disso o progresso vem das listas ao vivo.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lojaId])

  const feito = {
    servicos: servicos.length > 0 || (contagem?.servicos ?? 0) > 0,
    cliente:  clientes.length > 0 || (contagem?.clientes ?? 0) > 0,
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
      id:        'cliente',
      titulo:    'Cadastre seu primeiro cliente',
      descricao: feito.cliente ? 'Feito' : 'Nome, telefone e o carro dele',
      cta:       'Cadastrar',
      feito:     feito.cliente,
      acao:      () => navigate('/clientes', { state: { novoCliente: true, voltarAoInicio: true } }),
    },
    {
      id:        'os',
      titulo:    'Abra sua primeira OS',
      descricao: feito.os ? 'Feito' : 'O carro entra no pátio e você acompanha até a entrega',
      cta:       'Abrir OS',
      feito:     feito.os,
      acao:      () => navigate('/ordens', { state: { novaOS: true, voltarAoInicio: true } }),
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
