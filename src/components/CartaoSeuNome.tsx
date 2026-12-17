import { Loader2, UserRound } from 'lucide-react'
import { Card } from './Card'
import { Button } from './Button'
import { useMeuNome } from '../hooks/useMeuNome'

/** Configurações → Seu nome (cada pessoa muda só o próprio). */
export function CartaoSeuNome({ inputCls, labelCls }: { inputCls: string; labelCls: string }) {
  const m = useMeuNome()
  return (
    <Card>
      <div className="flex items-center gap-2.5 mb-4">
        <div className="w-8 h-8 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
          <UserRound size={15} className="text-accent" />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-ui-text">Seu nome</h2>
          <p className="text-[11px] text-gray-600">É como você aparece no sistema e no histórico. Login: {m.email}</p>
        </div>
      </div>
      <form className="flex flex-col md:flex-row md:items-end gap-3" onSubmit={e => { e.preventDefault(); m.salvar() }}>
        <div className="flex-1 md:max-w-md">
          <label className={labelCls}>Nome</label>
          <input
            type="text"
            value={m.nome}
            onChange={e => m.setNome(e.target.value)}
            maxLength={60}
            className={inputCls}
          />
          {m.erro && <p className="text-[12px] mt-1" style={{ color: 'var(--wrap-danger)' }}>{m.erro}</p>}
        </div>
        <Button type="submit" disabled={!m.podeSalvar} className="md:mb-px">
          {m.salvando && <Loader2 size={15} className="animate-spin" />}
          Salvar nome
        </Button>
      </form>
    </Card>
  )
}
