import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Camera, FileText, MessageCircle, Pointer, Printer, Trash2, X } from 'lucide-react'
import { ActionButton } from './ActionButton'
import { BotaoCamera, FotoGrande, FotoSubindoMini, MiniFoto } from './FotosChecklist'
import { CarroVista } from './CarroVista'
import { Pergunta } from './Pergunta'
import { Placa } from './Placa'
import { Secao } from './Secao'
import { useChecklistForm } from '../hooks/useChecklistForm'
import { telaDeToque, useIsMobile } from '../hooks/useBreakpoint'
import { nomeCarro } from '../lib/carro'
import { VISTAS, type Vista } from '../lib/carroArte'
import { COMBUSTIVEL, TIPOS_MARCA, codigosDasMarcas, corDoDesenho, parteELado, resumoMarcas, tipoMarca, type TipoMarca } from '../lib/checklist'
import type { OrdemServico } from '../types'

const base = 'w-full bg-surface-700 border border-ui-border rounded-[12px] px-3.5 text-[15px] text-ui-text placeholder-gray-600 focus:border-accent outline-none'
const chip = (ativo: boolean) =>
  `min-h-[44px] md:min-h-[38px] rounded-[12px] border-2 text-[14px] font-bold transition-colors ${ativo ? 'border-accent bg-accent/10 text-accent' : 'border-ui-border bg-surface-800 text-ui-text md:hover:border-gray-500'}`

/** Na ordem de quem dá a volta no carro. */
const VOLTA: Vista[] = ['frente', 'motorista', 'traseira', 'passageiro', 'cima']

const DESENHO_TIPO: Record<TipoMarca, string> = {
  risco: 'M4 15.5C9 12.5 14 9.5 20 5.5M6.5 19C11 16.5 15 14 19.5 11M5 10.5c2-1 4.5-2.5 7-4.5',
  amassado: 'M2 11h4.2c1.6 0 1.9 7.5 5.8 7.5s4.2-7.5 5.8-7.5H22M12 3.5v7.5M9 8.2l3 3 3-3',
  quebrado: 'M12.5 2.5 9 8.5l5.5 3-4.5 4.5 2.5 5.5M9 8.5 3.5 7M14.5 11.5l6-1.5M10 16l-5.5 2.5',
  pintura: 'M12 2.8c3.7 4.4 6.3 7.4 6.3 11a6.3 6.3 0 0 1-12.6 0c0-3.6 2.6-6.6 6.3-11zM9 14.2a3.2 3.2 0 0 0 2.8 3',
}
export const IconeTipo = ({ tipo, tamanho = 22 }: { tipo: TipoMarca; tamanho?: number | string }) => (
  <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={DESENHO_TIPO[tipo]} /></svg>
)

/** Campo que cresce com o texto, em vez de esconder o começo. */
function Texto({ valor, onChange, ...resto }: { valor: string; onChange: (v: string) => void; placeholder: string; maxLength: number; 'aria-label': string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [valor])
  return (
    <textarea
      {...resto} ref={ref} rows={1} value={valor} onChange={e => onChange(e.target.value.replace(/\n/g, ' '))}
      className={`${base} min-h-[46px] py-[11px] leading-[1.4] resize-none overflow-hidden block`}
    />
  )
}

/** O lado do carro que está na tela, do maior tamanho que couber. A bolinha tem sempre o tamanho de um dedo. Arrastar troca de lado. */
function Palco({ vista, sentido, onArrastar, children }: { vista: Vista; sentido: 1 | -1; onArrastar: (sentido: 1 | -1) => void; children: (raio: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const inicio = useRef<[number, number] | null>(null)
  const soltar = (e: PointerEvent) => {
    if (!inicio.current) return
    const dx = e.clientX - inicio.current[0], dy = e.clientY - inicio.current[1]
    inicio.current = null
    // Depois do toque terminar: trocar o desenho no meio do gesto confunde o navegador
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3) setTimeout(() => onArrastar(dx < 0 ? 1 : -1), 0)
  }
  const [caixa, setCaixa] = useState({ w: 372, h: 200 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = () => setCaixa({ w: el.clientWidth - 16, h: el.clientHeight - 16 })
    medir()
    const olho = new ResizeObserver(medir)
    olho.observe(el)
    return () => olho.disconnect()
  }, [])
  const v = VISTAS[vista]
  const k = Math.max(v.w / caixa.w, v.h / caixa.h)
  return (
    <div
      ref={ref} onPointerDown={e => { inicio.current = [e.clientX, e.clientY] }} onPointerUp={soltar} style={{ touchAction: 'pan-y' }}
      className="carro-palco h-[clamp(168px,25dvh,212px)] md:h-[clamp(190px,calc(88vh-462px),330px)] flex items-center justify-center overflow-hidden"
    >
      <motion.div key={vista} initial={{ x: 24 * sentido, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.18, ease: 'easeOut' }} style={{ width: v.w / k, height: v.h / k }}>
        {children(13.5 * k)}
      </motion.div>
    </div>
  )
}

/**
 * Checklist de entrada. Abre só com o carro: dá a volta, toca onde tem marca, tira foto e salva.
 * Carro perfeito = abrir e salvar. O resto (combustível, objetos, observação) fica recolhido, com resumo.
 */
export function ChecklistModal({ os, onClose, onImprimir }: { os: OrdemServico; onClose: () => void; onImprimir: () => void }) {
  const c = useChecklistForm(os, { onClose, onImprimir })
  const { d, escolhida: marca } = c
  const isMobile = useIsMobile()
  const [emPdf] = useState(telaDeToque)
  const codigos = codigosDasMarcas(d.marcas)
  const cor = corDoDesenho(c.veiculo?.cor)

  const [vista, setVista] = useState<Vista | null>(null)
  const naTela = vista ?? d.marcas[0]?.v ?? 'motorista'
  const [sentido, setSentido] = useState<1 | -1>(1)
  const irPara = (v: Vista) => {
    setSentido(VOLTA.indexOf(v) < VOLTA.indexOf(naTela) ? -1 : 1)
    setVista(v)
    if (marca && marca.v !== v) c.escolher(null)
  }
  const [aberta, setAberta] = useState<string | null>(null)
  const secao = (id: string) => ({ aberta: aberta === id, onAlternar: () => setAberta(a => (a === id ? null : id)) })
  const [foto, setFoto] = useState<{ alvo: string; nome: string; titulo: string } | null>(null)
  const fecharFoto = useCallback(() => setFoto(null), [])
  const corpo = useRef<HTMLDivElement>(null)
  const [querExcluir, setQuerExcluir] = useState(false)

  // Esc fecha só o checklist: sem isto, a OS aberta por baixo ouvia a mesma tecla e fechava junto
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (querExcluir) setQuerExcluir(false); else onClose() } }
    window.addEventListener('keydown', esc, true)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', esc, true); document.body.style.overflow = '' }
  }, [onClose, querExcluir])

  const tituloDaMarca = (id: string) => {
    const i = d.marcas.findIndex(m => m.id === id)
    return i < 0 ? '' : `${codigos[i]} · ${tipoMarca(d.marcas[i].tipo).nome}, ${parteELado(d.marcas[i].parte)[0].toLowerCase()}`
  }
  const abrirMarca = (id: string) => {
    const m = d.marcas.find(x => x.id === id)
    if (!m) return
    irPara(m.v)
    if (marca?.id !== id) c.escolher(id)
    corpo.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const fotosDe = (alvo: string, nomes: string[] | undefined, titulo: string, botao: string) => {
    const daqui = c.subindo.filter(f => f.alvo === alvo)
    const cabem = c.cabemFotos(alvo), vazio = !nomes?.length && !daqui.length
    return (
      <div className="flex flex-wrap gap-2">
        {nomes?.map((n, i) => <MiniFoto key={n} osId={os.id} nome={n} rotulo={`Ver foto ${i + 1}: ${titulo}`} onAbrir={() => setFoto({ alvo, nome: n, titulo })} />)}
        {daqui.map(f => <FotoSubindoMini key={f.id} url={f.url} falhou={f.falhou} onTentar={() => c.tentarDeNovo(f.id)} onTirar={() => c.desistirDaFoto(f.id)} />)}
        {cabem > 0 && (
          <BotaoCamera
            rotulo={vazio ? botao : 'Mais uma foto'} camera={alvo !== 'carro'} onFotos={f => void c.adicionarFotos(alvo, f)}
            className={vazio
              ? 'flex-1 min-h-[50px] rounded-[14px] bg-ui-text text-surface-800 text-[15px] font-extrabold flex items-center justify-center gap-2.5'
              : 'w-[72px] h-[72px] rounded-[12px] bg-surface-600 text-ui-text text-[12px] font-bold flex flex-col items-center justify-center gap-1'}
          >
            <Camera size={20} /> {vazio ? botao : 'Mais uma'}
          </BotaoCamera>
        )}
      </div>
    )
  }

  const carro = (
    <section>
      <nav className="grid grid-cols-5 px-2.5 border-b border-ui-border" aria-label="Lados do carro">
        {VOLTA.map(v => {
          const n = d.marcas.filter(m => m.v === v).length
          const alto = v === 'cima' ? 26 : 24
          return (
            <button
              key={v} type="button" aria-pressed={v === naTela} onClick={() => irPara(v)}
              className={`relative h-[62px] md:h-[68px] flex flex-col items-center justify-end gap-1 pb-2 border-b-[3px] text-[12px] font-bold ${v === naTela ? 'border-accent text-accent' : 'border-transparent text-gray-500'}`}
            >
              <span className={`pointer-events-none ${v === naTela ? '' : 'opacity-70'}`} style={{ width: VISTAS[v].w * alto / VISTAS[v].h }} aria-hidden="true"><CarroVista vista={v} cor={cor} /></span>
              {VISTAS[v].nome}
              {n > 0 && <em className="absolute top-1 right-0.5 min-w-[19px] h-[19px] px-1 rounded-full text-white not-italic text-[12px] leading-[19px] font-extrabold text-center" style={{ background: '#cf2a1f', boxShadow: '0 0 0 2px var(--surface-800)' }}>{n}</em>}
            </button>
          )
        })}
      </nav>
      <Palco vista={naTela} sentido={sentido} onArrastar={s => irPara(VOLTA[(VOLTA.indexOf(naTela) + s + VOLTA.length) % VOLTA.length])}>
        {raio => (
          <CarroVista
            vista={naTela} cor={cor} placa={c.veiculo?.placa} marcas={d.marcas} escolhida={marca?.id} raio={raio}
            onTocar={c.marcar} onMarca={c.escolher}
          />
        )}
      </Palco>

      <div className="px-4 md:px-5 py-3.5">
        {marca ? (
          <>
            <div className="flex items-center gap-2 mb-2.5">
              <p className="flex-1 min-w-0 text-[16px] font-extrabold text-ui-text leading-tight">
                {parteELado(marca.parte)[0]}
                {parteELado(marca.parte)[1] && <span className="block text-[13px] font-semibold text-gray-500">{parteELado(marca.parte)[1]}</span>}
              </p>
              <button type="button" onClick={c.tirarMarca} className="min-h-[44px] -my-1 px-1 shrink-0 inline-flex items-center gap-1.5 text-[14px] font-bold text-red-400"><Trash2 size={17} /> Tirar</button>
            </div>
            <div className="grid grid-cols-4 gap-1.5 mb-2" role="group" aria-label="O que é a marca">
              {TIPOS_MARCA.map(t => (
                <button key={t.tipo} type="button" aria-pressed={marca.tipo === t.tipo} onClick={() => c.trocarTipo(t.tipo)} className={`${chip(marca.tipo === t.tipo)} h-[64px] flex flex-col items-center justify-center gap-1 !text-[13px]`}>
                  <span className={marca.tipo === t.tipo ? '' : 'text-gray-500'}><IconeTipo tipo={t.tipo} /></span>{t.nome}
                </button>
              ))}
            </div>
            {fotosDe(marca.id, marca.fotos, tituloDaMarca(marca.id), 'Tirar foto')}
          </>
        ) : (
          <p className="flex items-center gap-3 text-[14px] leading-snug text-gray-500">
            <Pointer size={26} className="text-accent shrink-0" />
            <span>
              <b className="block text-[15px] font-extrabold text-ui-text">{c.soVendo ? 'Pra mudar, toque no carro ou num item' : d.marcas.length ? 'Tem mais alguma? Toque no lugar' : 'Toque onde tem marca'}</b>
              {c.soVendo ? 'O botão de salvar aparece quando você mexer.' : d.marcas.length ? 'Arraste pro lado pra dar a volta no carro.' : 'Carro sem marca nenhuma? É só salvar.'}
            </span>
          </p>
        )}
      </div>
    </section>
  )

  const resto = (
    <div className="px-4 md:px-5 pb-3">
      {d.marcas.length > 0 && (
        <ul className="border-t border-ui-border md:border-t-0 divide-y divide-ui-border">
          {d.marcas.map((m, i) => {
            const [nome, lado] = parteELado(m.parte)
            const subindo = c.subindo.find(f => f.alvo === m.id)
            return (
              <li key={m.id} className="flex items-center gap-2.5 min-h-[56px]">
                <button type="button" onClick={() => abrirMarca(m.id)} className="flex-1 min-w-0 min-h-[54px] flex items-center gap-2.5 text-left">
                  <span className="w-[30px] h-[30px] rounded-full text-white text-[12px] font-extrabold flex items-center justify-center shrink-0" style={{ background: '#cf2a1f' }}>{codigos[i]}</span>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-bold text-ui-text leading-tight">{tipoMarca(m.tipo).nome}</span>
                    <span className="block text-[13px] text-gray-500 truncate">{nome}{lado && `, ${lado.toLowerCase()}`}</span>
                  </span>
                </button>
                {m.fotos?.length
                  ? <MiniFoto osId={os.id} nome={m.fotos[0]} className="w-11 h-11" rotulo={`Ver foto: ${tituloDaMarca(m.id)}`} onAbrir={() => setFoto({ alvo: m.id, nome: m.fotos![0], titulo: tituloDaMarca(m.id) })} />
                  : subindo ? <FotoSubindoMini url={subindo.url} falhou={subindo.falhou} className="w-11 h-11" onTentar={() => c.tentarDeNovo(subindo.id)} onTirar={() => c.desistirDaFoto(subindo.id)} />
                  : <BotaoCamera rotulo={`Tirar foto: ${tituloDaMarca(m.id)}`} onFotos={f => void c.adicionarFotos(m.id, f)} className="w-11 h-11 rounded-[12px] bg-surface-600 text-ui-text flex items-center justify-center shrink-0"><Camera size={20} /></BotaoCamera>}
              </li>
            )
          })}
        </ul>
      )}

      <Secao titulo="Fotos do carro inteiro" resumo={d.fotos?.length ? `${d.fotos.length} ${d.fotos.length === 1 ? 'foto' : 'fotos'}` : 'Nenhuma'} {...secao('fotos')}>
        {fotosDe('carro', d.fotos, 'Carro inteiro', 'Tirar ou escolher fotos')}
      </Secao>
      <Secao titulo="Combustível e km" resumo={[d.combustivel !== undefined && COMBUSTIVEL[d.combustivel], d.km && `${d.km.toLocaleString('pt-BR')} km`].filter(Boolean).join(' · ') || 'Não anotado'} {...secao('painel')}>
        <div className="grid grid-cols-5 gap-1 mb-2.5" role="group" aria-label="Combustível">
          {COMBUSTIVEL.map((nome, i) => {
            const cheio = d.combustivel !== undefined && i < d.combustivel
            return (
              <button
                key={nome} type="button" aria-pressed={d.combustivel === i} onClick={() => c.mudar({ combustivel: d.combustivel === i ? undefined : i })}
                className={`h-[46px] text-[13px] font-bold rounded-[4px] first:rounded-l-[13px] last:rounded-r-[13px] ${d.combustivel === i ? 'text-white' : cheio ? 'bg-accent/20 text-ui-text' : 'bg-surface-600 text-gray-500'}`}
                style={d.combustivel === i ? { background: 'var(--wrap-accent-fundo)' } : undefined}
              >{nome}</button>
            )
          })}
        </div>
        <label className="flex items-center gap-3"><span className="text-[14px] font-bold text-ui-text">Km no painel</span>
          <input value={d.km ? d.km.toLocaleString('pt-BR') : ''} onChange={e => c.mudar({ km: parseInt(e.target.value.replace(/\D/g, '').slice(0, 7)) || undefined })} inputMode="numeric" placeholder="0" autoComplete="off" aria-label="Km" className={`${base} h-[46px] !w-[124px] ml-auto text-right font-bold`} /></label>
      </Secao>
      <Secao titulo="Ficou no carro" resumo={[...d.itens, d.outros?.trim()].filter(Boolean).join(', ') || 'Nada anotado'} {...secao('itens')}>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {c.itens.map(i => <button key={i} type="button" aria-pressed={d.itens.includes(i)} onClick={() => c.alternarItem(i)} className={`${chip(d.itens.includes(i))} px-3.5`}>{i}</button>)}
        </div>
        <Texto valor={d.outros ?? ''} onChange={outros => c.mudar({ outros })} maxLength={160} aria-label="Outros objetos" placeholder="Outros: óculos, mochila…" />
      </Secao>
      <Secao titulo="Observação" resumo={d.observacao?.trim() || 'Nenhuma'} {...secao('obs')}>
        <Texto valor={d.observacao ?? ''} onChange={observacao => c.mudar({ observacao })} maxLength={400} aria-label="Observação" placeholder="Ex.: luz do airbag acesa" />
      </Secao>

      {c.novo && d.marcas.length === 0 && (
        <p className="text-[13px] text-gray-500 flex flex-wrap items-center gap-x-4 border-t border-ui-border pt-2">
          Prefere na caneta?
          <button type="button" onClick={c.imprimir} className="min-h-[44px] font-bold text-accent">{emPdf ? 'Folha em PDF' : 'Imprimir a folha'}</button>
          <button type="button" onClick={c.jaFizNoPapel} className="min-h-[44px] font-bold text-accent">Já fiz no papel</button>
        </p>
      )}
    </div>
  )

  return (
    <motion.div
      className="fixed inset-0 tela-cheia-mobile z-50 flex items-stretch md:items-center justify-center md:p-6"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.14 }} data-janela="checklist"
    >
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <motion.div
        role="dialog" aria-modal="true" aria-label="Checklist de entrada"
        className="relative z-10 w-full md:max-w-[960px] max-md:h-full md:max-h-[88vh] bg-surface-800 md:rounded-2xl md:border md:border-ui-border md:shadow-2xl flex flex-col overflow-hidden"
        initial={isMobile ? { y: 28 } : { scale: 0.97, y: 10 }} animate={isMobile ? { y: 0 } : { scale: 1, y: 0 }} transition={{ duration: 0.18, ease: 'easeOut' }}
      >
        <div className="bg-surface-statusbar flex items-center gap-1 pl-4 pr-2 md:pl-5 shrink-0" style={{ height: 'calc(54px + var(--safe-top))', paddingTop: 'var(--safe-top)' }}>
          <h2 className="flex-1 text-[18px] font-extrabold text-ui-text">Checklist de entrada</h2>
          <button onClick={onClose} aria-label="Fechar" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 active:bg-surface-600 md:hover:bg-surface-600"><X size={21} /></button>
        </div>
        <div className="shrink-0 flex items-center gap-2.5 px-4 md:px-5 pb-2 min-w-0">
          {c.veiculo && <Placa placa={c.veiculo.placa} />}
          <p className="min-w-0 truncate text-[13px] text-gray-500"><b className="text-[15px] font-extrabold text-ui-text">{nomeCarro(c.veiculo)}</b>&ensp;{c.cliente?.nome ?? '—'} · OS #{os.numero}</p>
        </div>
        {(c.naoSalvou || c.situacao) && (
          <p className="shrink-0 px-4 md:px-5 pb-1.5 text-[13px] text-gray-500">
            {c.naoSalvou
              ? <>Você começou e não salvou.{' '}<button type="button" onClick={c.descartar} className="min-h-[44px] md:min-h-0 -my-3 font-bold text-accent">Começar de novo</button></>
              : c.situacao}
          </p>
        )}

        <div ref={corpo} className={`flex-1 min-h-0 overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] md:border-t md:border-ui-border transition-opacity ${c.carregando ? 'opacity-50 pointer-events-none' : ''}`} aria-busy={c.carregando}>
          {carro}
          <div className="md:border-l md:border-ui-border md:min-h-[480px] md:pt-1">{resto}</div>
        </div>

        <div className="shrink-0 flex gap-2 px-4 md:px-5 pt-3 border-t border-ui-border" style={{ paddingBottom: 'calc(12px + var(--safe-bottom))' }}>
          <button type="button" onClick={c.imprimir} disabled={c.carregando} aria-label={emPdf ? 'Folha em PDF' : 'Imprimir a folha desta OS'} title={emPdf ? 'Folha em PDF' : 'Imprimir a folha desta OS'} className="w-[52px] h-[52px] shrink-0 rounded-[14px] border border-ui-border text-gray-500 flex items-center justify-center md:hover:text-ui-text disabled:opacity-60">
            {emPdf ? <FileText size={20} /> : <Printer size={20} />}
          </button>
          {c.excluir && (
            <button type="button" onClick={() => setQuerExcluir(true)} aria-label="Excluir checklist" title="Excluir checklist" className="w-[52px] h-[52px] shrink-0 rounded-[14px] border border-ui-border text-red-400 flex items-center justify-center md:hover:bg-red-500/10">
              <Trash2 size={20} />
            </button>
          )}
          {c.soVendo ? (
            <button type="button" onClick={c.mandarProCliente ?? onClose} className="flex-1 min-h-[52px] px-5 rounded-[14px] border border-ui-border bg-surface-700 text-ui-text text-[16px] font-extrabold inline-flex items-center justify-center gap-2">
              {c.mandarProCliente ? <><MessageCircle size={19} style={{ color: 'var(--wrap-ok)' }} /> Mandar pro cliente</> : 'Fechar'}
            </button>
          ) : (
            <ActionButton onClick={c.salvar} disabled={c.carregando} size="xl" className="flex-1">
              {c.carregando ? 'Buscando…' : `Salvar · ${resumoMarcas(d).toLowerCase()}`}
            </ActionButton>
          )}
        </div>
        {querExcluir && c.excluir && (
          <div className="absolute inset-0 z-20 bg-black/70 flex items-center justify-center p-5">
            <div role="alertdialog" aria-label="Excluir este checklist?" className="rounded-2xl p-5 space-y-4 w-full max-w-sm bg-surface-800 border border-ui-border">
              <Pergunta
                titulo="Excluir este checklist?" texto="As marcas, as fotos e as anotações saem de vez. A OS continua, e dá pra fazer outro depois."
                nao="Voltar" sim={c.excluindo ? 'Excluindo…' : 'Excluir'} perigo ocupado={c.excluindo}
                onNao={() => setQuerExcluir(false)} onSim={() => void c.excluir?.()}
              />
            </div>
          </div>
        )}
        {foto && <FotoGrande osId={os.id} nome={foto.nome} titulo={foto.titulo} onFechar={fecharFoto} onTirar={() => { c.tirarFoto(foto.alvo, foto.nome); setFoto(null) }} />}
      </motion.div>
    </motion.div>
  )
}
