import { useState } from 'react'
import { Plus, Printer, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from './Button'
import { Chave } from './CampoRecebimento'
import { useJanelaChecklist } from '../context/JanelaChecklist'
import { salvarConfigChecklist, useConfigChecklist } from '../hooks/useChecklist'
import { TESTE_ACABOU } from '../lib/assinatura'
import { MAX_ITENS, type ConfigChecklist } from '../lib/checklist'

/** Configurações → Checklist: usar ou não, a lista do "Ficou no carro" e a folha em branco. Cada mudança já fica salva. */
export function CartaoChecklist({ inputCls }: { inputCls: string }) {
  const config = useConfigChecklist()
  const { imprimir } = useJanelaChecklist()
  const [novo, setNovo] = useState('')

  const gravar = async (c: ConfigChecklist) => {
    const r = await salvarConfigChecklist(c)
    if (r !== 'ok') toast.error(r === 'teste-acabou' ? TESTE_ACABOU : 'Não foi salvo. Confira a internet e tente de novo.')
  }
  const adicionar = () => {
    const nome = novo.trim()
    if (!nome) return
    setNovo('')
    if (!config.itens.some(i => i.toLowerCase() === nome.toLowerCase())) void gravar({ ...config, itens: [...config.itens, nome] })
  }

  return (
    <div className="space-y-5">
      <label className="flex items-center justify-between gap-4 min-h-[44px] max-w-md cursor-pointer">
        <span>
          <span className="block text-[15px] font-semibold text-ui-text">Mostrar o checklist na OS</span>
          <span className="block text-[13px] text-gray-500">É sempre opcional. Desligado, ele some do sistema.</span>
        </span>
        <Chave ligada={config.usar} onChange={usar => gravar({ ...config, usar })} />
      </label>

      {config.usar && (
        <>
          <div>
            <p className="text-[14px] font-bold text-ui-text">Itens do "Ficou no carro"</p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {config.itens.map(i => (
                <span key={i} className="inline-flex items-center h-10 pl-3.5 rounded-[11px] border border-ui-border bg-surface-700 text-[14px] font-semibold text-ui-text">
                  {i}
                  <button type="button" onClick={() => gravar({ ...config, itens: config.itens.filter(x => x !== i) })} aria-label={`Tirar ${i}`} className="w-10 h-10 flex items-center justify-center text-gray-500 md:hover:text-red-400"><X size={15} /></button>
                </span>
              ))}
            </div>
            {config.itens.length < MAX_ITENS ? (
              <form className="flex gap-2 items-end max-w-md mt-1" onSubmit={e => { e.preventDefault(); adicionar() }}>
                <input value={novo} onChange={e => setNovo(e.target.value)} maxLength={28} placeholder="Outro item, ex.: Tag do pedágio" aria-label="Novo item do checklist" autoComplete="off" className={inputCls} />
                <Button type="submit" variant="secondary" className="h-11 shrink-0"><Plus size={16} /> Incluir</Button>
              </form>
            ) : (
              <p className="text-[13px] text-gray-500 mt-2">São {MAX_ITENS} itens, o que cabe bem na folha. Pra incluir outro, tire um.</p>
            )}
          </div>

          <div className="pt-4 border-t border-ui-border">
            <p className="text-[14px] font-bold text-ui-text">Folha pra preencher na caneta</p>
            <p className="text-[13px] text-gray-500 mt-0.5 mb-3">Sai com a logo e os dados da loja. Imprima várias e deixe na prancheta. Pra uma folha já com o cliente e o carro, imprima de dentro da OS.</p>
            <Button variant="secondary" onClick={() => imprimir()} className="h-11"><Printer size={16} /> Imprimir em branco</Button>
          </div>
        </>
      )}
    </div>
  )
}
