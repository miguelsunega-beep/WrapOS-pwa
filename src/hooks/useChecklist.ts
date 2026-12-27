import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { travouPeloTeste } from '../lib/assinatura'
import { CONFIG_PADRAO, soOsDados, type Checklist, type ConfigChecklist, type DadosChecklist } from '../lib/checklist'

/**
 * Checklists da loja (migration 031: tabela `checklists`, uma linha por OS, e
 * `configuracoes.checklist`). Fica fora do AppContext de propósito: nada é
 * buscado na abertura do app, só quando alguém abre a OS.
 */
export const lojaAtual = () => sessionStorage.getItem('wrapos_perfil_ativo') ?? ''
// Chave com a loja junto: trocar de conta sem recarregar nunca mostra dado da outra
const chave = (osId: string) => `${lojaAtual()}/${osId}`

const guardados = new Map<string, Checklist | null>()
const buscadoEm = new Map<string, number>()
const buscando = new Set<string>()
const configs = new Map<string, ConfigChecklist>()
const configBuscada = new Set<string>()
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach(f => f())
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }

const lista = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : [])

function normalizar(r: Record<string, unknown>): Checklist {
  const d = (r.dados ?? {}) as Partial<DadosChecklist>
  return {
    osId: r.osId as string, feitoPor: (r.feitoPor as string | null) ?? '', feitoEm: r.feitoEm as string,
    alteradoPor: (r.alteradoPor as string | null) ?? undefined, alteradoEm: (r.alteradoEm as string | null) ?? undefined,
    marcas: lista(d.marcas), fotos: d.fotos, itens: lista(d.itens), combustivel: d.combustivel, km: d.km, outros: d.outros, observacao: d.observacao, noPapel: d.noPapel,
  }
}

/** Busca o checklist da OS. false = não deu (sem internet): quem chamou tenta de novo. */
async function buscar(osId: string): Promise<boolean> {
  const k = chave(osId)
  if (buscando.has(k)) return true
  buscando.add(k)
  const antes = guardados.get(k)
  const { data, error } = await supabase.from('checklists').select('*').eq('lojaId', lojaAtual()).eq('osId', osId).maybeSingle()
  buscando.delete(k)
  if (error) return false
  buscadoEm.set(k, Date.now())
  if (guardados.get(k) !== antes) return true // salvaram aqui enquanto a busca ia e voltava
  const novo = data ? normalizar(data as Record<string, unknown>) : null
  if (antes === undefined || JSON.stringify(antes) !== JSON.stringify(novo)) { guardados.set(k, novo); avisar() }
  return true
}

/**
 * undefined = ainda buscando; null = não foi feito. Mostra na hora o que já tem e
 * confere de novo a cada vez que a OS abre: outra pessoa pode ter feito no celular dela.
 */
export function useChecklist(osId: string | null | undefined): Checklist | null | undefined {
  const c = useSyncExternalStore(assinar, () => (osId ? guardados.get(chave(osId)) : null))
  useEffect(() => {
    if (!osId || Date.now() - (buscadoEm.get(chave(osId)) ?? 0) < 20_000) return
    let espera: ReturnType<typeof setTimeout> | undefined
    let saiu = false
    const tentar = async (vez: number) => {
      if (!await buscar(osId) && !saiu && vez < 10) espera = setTimeout(() => void tentar(vez + 1), 4000)
    }
    void tentar(1)
    return () => { saiu = true; clearTimeout(espera) }
  }, [osId])
  return c
}

const lerConfig = (v: Partial<ConfigChecklist> | null | undefined): ConfigChecklist =>
  v ? { usar: v.usar !== false, itens: Array.isArray(v.itens) ? v.itens : CONFIG_PADRAO.itens } : CONFIG_PADRAO

// A última escolha da loja fica no aparelho: quem desligou o checklist não vê ele piscar ao abrir a 1ª OS
const noAparelho = (loja: string) => `wrapos_checklist_config_${loja}`
function configAtual(): ConfigChecklist {
  const loja = lojaAtual()
  if (!configs.has(loja)) {
    try { configs.set(loja, lerConfig(JSON.parse(localStorage.getItem(noAparelho(loja)) ?? 'null'))) } catch { configs.set(loja, CONFIG_PADRAO) }
  }
  return configs.get(loja)!
}
function guardarConfig(loja: string, c: ConfigChecklist) {
  configs.set(loja, c)
  try { localStorage.setItem(noAparelho(loja), JSON.stringify(c)) } catch { /* sem espaço: vale só nesta abertura */ }
  avisar()
}

/**
 * O que a loja escolheu em Configurações (usar ou não, e a lista de itens).
 * `buscar = false`: só a cópia do aparelho, por enquanto (janela montada mas fechada).
 */
export function useConfigChecklist(buscar = true): ConfigChecklist {
  const c = useSyncExternalStore(assinar, configAtual)
  useEffect(() => {
    const loja = lojaAtual()
    if (!buscar || configBuscada.has(loja)) return
    configBuscada.add(loja)
    const antes = configAtual()
    void supabase.from('configuracoes').select('checklist').eq('lojaId', loja).maybeSingle().then(({ data, error }) => {
      if (error) { configBuscada.delete(loja); return }
      if (configs.get(loja) !== antes) return // mudaram aqui enquanto a busca ia e voltava
      guardarConfig(loja, lerConfig((data as { checklist?: ConfigChecklist | null } | null)?.checklist))
    })
  }, [buscar])
  return c
}

export async function salvarConfigChecklist(nova: ConfigChecklist): Promise<'ok' | 'erro' | 'teste-acabou'> {
  const loja = lojaAtual()
  const antes = configAtual()
  guardarConfig(loja, nova)
  const { error } = await supabase.from('configuracoes').update({ checklist: nova }).eq('lojaId', loja)
  if (!error) return 'ok'
  guardarConfig(loja, antes)
  return travouPeloTeste(error) ? 'teste-acabou' : 'erro'
}

/**
 * Grava (ou regrava) o checklist da OS. Só vale depois que o banco confirma, e quem fez
 * e a hora vêm de lá: a chegada nunca muda; mexer depois fica marcado como alteração.
 * 'excluido' = apagaram o que estava salvo enquanto esta tela estava aberta.
 * 'teste-acabou' = o teste grátis da loja venceu e o banco barrou.
 * 'outra-pessoa' = já tinham salvado o desta OS (é um por OS); a tela passa a mostrar o que está no banco.
 */
export async function salvarChecklist(osId: string, dados: DadosChecklist): Promise<'ok' | 'erro' | 'outra-pessoa' | 'excluido' | 'teste-acabou'> {
  const k = chave(osId)
  const { data, error } = guardados.get(k)
    ? await supabase.from('checklists').update({ dados }).eq('lojaId', lojaAtual()).eq('osId', osId).select('*').maybeSingle()
    : await supabase.from('checklists').insert({ lojaId: lojaAtual(), osId, dados }).select('*').single()
  if (error?.code === '23505') {
    if (!await buscar(osId)) return 'erro'
    // A resposta da 1ª tentativa se perdeu no caminho, mas ela tinha gravado: está tudo certo
    const la = guardados.get(k)
    return la && JSON.stringify(soOsDados(la)) === JSON.stringify(dados) ? 'ok' : 'outra-pessoa'
  }
  if (error) return travouPeloTeste(error) ? 'teste-acabou' : 'erro'
  guardados.set(k, data ? normalizar(data as Record<string, unknown>) : null)
  buscadoEm.set(k, Date.now())
  avisar()
  return data ? 'ok' : 'excluido'
}

/** Exclui o checklist salvo da OS (migration 032: só quem tem a permissão "Excluir"). Já não existir também vale como excluído. */
export async function excluirChecklist(osId: string): Promise<'ok' | 'erro' | 'teste-acabou'> {
  const k = chave(osId)
  const { data, error } = await supabase.from('checklists').delete().eq('lojaId', lojaAtual()).eq('osId', osId).select('osId')
  if (error) return travouPeloTeste(error) ? 'teste-acabou' : 'erro'
  if (!data?.length) return await buscar(osId) && guardados.get(k) === null ? 'ok' : 'erro'
  guardados.set(k, null)
  buscadoEm.set(k, Date.now())
  avisar()
  return 'ok'
}
