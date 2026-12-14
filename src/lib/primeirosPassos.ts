/**
 * Regras do "primeiros passos" (conta nova): quem vê a tela antes do sistema e
 * o cartão "Comece por aqui" no Início. Nada disso fica no banco — só a data de
 * criação da loja (que já existe em `lojas.createdAt`) e marcas no navegador.
 */

/**
 * Só loja criada a partir deste momento é "conta nova". Lojas anteriores
 * (Germany, Dennin, Soul Wraps, contas de teste) nunca veem nada disso.
 * Publicado em 13/12/2026, valendo pra lojas criadas a partir desse dia.
 */
export const PRIMEIROS_PASSOS_DESDE = '2026-12-13T00:00:00-03:00'

export function lojaEhNova(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false
  const criada = new Date(createdAt).getTime()
  if (Number.isNaN(criada)) return false
  return criada >= new Date(PRIMEIROS_PASSOS_DESDE).getTime()
}

/** '1' = loja nova, '0' = loja antiga. Data de criação não muda: basta descobrir uma vez. */
export const chaveLojaNova      = (lojaId: string) => `wrapos_loja_nova_${lojaId}`
/** Serviços já escolhidos: a tela antes do sistema não aparece mais neste aparelho. */
export const chavePortaoOk      = (lojaId: string) => `wrapos_portao_ok_${lojaId}`
/** Cartão "Comece por aqui" fechado pela loja. */
export const chaveChecklistFechado = (lojaId: string) => `wrapos_checklist_fechado_${lojaId}`

export function lerMarca(chave: string): string | null {
  try { return localStorage.getItem(chave) } catch { return null }
}

export function gravarMarca(chave: string, valor = '1') {
  try { localStorage.setItem(chave, valor) } catch { /* sem storage: só não lembra */ }
}
