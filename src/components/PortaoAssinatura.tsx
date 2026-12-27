import { useEffect, useState, type ReactNode } from 'react'
import { usePerfil } from '../context/PerfilContext'
import { useAssinatura } from '../hooks/useAssinatura'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { textoFalta } from '../lib/assinatura'
import { Modal } from './Modal'
import { Planos } from './Planos'

/** Nome da loja pra mensagem do WhatsApp (busca só quando os planos aparecem). */
function useNomeLoja(buscar: boolean) {
  const [nome, setNome] = useState('')
  useEffect(() => {
    if (!buscar) return
    let vivo = true
    supabase.from('configuracoes').select('nomeLoja').maybeSingle()
      .then(({ data }) => { if (vivo && data) setNome(String(data.nomeLoja ?? '')) })
    return () => { vivo = false }
  }, [buscar])
  return nome
}

/**
 * Teste grátis em volta do sistema: avisa o dono quando está acabando e, no
 * fim, mostra os planos. Loja sem prazo ou com plano passa direto.
 */
export function PortaoAssinatura({ children }: { children: ReactNode }) {
  const { usuario, dono } = usePerfil()
  const { signOut } = useAuth()
  const { assinatura, mostrarAviso, fecharAviso, soConsulta, consultar } = useAssinatura(usuario.lojaId, dono)
  const [verPlanos, setVerPlanos] = useState(false)

  const encerrada = assinatura.situacao === 'encerrada'
  const nomeLoja = useNomeLoja(encerrada || mostrarAviso)

  if (encerrada && !soConsulta) {
    return (
      <div className="min-h-app bg-surface-900 flex flex-col items-center justify-center modal-overlay-safe">
        <div className="w-full max-w-md bg-surface-800 border border-ui-border rounded-2xl p-6 max-md:p-5">
          <h1 className="text-[22px] font-extrabold text-ui-text leading-tight">Seu teste grátis acabou</h1>
          <p className="text-[15px] text-gray-500 mt-2 mb-5">
            Nada foi apagado: clientes, carros e OS continuam guardados.{' '}
            {dono ? 'Escolha um plano pra voltar a usar.' : 'Fale com o dono da loja pra escolher um plano.'}
          </p>
          {dono && <Planos nomeLoja={nomeLoja} />}
          <button
            onClick={() => consultar(true)}
            className="mt-4 w-full h-12 rounded-[12px] border border-ui-border bg-surface-800 text-[15px] font-bold text-ui-text active:bg-surface-600"
          >
            Só consultar meus dados
          </button>
          <button onClick={signOut} className="mt-1 w-full h-11 text-[14px] font-semibold text-gray-500">Sair</button>
        </div>
      </div>
    )
  }

  const fechar = () => { fecharAviso(); setVerPlanos(false) }

  return (
    <>
      {children}

      {encerrada && (
        <div className="fixed left-0 right-0 z-40 flex justify-center px-4 pointer-events-none bottom-5 max-md:bottom-[calc(var(--barra-altura)+var(--safe-bottom)+12px)]">
          <div className="pointer-events-auto flex items-center gap-3 rounded-[14px] border border-ui-border bg-surface-800 shadow-2xl pl-4 pr-2 py-2">
            <span className="text-[14px] font-semibold text-ui-text">Só consulta: o teste acabou</span>
            <button onClick={() => consultar(false)} className="h-11 px-4 rounded-[12px] bg-accent text-white text-[14px] font-extrabold">Ver planos</button>
          </div>
        </div>
      )}

      <Modal isOpen={mostrarAviso} onClose={fechar} title="Teste grátis" size="sm">
        <p className="text-[22px] font-extrabold text-ui-text leading-tight">{textoFalta(assinatura.dias ?? 0)} do seu teste</p>
        <p className="text-[15px] text-gray-500 mt-2">Quando acabar, é só escolher um plano pra continuar. Nada do que você cadastrou se perde.</p>
        {verPlanos && <div className="mt-4"><Planos nomeLoja={nomeLoja} /></div>}
        <div className="flex gap-2 mt-5">
          {!verPlanos && (
            <button onClick={() => setVerPlanos(true)} className="flex-1 h-12 rounded-[12px] border border-ui-border text-[15px] font-bold text-ui-text active:bg-surface-600">Ver planos</button>
          )}
          <button onClick={fechar} className="flex-1 h-12 rounded-[12px] bg-accent text-white text-[15px] font-extrabold active:opacity-70">Ok, entendi</button>
        </div>
      </Modal>
    </>
  )
}
