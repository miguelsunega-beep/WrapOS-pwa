import { PLANOS, linkAssinar } from '../lib/assinatura'

/** Os três planos com o botão que chama no WhatsApp. */
export function Planos({ nomeLoja }: { nomeLoja: string }) {
  return (
    <div className="rounded-[14px] border border-ui-border divide-y divide-ui-border bg-surface-800 text-left">
      {PLANOS.map(p => (
        <div key={p.id} className="flex items-center gap-3 px-4 py-3.5">
          <div className="flex-1 min-w-0">
            <p className="text-[16px] font-extrabold text-ui-text">{p.nome}</p>
            <p className="text-[14px] text-gray-500">{p.quem}</p>
            <p className="text-[15px] font-bold text-ui-text mt-0.5">R$ {p.preco} <span className="font-medium text-gray-500">por mês</span></p>
          </div>
          <a
            href={linkAssinar(p, nomeLoja)} target="_blank" rel="noopener noreferrer"
            aria-label={`Assinar o plano ${p.nome}`}
            className="h-11 px-5 rounded-[12px] bg-accent text-white text-[15px] font-extrabold inline-flex items-center shrink-0 active:opacity-70"
          >
            Assinar
          </a>
        </div>
      ))}
    </div>
  )
}
