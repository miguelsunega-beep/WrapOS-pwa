import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { reduzirFoto } from '../utils/imagem'
import { lojaAtual } from './useChecklist'

/**
 * Fotos do checklist (migration 031): balde privado `checklist`, um arquivo por foto em
 * `loja/os/nome.jpg`. O checklist guarda só o nome. A foto sobe na hora que é tirada:
 * se o iPhone recarregar o app no meio da vistoria, ela já está guardada.
 */
const BALDE = 'checklist'
const caminho = (osId: string, nome: string) => `${lojaAtual()}/${osId}/${nome}`

/** Fotos já vistas nesta sessão (caminho → endereço local). Não baixa a mesma duas vezes. */
const vistas = new Map<string, string>()
const buscando = new Map<string, Promise<string | null>>()

export const novoIdCurto = () => Math.random().toString(36).slice(2, 10)

/** Encolhe no aparelho e sobe. Devolve o nome pra guardar no checklist. */
export async function subirFoto(osId: string, foto: Blob): Promise<string | null> {
  const nome = `${Date.now().toString(36)}-${novoIdCurto()}.jpg`
  const { error } = await supabase.storage.from(BALDE).upload(caminho(osId, nome), foto, { contentType: 'image/jpeg', cacheControl: '31536000' })
  if (error) return null
  vistas.set(caminho(osId, nome), URL.createObjectURL(foto))
  return nome
}
export { reduzirFoto }

/** Foto barrada volta do storage com um erro qualquer: aqui se confere se foi o teste grátis que venceu. */
export async function testeVenceu(): Promise<boolean> {
  const { data } = await supabase.rpc('minha_assinatura')
  return (data as { situacao?: string } | null)?.situacao === 'encerrada'
}

/** Tira do banco uma foto que não chegou a ser salva. A que já faz parte de um checklist o banco não deixa apagar. */
export function apagarFoto(osId: string, nome: string) {
  void supabase.storage.from(BALDE).remove([caminho(osId, nome)])
}

export function buscarFoto(osId: string, nome: string): Promise<string | null> {
  const c = caminho(osId, nome)
  const pronta = vistas.get(c)
  if (pronta) return Promise.resolve(pronta)
  let p = buscando.get(c)
  if (!p) {
    p = supabase.storage.from(BALDE).download(c).then(({ data }) => {
      buscando.delete(c)
      if (!data) return null
      const url = URL.createObjectURL(data)
      vistas.set(c, url)
      return url
    }).catch(() => { buscando.delete(c); return null })
    buscando.set(c, p)
  }
  return p
}

/** undefined = buscando; null = não carregou. */
export function useFoto(osId: string, nome: string): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(() => vistas.get(caminho(osId, nome)))
  useEffect(() => {
    let vivo = true
    void buscarFoto(osId, nome).then(u => { if (vivo) setUrl(u) })
    return () => { vivo = false }
  }, [osId, nome])
  return url
}

/** Todas de uma vez, pra folha: undefined enquanto falta alguma. */
export function useFotos(osId: string | undefined, nomes: string[]): Map<string, string | null> | undefined {
  const chave = nomes.join('|')
  const [r, setR] = useState<{ chave: string; mapa: Map<string, string | null> }>()
  useEffect(() => {
    let vivo = true
    const lista = chave ? chave.split('|') : []
    void Promise.all(lista.map(async n => [n, osId ? await buscarFoto(osId, n) : null] as const))
      .then(pares => { if (vivo) setR({ chave, mapa: new Map(pares) }) })
    return () => { vivo = false }
  }, [osId, chave])
  return r?.chave === chave ? r.mapa : undefined
}
