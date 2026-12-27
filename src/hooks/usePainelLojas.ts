import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { nomeDoPlano, type PlanoId, type Situacao } from '../lib/assinatura'

export interface LojaPainel {
  id:       string
  nome:     string
  criadaEm: string
  dono:     string | null
  email:    string | null
  situacao: Situacao
  dias:     number | null
  plano:    PlanoId | null
  codigo:   string | null
  pessoas:  number
  totalOS:  number
  ultimaOS: string | null
}

export interface CodigoTeste { codigo: string; dias: number; para: string; valeAte: string }

/** As funções da 031 levantam erros em português; o resto vira um texto comum. */
const erroLegivel = (e: { message?: string } | null) =>
  e?.message && /^(Só|Escreva|Escolha|Essa|Plano)/.test(e.message) ? e.message : 'Não deu certo. Tente de novo.'

/** Painel do WrapOS (/painel): prazo, plano e códigos de cada loja. Só administrador; o banco confere. */
export function usePainelLojas() {
  const [estado,  setEstado]  = useState<'carregando' | 'pronto' | 'negado' | 'erro'>('carregando')
  const [lojas,   setLojas]   = useState<LojaPainel[]>([])
  const [codigos, setCodigos] = useState<CodigoTeste[]>([])
  const [ocupado, setOcupado] = useState(false)

  const carregar = useCallback(async () => {
    const [l, c] = await Promise.all([supabase.rpc('admin_listar_lojas'), supabase.rpc('admin_listar_codigos')])
    const erro = l.error ?? c.error
    if (erro) { setEstado(/administrador/.test(erro.message) ? 'negado' : 'erro'); return }
    setLojas((l.data ?? []) as LojaPainel[])
    setCodigos((c.data ?? []) as CodigoTeste[])
    setEstado('pronto')
  }, [])

  useEffect(() => { void carregar() }, [carregar])

  async function executar(fn: string, args: Record<string, unknown>, ok: string): Promise<boolean> {
    setOcupado(true)
    const { error } = await supabase.rpc(fn, args)
    if (!error) await carregar()
    setOcupado(false)
    if (error) { toast.error(erroLegivel(error)); return false }
    toast.success(ok)
    return true
  }

  const darDias       = (l: LojaPainel, dias: number) => executar('admin_dar_dias', { p_loja: l.id, p_dias: dias }, `Mais ${dias} dias pra ${l.nome}.`)
  const encerrarTeste = (l: LojaPainel) => executar('admin_encerrar_teste', { p_loja: l.id }, `Teste de ${l.nome} encerrado.`)
  const definirPlano  = (l: LojaPainel, plano: PlanoId | null) =>
    executar('admin_definir_plano', { p_loja: l.id, p_plano: plano }, plano ? `${l.nome} no plano ${nomeDoPlano(plano)}.` : `Plano de ${l.nome} retirado.`)
  const cancelarCodigo = (codigo: string) => executar('admin_cancelar_codigo', { p_codigo: codigo }, 'Código cancelado.')

  async function criarCodigo(para: string, dias: number): Promise<string | null> {
    setOcupado(true)
    const { data, error } = await supabase.rpc('admin_criar_codigo', { p_para: para.trim(), p_dias: dias })
    if (!error) await carregar()
    setOcupado(false)
    if (error) { toast.error(erroLegivel(error)); return null }
    return String(data)
  }

  return { estado, lojas, codigos, ocupado, carregar, darDias, encerrarTeste, definirPlano, cancelarCodigo, criarCodigo }
}
