import { useState } from 'react'
import { ArrowLeft, Copy, Loader2, MessageCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { usePainelLojas, type LojaPainel } from '../hooks/usePainelLojas'
import { linkCadastro, mensagemCodigo, nomeDoPlano, PLANOS, textoFalta } from '../lib/assinatura'

const DIAS = [7, 15, 20, 30, 90]
const CARTAO = 'rounded-[14px] bg-surface-800 border border-ui-border'
const BOTAO = 'min-h-[44px] px-4 rounded-[12px] border border-ui-border bg-surface-800 text-[14px] font-bold text-ui-text active:bg-surface-600 disabled:opacity-50'

const dataCurta = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')

function situacaoDaLoja(l: LojaPainel): { texto: string; cor: string } {
  if (l.situacao === 'livre')     return { texto: 'Sem prazo', cor: 'text-gray-500' }
  if (l.situacao === 'ativa')     return { texto: `Plano ${nomeDoPlano(l.plano)}`, cor: 'text-emerald-400' }
  if (l.situacao === 'encerrada') return { texto: 'Teste acabou', cor: 'text-red-400' }
  return { texto: textoFalta(l.dias ?? 0), cor: (l.dias ?? 0) <= 3 ? 'text-amber-400' : 'text-ui-text' }
}

async function copiar(texto: string, aviso: string) {
  try { await navigator.clipboard.writeText(texto); toast.success(aviso) }
  catch { toast.error('Não deu pra copiar. Segure o texto e copie na mão.') }
}

/** Painel do WrapOS: o Miguel cuida do teste e do plano de cada loja. */
export function PainelLojas() {
  const p = usePainelLojas()
  const [para, setPara] = useState('')
  const [dias, setDias] = useState(15)
  const [novo, setNovo] = useState<{ codigo: string; para: string; dias: number } | null>(null)
  const [abertaId, setAbertaId] = useState<string | null>(null)
  const [encerrar, setEncerrar] = useState(false)
  const aberta = p.lojas.find(l => l.id === abertaId) ?? null
  const fechar = () => { setAbertaId(null); setEncerrar(false) }

  if (p.estado === 'carregando') {
    return <div className="min-h-app bg-surface-900 flex items-center justify-center"><Loader2 size={24} className="animate-spin text-accent" /></div>
  }
  if (p.estado !== 'pronto') {
    return (
      <div className="min-h-app bg-surface-900 flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-[16px] font-bold text-ui-text">{p.estado === 'negado' ? 'Essa tela é só pra quem administra o WrapOS.' : 'Não deu pra carregar as lojas.'}</p>
        {p.estado === 'erro' ? <button onClick={p.carregar} className={BOTAO}>Tentar de novo</button> : <a href="/" className={`${BOTAO} inline-flex items-center`}>Voltar pro sistema</a>}
      </div>
    )
  }

  async function criar() {
    const codigo = await p.criarCodigo(para, dias)
    if (codigo) { setNovo({ codigo, para: para.trim(), dias }); setPara('') }
  }

  return (
    <div className="min-h-app bg-surface-900" style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}>
      <div className="max-w-3xl mx-auto p-4 md:p-6 space-y-6">
        <header>
          <a href="/" className="inline-flex items-center gap-1.5 min-h-[44px] text-[14px] font-bold text-accent"><ArrowLeft size={17} /> Voltar pro sistema</a>
          <h1 className="text-2xl max-md:text-[22px] font-extrabold text-ui-text">Lojas do WrapOS</h1>
        </header>

        <section className={`${CARTAO} p-4`} aria-label="Criar código">
          <h2 className="text-[16px] font-extrabold text-ui-text">Dar teste grátis</h2>
          <p className="text-[14px] text-gray-500 mt-0.5">Quem entra sem código ganha 15 dias. O código vale por 30 dias e só pra uma loja.</p>
          <label className="block mt-4 text-[13px] font-semibold text-gray-500" htmlFor="codigo-para">Pra quem?</label>
          <input
            id="codigo-para" value={para} onChange={e => setPara(e.target.value)} maxLength={60} placeholder="Ex: Dennin Estética"
            className="mt-1 w-full h-11 bg-surface-700 border border-ui-border rounded-[11px] px-3 text-[15px] text-ui-text placeholder-gray-600 focus:border-accent focus:outline-none"
          />
          <fieldset className="mt-4">
            <legend className="text-[13px] font-semibold text-gray-500">Quantos dias?</legend>
            <div className="flex flex-wrap items-center gap-2 mt-1.5">
              {DIAS.map(d => (
                <button key={d} type="button" aria-pressed={dias === d} onClick={() => setDias(d)}
                  className={`min-w-[56px] h-11 rounded-[12px] text-[15px] font-extrabold border ${dias === d ? 'bg-accent text-white border-transparent' : 'bg-surface-800 text-ui-text border-ui-border'}`}>{d}</button>
              ))}
              <input
                type="number" inputMode="numeric" min={1} max={365} aria-label="Outro número de dias" placeholder="Outro"
                value={DIAS.includes(dias) || !dias ? '' : dias}
                onChange={e => setDias(Math.min(365, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
                className="w-[84px] h-11 bg-surface-700 border border-ui-border rounded-[12px] px-3 text-[15px] font-bold text-ui-text placeholder-gray-600 focus:border-accent focus:outline-none"
              />
            </div>
          </fieldset>
          <button onClick={criar} disabled={p.ocupado || !para.trim() || dias < 1}
            className="mt-4 w-full md:w-auto h-12 px-6 rounded-[12px] bg-accent text-white text-[15px] font-extrabold disabled:opacity-50">Criar código</button>

          {p.codigos.length > 0 && (
            <div className="mt-5 border-t border-ui-border">
              <h3 className="text-[14px] font-extrabold text-ui-text pt-4">Ainda não usados</h3>
              {p.codigos.map(c => (
                <div key={c.codigo} className="flex items-center gap-2 py-2">
                  <button onClick={() => setNovo(c)} className="flex-1 min-w-0 min-h-[44px] text-left">
                    <span className="block text-[15px] font-extrabold text-ui-text truncate">{c.codigo}</span>
                    <span className="block text-[13px] text-gray-500 truncate">{c.para} · {c.dias} dias · usar até {dataCurta(c.valeAte)}</span>
                  </button>
                  <button onClick={() => p.cancelarCodigo(c.codigo)} disabled={p.ocupado} className={BOTAO}>Cancelar</button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-label="Lojas">
          <h2 className="text-[16px] font-extrabold text-ui-text mb-2">Lojas <span className="text-gray-500 font-bold">{p.lojas.length}</span></h2>
          <div className={`${CARTAO} divide-y divide-ui-border overflow-hidden`}>
            {p.lojas.map(l => {
              const s = situacaoDaLoja(l)
              return (
                <button key={l.id} onClick={() => setAbertaId(l.id)} className="w-full flex items-center gap-3 px-4 py-3.5 text-left active:bg-surface-600 md:hover:bg-surface-600">
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-extrabold text-ui-text truncate">{l.nome}</span>
                    <span className="block text-[13px] text-gray-500 truncate">
                      {l.ultimaOS ? `${l.totalOS} OS · última em ${dataCurta(l.ultimaOS)}` : 'Ainda não deu entrada em nenhum carro'}
                    </span>
                  </span>
                  <span className={`text-[14px] font-bold shrink-0 ${s.cor}`}>{s.texto}</span>
                </button>
              )
            })}
          </div>
        </section>
      </div>

      <Modal isOpen={novo !== null} onClose={() => setNovo(null)} title="Código pronto" size="sm">
        {novo && (
          <>
            <p className="text-[28px] font-extrabold text-ui-text tracking-wide break-all">{novo.codigo}</p>
            <p className="text-[15px] text-gray-500 mt-1">{novo.dias} dias grátis pra {novo.para}.</p>
            <p className="mt-4 rounded-[12px] bg-surface-600 p-3.5 text-[14px] text-ui-text break-words">{mensagemCodigo(novo.para, novo.dias, novo.codigo)}</p>
            <div className="flex flex-col gap-2 mt-4">
              <a href={`https://wa.me/?text=${encodeURIComponent(mensagemCodigo(novo.para, novo.dias, novo.codigo))}`} target="_blank" rel="noopener noreferrer"
                className="h-12 rounded-[12px] bg-accent text-white text-[15px] font-extrabold inline-flex items-center justify-center gap-2"><MessageCircle size={18} /> Mandar no WhatsApp</a>
              <button onClick={() => copiar(linkCadastro(novo.codigo), 'Link copiado.')} className={`${BOTAO} h-12 inline-flex items-center justify-center gap-2`}><Copy size={16} /> Copiar link</button>
            </div>
          </>
        )}
      </Modal>

      <Modal isOpen={aberta !== null} onClose={fechar} title={aberta?.nome ?? ''} size="sm">
        {aberta && (
          <div className="space-y-5">
            <div>
              <p className={`text-[22px] font-extrabold leading-tight ${situacaoDaLoja(aberta).cor}`}>{situacaoDaLoja(aberta).texto}</p>
              <p className="text-[14px] text-gray-500 mt-1 break-words">
                {[aberta.dono, aberta.email].filter(Boolean).join(' · ')}<br />
                Desde {dataCurta(aberta.criadaEm)} · {aberta.pessoas === 1 ? '1 pessoa usando' : `${aberta.pessoas} pessoas usando`}
                {aberta.codigo && ` · código ${aberta.codigo}`}
              </p>
            </div>

            {(aberta.situacao === 'teste' || aberta.situacao === 'encerrada') && (
              <div>
                <h3 className="text-[14px] font-extrabold text-ui-text mb-2">Dar mais dias</h3>
                <div className="flex flex-wrap gap-2">
                  {[3, 7, 15, 30].map(d => <button key={d} disabled={p.ocupado} onClick={() => p.darDias(aberta, d)} className={BOTAO}>+{d}</button>)}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-[14px] font-extrabold text-ui-text">Plano</h3>
              <p className="text-[13px] text-gray-500 mb-2">Marque quando a loja pagar.</p>
              <div className="flex flex-col gap-2">
                {PLANOS.map(pl => (
                  <button key={pl.id} disabled={p.ocupado || aberta.plano === pl.id} aria-pressed={aberta.plano === pl.id} onClick={() => p.definirPlano(aberta, pl.id)}
                    className={`min-h-[48px] px-4 rounded-[12px] border text-left text-[14px] font-bold flex items-center justify-between ${aberta.plano === pl.id ? 'bg-accent text-white border-transparent' : 'border-ui-border text-ui-text active:bg-surface-600'}`}>
                    <span>{pl.nome}</span><span>R$ {pl.preco}</span>
                  </button>
                ))}
              </div>
            </div>

            {aberta.situacao === 'ativa' && <button disabled={p.ocupado} onClick={() => p.definirPlano(aberta, null)} className={`${BOTAO} w-full`}>Tirar o plano</button>}
            {aberta.situacao === 'teste' && (encerrar
              ? <div className="rounded-[12px] border border-ui-border p-3.5">
                  <p className="text-[14px] font-semibold text-ui-text">A loja para de poder gravar agora. Encerrar?</p>
                  <div className="flex gap-2 mt-3">
                    <button onClick={() => setEncerrar(false)} className={`${BOTAO} flex-1`}>Voltar</button>
                    <button disabled={p.ocupado} onClick={async () => { if (await p.encerrarTeste(aberta)) setEncerrar(false) }} className={`${BOTAO} flex-1 !text-red-400`}>Encerrar</button>
                  </div>
                </div>
              : <button onClick={() => setEncerrar(true)} className="w-full min-h-[44px] text-[14px] font-bold text-red-400">Encerrar o teste agora</button>)}
          </div>
        )}
      </Modal>
    </div>
  )
}
