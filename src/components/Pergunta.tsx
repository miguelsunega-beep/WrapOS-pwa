/** "Tem certeza?" dentro de uma janela que já está aberta. */
export function Pergunta({ titulo, texto, nao, sim, perigo, ocupado, onNao, onSim }: {
  titulo: string; texto: string; nao: string; sim: string; perigo?: boolean; ocupado?: boolean; onNao: () => void; onSim: () => void
}) {
  return (
    <>
      <div>
        <p className="text-[17px] font-extrabold text-ui-text">{titulo}</p>
        <p className="text-[14px] text-gray-500 mt-1">{texto}</p>
      </div>
      <div className="flex gap-2">
        <button onClick={onNao} disabled={ocupado} className="flex-1 h-12 rounded-[12px] text-[14px] font-bold bg-surface-600 text-ui-text disabled:opacity-60">{nao}</button>
        <button
          onClick={onSim} disabled={ocupado}
          className={`flex-1 h-12 rounded-[12px] text-[14px] font-extrabold disabled:opacity-60 ${perigo ? 'bg-red-500/10 text-red-400 border border-red-500/30' : 'bg-accent text-white'}`}
        >
          {sim}
        </button>
      </div>
    </>
  )
}
