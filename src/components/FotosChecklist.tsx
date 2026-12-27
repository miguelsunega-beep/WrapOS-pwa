import { useEffect, type ChangeEvent, type ReactNode } from 'react'
import { ImageOff, Loader2, RotateCcw } from 'lucide-react'
import { useFoto } from '../hooks/useFotosChecklist'

/**
 * Botão que abre a câmera. O campo de arquivo é o jeito que funciona igual no atalho da
 * tela inicial e no navegador, sem pedir permissão. `camera = false` deixa escolher da galeria.
 */
export function BotaoCamera({ onFotos, camera = true, className = '', children, rotulo }: {
  onFotos: (f: FileList | null) => void; camera?: boolean; className?: string; children: ReactNode; rotulo: string
}) {
  const escolheu = (e: ChangeEvent<HTMLInputElement>) => { onFotos(e.target.files); e.target.value = '' }
  return (
    <label className={`relative overflow-hidden cursor-pointer focus-within:ring-2 focus-within:ring-accent ${className}`}>
      {children}
      <input
        type="file" accept="image/*" aria-label={rotulo} onChange={escolheu}
        {...(camera ? { capture: 'environment' as const } : { multiple: true })}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer !text-[0px]"
      />
    </label>
  )
}

const quadro = 'relative rounded-[12px] overflow-hidden bg-surface-600 shrink-0 flex items-center justify-center text-gray-500'

/** Foto guardada, pequena. Toque abre grande. */
export function MiniFoto({ osId, nome, onAbrir, rotulo, className = 'w-[72px] h-[72px]' }: { osId: string; nome: string; onAbrir: () => void; rotulo: string; className?: string }) {
  const url = useFoto(osId, nome)
  return (
    <button type="button" onClick={onAbrir} aria-label={rotulo} className={`${quadro} ${className}`}>
      {url ? <img src={url} alt="" className="w-full h-full object-cover" /> : url === null ? <ImageOff size={20} /> : <Loader2 size={18} className="animate-spin" />}
    </button>
  )
}

/** Foto que ainda está subindo, ou que não subiu (toque tenta de novo). */
export function FotoSubindoMini({ url, falhou, onTentar, onTirar, className = 'w-[72px] h-[72px]' }: { url: string; falhou: boolean; onTentar: () => void; onTirar: () => void; className?: string }) {
  return (
    <span className="inline-flex flex-col items-center gap-0.5">
      <button type="button" disabled={!falhou} onClick={onTentar} aria-label={falhou ? 'A foto não subiu. Tentar de novo' : 'Enviando a foto'} className={`${quadro} ${className}`}>
        <img src={url} alt="" className="w-full h-full object-cover opacity-50" />
        <span className="absolute inset-0 flex items-center justify-center text-white bg-black/35">{falhou ? <RotateCcw size={20} /> : <Loader2 size={20} className="animate-spin" />}</span>
      </button>
      {falhou && <button type="button" onClick={onTirar} className="min-h-[36px] px-1 text-[13px] font-bold text-red-400">Tirar</button>}
    </span>
  )
}

/** Foto grande, por cima do checklist. */
export function FotoGrande({ osId, nome, titulo, onTirar, onFechar }: { osId: string; nome: string; titulo: string; onTirar: () => void; onFechar: () => void }) {
  const url = useFoto(osId, nome)
  // Esc fecha só a foto, não o checklist por baixo
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onFechar() } }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [onFechar])
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="absolute inset-0 z-20 flex flex-col text-white" style={{ background: '#0c0e13', padding: 'calc(14px + var(--safe-top)) 14px calc(14px + var(--safe-bottom))' }}>
      <p className="text-[16px] font-extrabold px-1 pb-3">{titulo}</p>
      <div className="flex-1 min-h-0 flex items-center justify-center">
        {url ? <img src={url} alt={titulo} className="max-w-full max-h-full object-contain rounded-[12px]" /> : url === null ? <p className="text-[15px]">A foto não carregou. Confira a internet.</p> : <Loader2 size={28} className="animate-spin" />}
      </div>
      <div className="grid grid-cols-2 gap-2 pt-3">
        <button type="button" onClick={onTirar} className="min-h-[52px] rounded-[14px] border border-white/25 text-[16px] font-bold">Tirar a foto</button>
        <button type="button" onClick={onFechar} autoFocus className="min-h-[52px] rounded-[14px] bg-white text-[#161a22] text-[16px] font-extrabold">Voltar</button>
      </div>
    </div>
  )
}


