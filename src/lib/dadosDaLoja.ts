import { useEffect, useRef, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { toast } from 'sonner'
import { gravacoesPendentes, supabase } from './supabase'

/**
 * Carga das listas da loja (clientes, OS, lançamentos...), num lugar só:
 *  - traz TODAS as linhas: o Supabase devolve no máximo 1.000 por pedido e não
 *    avisa que cortou. Loja movimentada passaria disso em poucos meses e OS e
 *    lançamentos sumiriam da tela (e das contas);
 *  - diz quando cada lista chegou, pra tela não mostrar "R$ 0" nem "nenhum
 *    cliente" enquanto carrega;
 *  - busca de novo quando a pessoa volta pro app depois de um tempo, pra ver o
 *    que foi mexido em outro aparelho sem precisar fechar e abrir.
 */

type Linha = Record<string, unknown>

/** Todas as linhas da tabela pra essa loja, em quantos pedidos for preciso. */
export async function buscarDaLoja(tabela: string, lojaId: string): Promise<{ linhas: Linha[] } | { erro: string }> {
  const primeira = await supabase.from(tabela).select('*').eq('lojaId', lojaId)
  if (primeira.error) return { erro: primeira.error.message }
  const linhas = (primeira.data ?? []) as Linha[]
  // O corte é sempre num número redondo (1.000 é o padrão). Só aí vale perguntar quantas existem.
  if (linhas.length === 0 || linhas.length % 100 !== 0) return { linhas }
  const { count } = await supabase.from(tabela).select('id', { count: 'exact', head: true }).eq('lojaId', lojaId)
  const total = count ?? linhas.length
  if (linhas.length >= total) return { linhas }

  // Veio cortada: busca por páginas do tamanho que o servidor aceita, numa ordem fixa
  const porVez = linhas.length
  const paginas = await Promise.all(
    Array.from({ length: Math.ceil(total / porVez) }, (_, i) =>
      supabase.from(tabela).select('*').eq('lojaId', lojaId).order('id').range(i * porVez, (i + 1) * porVez - 1)),
  )
  const falha = paginas.find(p => p.error)
  if (falha?.error) return { erro: falha.error.message }
  return { linhas: paginas.flatMap(p => (p.data ?? []) as Linha[]) }
}

// ── Quais listas já chegaram ──────────────────────────────────────
const chegaram = new Set<string>()
const ouvintes = new Set<() => void>()
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }

export function marcarCarregada(tabela: string, lojaId: string) {
  const chave = `${lojaId}:${tabela}`
  if (chegaram.has(chave)) return
  chegaram.add(chave)
  ouvintes.forEach(f => f())
}

/** Todas essas listas já chegaram do banco? Enquanto não, a tela mostra o esqueleto. */
export function useCarregado(...tabelas: string[]): boolean {
  const lojaId = sessionStorage.getItem('wrapos_perfil_ativo') ?? ''
  return useSyncExternalStore(assinar, () => tabelas.every(t => chegaram.has(`${lojaId}:${t}`)))
}

// ── Entrega em lote ───────────────────────────────────────────────
// Na abertura as onze listas chegam quase juntas. Cada uma redesenhava o app
// inteiro ao chegar; entregando as que vieram na mesma leva de uma vez, ele se
// desenha duas ou três vezes, e a primeira tela aparece antes.
let leva: { por: () => void; tabela: string; lojaId: string }[] = []
let relogio = 0
let abriuEm = 0

/** `por` coloca os dados no estado; a lista só conta como carregada depois disso. */
export function entregar(por: () => void, tabela: string, lojaId: string) {
  if (leva.length === 0) abriuEm = performance.now()
  leva.push({ por, tabela, lojaId })
  window.clearTimeout(relogio)
  // Espera 25 ms de silêncio, e nunca mais que 120 ms desde a primeira
  relogio = window.setTimeout(() => {
    const pronta = leva
    leva = []
    flushSync(() => pronta.forEach(x => x.por()))
    pronta.forEach(x => marcarCarregada(x.tabela, x.lojaId))
  }, Math.max(0, Math.min(25, 120 - (performance.now() - abriuEm))))
}

// ── Voltar pro app ────────────────────────────────────────────────
/** Tempo fora da tela a partir do qual vale buscar tudo de novo. */
const PARADO_MS = 60_000
let saiuEm: number | null = null
const aoVoltar = new Set<() => void>()

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { saiuEm = Date.now(); return }
  const fora = saiuEm === null ? 0 : Date.now() - saiuEm
  saiuEm = null
  if (fora >= PARADO_MS) aoVoltar.forEach(f => f())
})

// ── Sem conexão ───────────────────────────────────────────────────
/** Listas que não vieram. Uma tentativa nova (botão do aviso ou a internet voltando) refaz todas. */
const falharam = new Set<() => void>()
function tentarDeNovo() {
  const lista = [...falharam]
  falharam.clear()
  lista.forEach(f => f())
}
window.addEventListener('online', tentarDeNovo)

function avisarSemConexao() {
  // Mesmo id: as nove listas falhando juntas viram um aviso só
  toast.error('Sem conexão com o servidor', {
    id: 'sem-conexao', duration: Infinity,
    description: 'Confira a internet.',
    action: { label: 'Tentar de novo', onClick: tentarDeNovo },
  })
}

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms))

interface Opcoes<T> {
  tabela:     string
  lojaId:     string
  lista:      T[]
  setLista:   (l: T[]) => void
  normalizar: (linha: Linha) => T
}

/** Carrega a lista ao abrir o app e de novo quando a pessoa volta pra ele. */
export function useListaDaLoja<T>({ tabela, lojaId, lista, setLista, normalizar }: Opcoes<T>) {
  const atual = useRef(lista)
  atual.current = lista

  useEffect(() => {
    let cancelado = false

    const carregar = async () => {
      const r = await buscarDaLoja(tabela, lojaId)
      if (cancelado) return
      if ('erro' in r) { falharam.add(carregar); avisarSemConexao(); return }
      entregar(() => { if (!cancelado) setLista(r.linhas.map(normalizar)) }, tabela, lojaId)
      if (falharam.size === 0) toast.dismiss('sem-conexao')
    }

    const atualizar = async () => {
      if (falharam.has(carregar)) { falharam.delete(carregar); void carregar(); return }
      // Só troca a lista se nada foi gravado nem mexido enquanto a busca ia e voltava:
      // o que está na tela é mais novo que o que estava no banco quando ela saiu.
      for (let i = 0; i < 4 && !cancelado; i++) {
        if (gravacoesPendentes() > 0) { await esperar(1500); continue }
        const antes = atual.current
        const r = await buscarDaLoja(tabela, lojaId)
        if (cancelado || 'erro' in r) return
        if (gravacoesPendentes() === 0 && atual.current === antes) { setLista(r.linhas.map(normalizar)); return }
        await esperar(1500)
      }
    }

    void carregar()
    aoVoltar.add(atualizar)
    return () => {
      cancelado = true
      aoVoltar.delete(atualizar)
      falharam.delete(carregar)
    }
  // `normalizar` e `setLista` são sempre os mesmos; a lista só recarrega se trocar de loja
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabela, lojaId])
}
