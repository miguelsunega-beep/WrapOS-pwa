import { toast } from 'sonner'
import { TESTE_ACABOU } from './assinatura'
import { barradoPeloTeste } from './supabase'

const ID = 'teste-acabou'

/**
 * Aviso de gravação que não deu certo. Se foi a trava do teste grátis (033) que
 * barrou, diz isso no lugar do texto da tela, e uma vez só: uma ação pode gravar
 * em várias tabelas e cada uma avisa por conta própria.
 * Agenda e estoque comemoram antes de o banco responder: esse "deu certo" sai.
 */
export function erroAoGravar(texto: string) {
  if (!barradoPeloTeste()) { toast.error(texto); return }
  toast.getToasts().forEach(t => { if (t.id !== ID) toast.dismiss(t.id) })
  toast.error(TESTE_ACABOU, { id: ID })
}
