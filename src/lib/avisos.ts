import { useEffect } from 'react'
import { toast, useSonner } from 'sonner'
import { TESTE_ACABOU } from './assinatura'
import { barradoPeloTeste, inicioDaFalha } from './supabase'

const ID = 'teste-acabou'
/** Aviso e gravação do mesmo toque nascem quase juntos. */
const MESMO_TOQUE = 2000

/** Quando cada aviso que está na tela apareceu. */
let nasceu = new Map<string | number, number>()

/** Anota a hora dos avisos (fica ao lado do Toaster). Sem desenho. */
export function RelogioDosAvisos() {
  const { toasts } = useSonner()
  useEffect(() => { nasceu = new Map(toasts.map(t => [t.id, nasceu.get(t.id) ?? Date.now()])) }, [toasts])
  return null
}

/**
 * Aviso de gravação que não deu certo. Muitas telas comemoram antes de o banco
 * responder: o "deu certo" do mesmo toque sai, o de outra ação fica.
 * Se foi a trava do teste grátis (033) que barrou, diz isso no lugar do texto da
 * tela, e uma vez só: uma ação pode gravar em várias tabelas e cada uma avisa.
 */
export function erroAoGravar(texto: string) {
  const trava = barradoPeloTeste()
  toast.getToasts().forEach(t => {
    if (t.id === ID) return
    const falso = !('type' in t && t.type === 'error') && Math.abs((nasceu.get(t.id) ?? Date.now()) - inicioDaFalha()) <= MESMO_TOQUE
    if (trava || falso) toast.dismiss(t.id)
  })
  if (trava) toast.error(TESTE_ACABOU, { id: ID })
  else toast.error(texto)
}
