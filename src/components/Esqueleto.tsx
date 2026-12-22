const barra = 'block rounded-md bg-surface-600 motion-safe:animate-pulse'

/** Lista em cinza no lugar dos dados que ainda não chegaram (melhor que "R$ 0" ou "nenhum cliente"). */
export function EsqueletoLista({ linhas = 5 }: { linhas?: number }) {
  return (
    <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-3.5 h-[68px]">
          <span className={`${barra} w-[72px] h-6`} />
          <span className="flex-1 space-y-2">
            <span className={`${barra} h-3.5`} style={{ width: `${46 - (i % 3) * 8}%` }} />
            <span className={`${barra} h-3`} style={{ width: `${64 - (i % 2) * 14}%` }} />
          </span>
        </div>
      ))}
    </div>
  )
}

/** Tela inteira enquanto a página ou os dados dela carregam. O menu continua no lugar. */
export function EsqueletoTela() {
  return (
    <div role="status" aria-label="Carregando" className="p-4 md:p-6 space-y-5">
      <span className={`${barra} h-7 w-44`} />
      <span className={`${barra} h-11 w-full md:w-[340px]`} />
      <EsqueletoLista linhas={6} />
    </div>
  )
}
