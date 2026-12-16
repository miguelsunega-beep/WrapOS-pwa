import { useEffect, useState } from 'react'
import { recortarLogo } from '../utils/imagem'

/** Logos já recortadas nesta sessão (a mesma logo é usada em todo orçamento). */
const recortadas = new Map<string, string>()

/**
 * A logo da loja sem a sobra vazia em volta, pros documentos. Logos gravadas
 * antes do corte no envio (ou que vieram num quadrado com muito espaço em
 * branco) saíam pequenas no orçamento. Enquanto recorta (uma vez por sessão,
 * leva milissegundos) devolve a original.
 */
export function useLogoRecortado(logo: string | undefined): string | undefined {
  const [, atualizar] = useState(0)

  useEffect(() => {
    if (!logo || recortadas.has(logo)) return
    let vivo = true
    recortarLogo(logo)
      .catch(() => logo)
      .then(r => {
        recortadas.set(logo, r)
        if (vivo) atualizar(n => n + 1)
      })
    return () => { vivo = false }
  }, [logo])

  if (!logo) return undefined
  return recortadas.get(logo) ?? logo
}
