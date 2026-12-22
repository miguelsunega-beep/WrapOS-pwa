import { Loader2 } from 'lucide-react'
import { Button } from './Button'
import { useMeuNome } from '../hooks/useMeuNome'

/** Configurações → Seu nome (cada pessoa muda só o próprio). */
export function CartaoSeuNome({ inputCls, labelCls }: { inputCls: string; labelCls: string }) {
  const m = useMeuNome()
  return (
    <form className="flex flex-col md:flex-row md:items-end gap-3" onSubmit={e => { e.preventDefault(); m.salvar() }}>
      <div className="flex-1 md:max-w-md">
        <label className={labelCls} htmlFor="seu-nome">Nome</label>
        <input id="seu-nome" type="text" value={m.nome} onChange={e => m.setNome(e.target.value)} maxLength={60} className={inputCls} />
        {m.erro && <p className="text-[12px] mt-1" style={{ color: 'var(--wrap-danger)' }}>{m.erro}</p>}
        <p className="text-[13px] text-gray-500 mt-1.5">Seu login: {m.email}</p>
      </div>
      <Button type="submit" disabled={!m.podeSalvar} className="h-11 md:mb-[26px]">
        {m.salvando && <Loader2 size={15} className="animate-spin" />}
        Salvar nome
      </Button>
    </form>
  )
}
