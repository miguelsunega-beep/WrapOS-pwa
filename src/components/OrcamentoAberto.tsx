import { ReactNode, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Check, ClipboardList, Copy, Download, Loader2, MoreHorizontal, Pencil, Printer, RotateCcw, Send, ThumbsDown,
  ThumbsUp, Trash2,
} from 'lucide-react'
import { TelaCheia } from './TelaCheia'
import { DocumentoEscalado, DocumentoOrcamento } from './DocumentoOrcamento'
import { useIsMobile } from '../hooks/useBreakpoint'
import type { useOrcamentos } from '../hooks/useOrcamentos'
import { STATUS_ORCAMENTO, numeroOrcamento, reais } from '../lib/orcamento'

type Tela = ReturnType<typeof useOrcamentos>

/** Fundo do painel no celular: barra de gestos do iPhone + respiro. */
const fundoPainel = 'calc(20px + var(--safe-bottom))'

/** Painel que sobe de baixo dentro da tela cheia (o BottomSheet do app fica atrás dela). */
function Painel({ aberto, onFechar, titulo, children }: { aberto: boolean; onFechar: () => void; titulo: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {aberto && (
        <>
          <motion.div
            key="fundo"
            className="fixed inset-0 z-[60] bg-black/50"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={onFechar}
          />
          <div key="lugar" className="fixed inset-0 z-[61] flex items-end md:items-center justify-center pointer-events-none">
            <motion.div
              role="dialog"
              aria-label={titulo}
              className="pointer-events-auto w-full md:w-[420px] rounded-t-3xl md:rounded-3xl px-4 pt-5 md:pb-5"
              style={{ background: 'var(--wrap-surface)', paddingBottom: fundoPainel }}
              initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }}
              transition={{ type: 'tween', duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <h2 className="text-lg font-extrabold tracking-tight text-ui-text mb-3.5">{titulo}</h2>
              {children}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  )
}

function OpcaoPainel({ icone, titulo, sub, onClick, perigo, destaque }: {
  icone: ReactNode; titulo: string; sub?: string; onClick: () => void; perigo?: boolean; destaque?: boolean
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 p-3.5 rounded-2xl text-left transition-transform active:scale-[0.99] ${destaque ? 'text-white' : 'bg-surface-600'}`}
      style={destaque ? { background: 'var(--wrap-accent-fundo)' } : undefined}
    >
      <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${destaque ? 'bg-white/15' : 'bg-surface-800'}`}
        style={!destaque ? { color: perigo ? 'var(--wrap-danger)' : 'var(--wrap-accent)' } : undefined}>
        {icone}
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-extrabold" style={!destaque ? { color: perigo ? 'var(--wrap-danger)' : 'var(--wrap-text)' } : undefined}>{titulo}</span>
        {sub && <span className={`block text-[13px] ${destaque ? 'text-white/85' : 'text-gray-500'}`}>{sub}</span>}
      </span>
    </button>
  )
}

/** Orçamento aberto: a folha como o cliente vê, enviar/baixar/imprimir e a resposta do cliente. */
export function OrcamentoAberto({ tela }: { tela: Tela }) {
  const isMobile = useIsMobile()
  const {
    aberto: o, docAberto, setAbertoId, loja, cor, pdf, cartaoAberto,
    abrirEdicao, marcarAprovado, marcarRecusado, voltarParaAguardando, excluir, duplicar,
    abrirOS, abrindoOS, osDoOrcamento, verOS,
  } = tela
  const [painel, setPainel] = useState<'aprovou' | 'mais' | 'excluir' | null>(null)
  const fecharPainel = () => setPainel(null)

  if (!o || !docAberto) {
    return <TelaCheia aberta={false} onFechar={() => setAbertoId(null)} titulo="">{null}</TelaCheia>
  }

  const status = STATUS_ORCAMENTO[o.efetivo]
  const os = osDoOrcamento(o)
  const aguardando = o.efetivo === 'pendente' || o.efetivo === 'vencido'
  const iconePdf = pdf.gerando || !pdf.pronto ? <Loader2 size={17} className="animate-spin" /> : null

  const botaoEnviar = (grande: boolean) => (
    <button
      onClick={pdf.compartilhavel ? pdf.compartilhar : pdf.baixar}
      disabled={!pdf.pronto}
      className={`flex items-center justify-center gap-2 rounded-xl font-bold text-white transition-opacity disabled:opacity-70 ${grande ? 'h-12 text-[16px] flex-1' : 'h-10 px-4 text-[14px]'}`}
      style={{ background: 'var(--wrap-accent-fundo)' }}
    >
      {iconePdf ?? (pdf.compartilhavel ? <Send size={17} /> : <Download size={17} />)}
      {!pdf.pronto ? 'Preparando PDF…' : pdf.compartilhavel ? (isMobile ? 'Enviar no WhatsApp' : 'Compartilhar PDF') : 'Baixar PDF'}
    </button>
  )

  /** Resposta do cliente / próximo passo, conforme a situação. */
  const resposta = aguardando ? (
    <div className="grid grid-cols-2 md:grid-cols-1 gap-2">
      <button onClick={() => setPainel('aprovou')} className="h-11 rounded-xl text-[14px] font-bold flex items-center justify-center gap-1.5 border"
        style={{ color: 'var(--wrap-ok)', borderColor: 'var(--wrap-border2)', background: 'var(--wrap-surface)' }}>
        <ThumbsUp size={16} /> Cliente aprovou
      </button>
      <button onClick={() => marcarRecusado(o)} className="h-11 rounded-xl text-[14px] font-bold flex items-center justify-center gap-1.5 border text-gray-500"
        style={{ borderColor: 'var(--wrap-border2)', background: 'var(--wrap-surface)' }}>
        <ThumbsDown size={16} /> Recusou
      </button>
    </div>
  ) : o.efetivo === 'aprovado' ? (
    os ? (
      <button onClick={() => verOS(o)} className="w-full h-11 rounded-xl text-[14px] font-bold flex items-center justify-center gap-1.5 border text-ui-text"
        style={{ borderColor: 'var(--wrap-border2)', background: 'var(--wrap-surface)' }}>
        <ClipboardList size={16} /> Ver OS nº {os.numero}
      </button>
    ) : (
      <button onClick={() => abrirOS(o)} disabled={abrindoOS} className="w-full h-11 rounded-xl text-[14px] font-bold flex items-center justify-center gap-1.5 border disabled:opacity-60"
        style={{ color: 'var(--wrap-ok)', borderColor: 'var(--wrap-border2)', background: 'var(--wrap-surface)' }}>
        {abrindoOS ? <Loader2 size={16} className="animate-spin" /> : <ClipboardList size={16} />} Abrir OS
      </button>
    )
  ) : (
    <button onClick={() => voltarParaAguardando(o)} className="w-full h-11 rounded-xl text-[14px] font-bold flex items-center justify-center gap-1.5 border text-ui-text"
      style={{ borderColor: 'var(--wrap-border2)', background: 'var(--wrap-surface)' }}>
      <RotateCcw size={16} /> Voltar pra aguardando
    </button>
  )

  const chipStatus = (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-bold" style={{ color: status.cor }}>
      <span className="w-2 h-2 rounded-full" style={{ background: status.cor }} />
      {status.label}
      {o.efetivo === 'pendente' && (
        <span className="font-semibold text-gray-500">
          · {o.dias === 0 ? 'vence hoje' : `vence em ${o.dias} ${o.dias === 1 ? 'dia' : 'dias'}`}
        </span>
      )}
      {o.efetivo === 'aprovado' && os && <span className="font-semibold text-gray-500">· virou a OS nº {os.numero}</span>}
    </span>
  )

  return (
    <>
      <TelaCheia
        aberta
        onFechar={() => setAbertoId(null)}
        titulo={
          <div className="min-w-0">
            <h2 className="text-[16px] md:text-[17px] font-extrabold text-ui-text truncate">
              Orçamento nº {numeroOrcamento(o.numero)} <span className="font-semibold text-gray-500">· {o.clienteNome}</span>
            </h2>
            {chipStatus}
          </div>
        }
        acoes={
          <>
            <button onClick={() => abrirEdicao(o)} className="h-10 px-3 rounded-xl text-[14px] font-semibold text-ui-text bg-surface-600 border border-ui-border flex items-center gap-1.5">
              <Pencil size={15} /> Editar
            </button>
            <button onClick={pdf.imprimir} className="h-10 px-3 rounded-xl text-[14px] font-semibold text-ui-text bg-surface-600 border border-ui-border flex items-center gap-1.5">
              <Printer size={15} /> Imprimir
            </button>
            {pdf.compartilhavel && (
              <button onClick={pdf.baixar} disabled={!pdf.pronto} className="h-10 px-3 rounded-xl text-[14px] font-semibold text-ui-text bg-surface-600 border border-ui-border flex items-center gap-1.5 disabled:opacity-60">
                <Download size={15} /> Baixar
              </button>
            )}
            {botaoEnviar(false)}
          </>
        }
        rodape={isMobile ? (
          <div className="space-y-2.5">
            {resposta}
            <div className="flex gap-2">
              {botaoEnviar(true)}
              <button onClick={() => setPainel('mais')} aria-label="Mais opções"
                className="w-12 h-12 rounded-xl bg-surface-600 border border-ui-border flex items-center justify-center text-ui-text shrink-0">
                <MoreHorizontal size={20} />
              </button>
            </div>
          </div>
        ) : undefined}
      >
        <div className="md:grid md:grid-cols-[minmax(0,1fr)_300px] md:gap-6 md:max-w-[1180px] md:mx-auto p-3 md:p-6">
          <DocumentoEscalado orcamento={docAberto} loja={loja} cor={cor} cartao={cartaoAberto} className="md:max-w-[794px]" />

          {/* Computador: resumo e resposta do cliente ao lado da folha */}
          {!isMobile && (
            <aside className="space-y-3 md:sticky md:top-0 self-start">
              <div className="bg-surface-700 border border-ui-border rounded-2xl p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Total</p>
                <p className="text-[26px] font-extrabold text-ui-text tabular-nums leading-tight">{reais(o.valorTotal)}</p>
                <div className="mt-2">{chipStatus}</div>
              </div>
              <div className="bg-surface-700 border border-ui-border rounded-2xl p-4 space-y-2.5">
                <p className="text-[13px] font-bold text-ui-text">{aguardando ? 'O que o cliente respondeu?' : 'Próximo passo'}</p>
                {resposta}
              </div>
              <div className="bg-surface-700 border border-ui-border rounded-2xl p-2">
                <button onClick={() => duplicar(o)} className="w-full flex items-center gap-2.5 px-3 h-11 rounded-xl text-[14px] font-semibold text-ui-text hover:bg-surface-600">
                  <Copy size={16} className="text-gray-500" /> Fazer outro igual
                </button>
                <button onClick={() => setPainel('excluir')} className="w-full flex items-center gap-2.5 px-3 h-11 rounded-xl text-[14px] font-semibold hover:bg-surface-600" style={{ color: 'var(--wrap-danger)' }}>
                  <Trash2 size={16} /> Excluir orçamento
                </button>
              </div>
            </aside>
          )}
        </div>
      </TelaCheia>

      {/* Folha em tamanho real fora da tela: vira o PDF e é o que sai na impressão */}
      {createPortal(
        <div className="orc-folha-fora" aria-hidden="true">
          <DocumentoOrcamento ref={pdf.folhaRef} orcamento={docAberto} loja={loja} cor={cor} cartao={cartaoAberto} />
        </div>,
        document.body,
      )}

      <Painel aberto={painel === 'aprovou'} onFechar={fecharPainel} titulo="Cliente aprovou! E agora?">
        <div className="space-y-2.5">
          <OpcaoPainel
            destaque
            icone={<ClipboardList size={20} />}
            titulo="Abrir a OS agora"
            sub="Já preenchida com cliente, carro, serviços e valores"
            onClick={() => { fecharPainel(); abrirOS(o) }}
          />
          <OpcaoPainel
            icone={<Check size={20} />}
            titulo="Só marcar como aprovado"
            sub="Abro a OS quando o carro chegar"
            onClick={() => { fecharPainel(); marcarAprovado(o) }}
          />
        </div>
      </Painel>

      <Painel aberto={painel === 'mais'} onFechar={fecharPainel} titulo={`Orçamento nº ${numeroOrcamento(o.numero)}`}>
        <div className="space-y-2">
          <OpcaoPainel icone={<Pencil size={19} />} titulo="Editar" onClick={() => { fecharPainel(); abrirEdicao(o) }} />
          <OpcaoPainel icone={<Download size={19} />} titulo="Baixar PDF" sub="Salvar no celular" onClick={() => { fecharPainel(); pdf.baixar() }} />
          <OpcaoPainel icone={<Copy size={19} />} titulo="Fazer outro igual" sub="Mesmos serviços e condições" onClick={() => { fecharPainel(); duplicar(o) }} />
          <OpcaoPainel perigo icone={<Trash2 size={19} />} titulo="Excluir orçamento" onClick={() => setPainel('excluir')} />
        </div>
      </Painel>

      <Painel aberto={painel === 'excluir'} onFechar={fecharPainel} titulo="Excluir este orçamento?">
        <p className="text-[14px] text-gray-500 mb-4">
          O orçamento nº {numeroOrcamento(o.numero)} de {o.clienteNome} some da lista. Isso não dá pra desfazer.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={fecharPainel} className="h-11 rounded-xl bg-surface-600 border border-ui-border text-[14px] font-bold text-ui-text">Voltar</button>
          <button onClick={() => { fecharPainel(); excluir(o) }} className="h-11 rounded-xl text-[14px] font-bold text-white" style={{ background: 'var(--wrap-danger)' }}>
            Excluir
          </button>
        </div>
      </Painel>
    </>
  )
}
