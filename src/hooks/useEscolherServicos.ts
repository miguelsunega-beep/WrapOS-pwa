import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { MODELOS_SERVICOS } from '../lib/modelosServicos'

const normalizar = (s: string) => s.trim().toLowerCase()

export interface ItemEscolhido {
  nome: string
  /** Texto do campo de preço (vazio = sem preço). */
  preco: string
}

/**
 * Escolha de serviços a partir dos modelos prontos (boas-vindas e Nova OS de
 * loja sem serviço). Cada serviço escolhido vira um `adicionarServico` normal
 * — mesma gravação de Configurações → Serviços, sem nada novo no banco.
 */
export function useEscolherServicos(onConcluido?: (quantos: number) => void) {
  const { servicos, adicionarServico } = useApp()

  const [escolhidos, setEscolhidos] = useState<ItemEscolhido[]>([])
  const [extras, setExtras]         = useState<string[]>([])
  const [outroNome, setOutroNome]   = useState('')

  /** Nomes que a loja já tem no catálogo — aparecem marcados e travados. */
  const jaCadastrados = useMemo(
    () => new Set(servicos.map(s => normalizar(s.nome))),
    [servicos],
  )

  const estaEscolhido = (nome: string) => escolhidos.some(e => normalizar(e.nome) === normalizar(nome))
  const precoDe       = (nome: string) => escolhidos.find(e => normalizar(e.nome) === normalizar(nome))?.preco ?? ''

  const alternar = (nome: string) => {
    if (jaCadastrados.has(normalizar(nome))) return
    setEscolhidos(prev => prev.some(e => normalizar(e.nome) === normalizar(nome))
      ? prev.filter(e => normalizar(e.nome) !== normalizar(nome))
      : [...prev, { nome, preco: '' }])
  }

  const setPreco = (nome: string, preco: string) => {
    setEscolhidos(prev => prev.map(e => normalizar(e.nome) === normalizar(nome) ? { ...e, preco } : e))
  }

  /** Serviço que não está nos modelos: entra na lista já marcado. */
  const adicionarOutro = () => {
    const nome = outroNome.trim()
    if (!nome) return
    const existeNosModelos = MODELOS_SERVICOS.some(g => g.modelos.some(m => normalizar(m.nome) === normalizar(nome)))
    if (jaCadastrados.has(normalizar(nome))) {
      toast.info(`"${nome}" já está no seu catálogo.`)
      setOutroNome('')
      return
    }
    if (!existeNosModelos && !extras.some(x => normalizar(x) === normalizar(nome))) {
      setExtras(prev => [...prev, nome])
    }
    if (!estaEscolhido(nome)) setEscolhidos(prev => [...prev, { nome, preco: '' }])
    setOutroNome('')
  }

  const salvar = (): boolean => {
    if (escolhidos.length === 0) {
      toast.error('Escolha ao menos um serviço.')
      return false
    }
    for (const e of escolhidos) {
      const valor = e.preco.trim() === '' ? undefined : Math.max(0, parseFloat(e.preco.replace(',', '.')) || 0)
      adicionarServico({ nome: e.nome.trim(), preco: valor })
    }
    const n = escolhidos.length
    toast.success(n === 1 ? '1 serviço adicionado!' : `${n} serviços adicionados!`)
    setEscolhidos([])
    setExtras([])
    setOutroNome('')
    onConcluido?.(n)
    return true
  }

  return {
    grupos: MODELOS_SERVICOS,
    extras,
    jaCadastrados: (nome: string) => jaCadastrados.has(normalizar(nome)),
    estaEscolhido,
    precoDe,
    alternar,
    setPreco,
    outroNome, setOutroNome, adicionarOutro,
    quantos: escolhidos.length,
    salvar,
  }
}
