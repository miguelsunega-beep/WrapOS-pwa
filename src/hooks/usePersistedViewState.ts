import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

/**
 * Prefixo de todas as chaves de preferência de visualização no sessionStorage.
 * `useAuth().signOut()` apaga tudo que começa com ele.
 */
export const VIEW_STATE_PREFIX = 'wrapos_view_'

function chaveDe(tela: string, campo: string): string {
  let lojaId = ''
  try { lojaId = sessionStorage.getItem('wrapos_perfil_ativo') ?? '' } catch { /* storage bloqueado */ }
  return `${VIEW_STATE_PREFIX}${lojaId}_${tela}_${campo}`
}

/**
 * Mesmo contrato do `useState`, mas o valor sobrevive à troca de tela dentro da
 * sessão (sessionStorage, chave por tela + lojaId). Só pra PREFERÊNCIA DE
 * VISUALIZAÇÃO (modo dia/semana/mês, filtros, aba interna, período, busca) —
 * nunca pra dado de negócio, que vive no Supabase.
 *
 * `valido` descarta um valor salvo que não faz mais sentido (ex.: mês que saiu
 * da lista dos últimos 6, chave de filtro que mudou) e cai no `inicial`.
 */
export function usePersistedViewState<T>(
  tela: string,
  campo: string,
  inicial: T | (() => T),
  valido?: (v: unknown) => boolean,
): [T, Dispatch<SetStateAction<T>>] {
  const chave = chaveDe(tela, campo)

  const [valor, setValor] = useState<T>(() => {
    try {
      const salvo = sessionStorage.getItem(chave)
      if (salvo !== null) {
        const parsed: unknown = JSON.parse(salvo)
        if (!valido || valido(parsed)) return parsed as T
      }
    } catch { /* JSON inválido ou storage bloqueado — usa o inicial */ }
    return typeof inicial === 'function' ? (inicial as () => T)() : inicial
  })

  useEffect(() => {
    try { sessionStorage.setItem(chave, JSON.stringify(valor)) } catch { /* ignora */ }
  }, [chave, valor])

  return [valor, setValor]
}

/** Valida que `v` é um dos valores permitidos (pra uniões de string). */
export const umDe = (...opcoes: readonly unknown[]) => (v: unknown) => opcoes.includes(v)

/** Valida um Record<string, boolean> com exatamente as chaves esperadas. */
export const recordDeBooleans = (chaves: readonly string[]) => (v: unknown) =>
  typeof v === 'object' && v !== null && !Array.isArray(v) &&
  chaves.length === Object.keys(v).length &&
  chaves.every(k => typeof (v as Record<string, unknown>)[k] === 'boolean')
