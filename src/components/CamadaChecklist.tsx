import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { JanelaChecklistContext } from '../context/JanelaChecklist'
import { useApp } from '../context/AppContext'
import { useChecklist, useConfigChecklist } from '../hooks/useChecklist'
import { telaDeToque } from '../hooks/useBreakpoint'
import { useDraftState } from '../hooks/useDraftState'
import { useLogoRecortado } from '../hooks/useLogoRecortado'
import { imprimir as mandarImprimir } from '../utils/imprimir'
import { compartilharArquivo, gerarPdfDasFolhas, podeCompartilhar } from '../utils/pdfOrcamento'

const ChecklistModal = lazy(() => import('./ChecklistModal').then(m => ({ default: m.ChecklistModal })))
const FolhaChecklist = lazy(() => import('./FolhaChecklist').then(m => ({ default: m.FolhaChecklist })))

/** A folha monta fora da tela e avisa quando está pronta: aí abre a impressora ou vira PDF. */
function Folha({ osId, onFim }: { osId?: string; onFim: () => void }) {
  const { ordens, clientes, veiculos, configuracoes } = useApp()
  const { itens } = useConfigChecklist()
  const os = osId ? ordens.find(o => o.id === osId) : undefined
  const feito = useChecklist(osId)
  const logo = useLogoRecortado(configuracoes.logo)
  const [emPdf] = useState(telaDeToque)
  const [pronta, setPronta] = useState(false)
  const [arquivo, setArquivo] = useState<File | 'erro' | null>(null)
  const caixa = useRef<HTMLDivElement>(null)
  const carregou = !osId || feito !== undefined

  useEffect(() => {
    if (!pronta || !carregou) return
    if (emPdf) {
      let vivo = true
      const folhas = [...(caixa.current?.querySelectorAll<HTMLElement>('.folha-pagina') ?? [])]
      const nome = `Checklist${os ? ` OS ${os.numero}` : ' em branco'}.pdf`
      void gerarPdfDasFolhas(folhas)
        .then(b => { if (vivo) setArquivo(new File([b], nome, { type: 'application/pdf' })) })
        .catch(() => { if (vivo) setArquivo('erro') })
      return () => { vivo = false }
    }
    // A folha só sai do lugar quando a impressão termina (no iPhone o print() volta antes)
    window.addEventListener('afterprint', onFim)
    const t = setTimeout(() => mandarImprimir('imprimindo-checklist'), 120)
    return () => { clearTimeout(t); window.removeEventListener('afterprint', onFim) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pronta, carregou, onFim, emPdf])

  const mandar = () => { if (arquivo instanceof File) void compartilharArquivo(arquivo, arquivo.name).then(r => { if (r !== 'cancelado') onFim() }) }

  return createPortal(
    <>
      <div ref={caixa} className="folha-checklist" aria-hidden="true">
        <Suspense fallback={null}>
          {carregou && (
            <FolhaChecklist
              onPronta={() => setPronta(true)} loja={{ ...configuracoes, logo }} itens={itens} os={os} feito={feito ?? undefined}
              cliente={clientes.find(c => c.id === os?.clienteId)} veiculo={veiculos.find(v => v.id === os?.veiculoId)}
            />
          )}
        </Suspense>
      </div>
      {emPdf && (
        <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center" data-janela="folha-pdf">
          <div className="absolute inset-0 bg-black/50" onClick={onFim} />
          <div role="dialog" aria-modal="true" aria-label="Folha do checklist" className="relative w-full md:w-[420px] rounded-t-3xl md:rounded-3xl px-4 pt-5 bg-surface-800" style={{ paddingBottom: 'calc(16px + var(--safe-bottom))' }}>
            <h2 className="text-[18px] font-extrabold text-ui-text">{arquivo === 'erro' ? 'A folha não ficou pronta' : arquivo ? 'Folha pronta' : 'Preparando a folha…'}</h2>
            <p className="text-[14px] text-gray-500 mt-1 mb-4">{arquivo === 'erro' ? 'Feche e tente de novo.' : 'Em PDF, com a logo da loja. Dá pra mandar pro cliente ou imprimir.'}</p>
            <div className="flex gap-2">
              <button type="button" onClick={onFim} className="flex-1 min-h-[52px] rounded-[14px] border border-ui-border text-[16px] font-bold text-ui-text">Fechar</button>
              {arquivo !== 'erro' && (
                <button type="button" onClick={mandar} disabled={!arquivo} className="flex-1 min-h-[52px] rounded-[14px] text-white text-[16px] font-extrabold disabled:opacity-60" style={{ background: 'var(--wrap-accent-fundo)' }}>
                  {arquivo && !podeCompartilhar(arquivo) ? 'Baixar' : 'Mandar ou imprimir'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>,
    document.body,
  )
}

/** Deixa o checklist ao alcance de qualquer tela: a janela e a folha impressa moram aqui, uma vez só. */
export function CamadaChecklist({ children }: { children: ReactNode }) {
  const { ordens } = useApp()
  // Rascunho: se o iPhone recarregar o app no meio do checklist, a janela volta aberta
  const [alvo, setAlvo] = useDraftState<{ osId: string } | { numero: number } | null>('wrapos_draft_checklist_aberto', null)
  const [papel, setPapel] = useState<{ osId?: string } | null>(null)
  const os = alvo ? ordens.find(o => ('osId' in alvo ? o.id === alvo.osId : o.numero === alvo.numero)) : undefined
  const fimDaFolha = useCallback(() => setPapel(null), [])
  const fechar = useCallback(() => setAlvo(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  const acoes = useMemo(() => ({ abrir: setAlvo, imprimir: (osId?: string) => setPapel({ osId }) }), [])

  return (
    <JanelaChecklistContext.Provider value={acoes}>
      {children}
      {os && createPortal(
        <Suspense fallback={null}><ChecklistModal key={os.id} os={os} onClose={fechar} onImprimir={() => setPapel({ osId: os.id })} /></Suspense>,
        document.body,
      )}
      {papel && <Folha osId={papel.osId} onFim={fimDaFolha} />}
    </JanelaChecklistContext.Provider>
  )
}
