import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { ALTURA_A4, LARGURA_A4 } from './DocumentoOrcamento'
import { CarroVista } from './CarroVista'
import { IconeTipo } from './ChecklistModal'
import { useFotos } from '../hooks/useFotosChecklist'
import { textoSobreCor } from '../lib/orcamento'
import { corDaLoja } from '../utils/colors'
import { VISTAS, type Vista } from '../lib/carroArte'
import { COMBUSTIVEL, TIPOS_MARCA, codigosDasMarcas, fotosDoChecklist, parteELado, tipoMarca, type Checklist, type Marca } from '../lib/checklist'
import type { Cliente, Configuracoes, OrdemServico, Veiculo } from '../types'

interface Props {
  loja: Configuracoes
  itens: string[]
  /** Sem OS = folha em branco, pra prancheta. */
  os?: OrdemServico
  cliente?: Cliente
  veiculo?: Veiculo
  /** Checklist já feito na tela: sai preenchido. */
  feito?: Checklist
  onPronta?: () => void
}

// Papel branco com cores fixas nos dois temas, igual ao orçamento.
const TINTA = '#15171a'
const APAGADO = '#5b6271'
const LINHA = '#9aa1ad'

const rotulo: CSSProperties = { fontSize: 11, fontWeight: 700, color: APAGADO }
const titulo: CSSProperties = { fontSize: 14, fontWeight: 800, color: TINTA }

function Campo({ nome, valor, vazio }: { nome: string; valor?: string; vazio?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 7, borderBottom: `1px solid ${LINHA}`, height: 31, paddingBottom: 4 }}>
      <span style={rotulo}>{nome}</span>
      <span style={{ fontSize: valor && valor.length > 26 ? 12 : 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.25 }}>{valor}</span>
      {!valor && vazio && <span style={{ flex: 1, textAlign: 'right', fontSize: 12, color: LINHA, whiteSpace: 'nowrap' }}>{vazio}</span>}
    </div>
  )
}

/** Campo de texto livre: ocupa quantas linhas precisar. Nada do que foi escrito some do papel. */
function CampoLivre({ nome, valor }: { nome?: string; valor?: string }) {
  return (
    <div style={{ borderBottom: `1px solid ${LINHA}`, minHeight: 30, marginTop: 3, padding: '9px 0 3px', lineHeight: 1.35, overflowWrap: 'anywhere' }}>
      {nome && <span style={{ ...rotulo, marginRight: 7 }}>{nome}</span>}
      <span style={{ fontSize: 13, fontWeight: 700 }}>{valor}</span>
    </div>
  )
}

function Quadrado({ marcado, children }: { marcado?: boolean; children: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 600, lineHeight: 1.2 }}>
      <span style={{ width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${TINTA}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {marcado && <svg width="11" height="11" viewBox="0 0 12 12"><path d="M2 6.4 L4.8 9 L10 3" fill="none" stroke={TINTA} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
      </span>
      {children}
    </span>
  )
}

function Assinaturas({ quando, texto }: { quando: string; texto: string }) {
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 800 }}>{quando} <span style={{ fontWeight: 500, color: '#4d5463' }}>{texto}</span></div>
      <div style={{ display: 'flex', gap: 16, marginTop: 33 }}>
        {['Cliente', 'Loja'].map(q => <div key={q} style={{ flex: 1, borderTop: `1px solid ${TINTA}`, paddingTop: 4, ...rotulo, textAlign: 'center' }}>{q}</div>)}
      </div>
    </div>
  )
}

/** Medida em `em`: dentro do quadro do carro ela encolhe junto com o desenho. */
const Letra = ({ children, fonte = '0.92em' }: { children: ReactNode; fonte?: string | number }) => (
  <span style={{ flexShrink: 0, fontSize: fonte, width: '2.1em', height: '2.1em', borderRadius: '50%', background: TINTA, color: '#fff', fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{children}</span>
)
const semLado = (parte: string) => { const [n, l] = parteELado(parte); return `${n}${l ? `, ${l.replace('Lado do ', '')}` : ''}` }

/** Quantas marcas cabem no quadro ao lado do carro; passou disso, a lista vai pra baixo, na largura toda. */
const NO_QUADRO = 6
const FOTOS_POR_FOLHA = 6

/**
 * A folha A4 do checklist: em branco pra caneta, com os dados da OS, ou já preenchida.
 * A primeira nunca passa de uma página: o desenho do carro ocupa o espaço que sobra
 * (.folha-carro no index.css). Tem foto? Sai uma segunda folha só com elas.
 */
export function FolhaChecklist({ loja, itens, os, cliente, veiculo, feito, onPronta }: Props) {
  const f = feito && !feito.noPapel ? feito : undefined
  const fotos = useFotos(os?.id, f ? fotosDoChecklist(f) : [])

  useEffect(() => {
    if (!fotos) return
    // Logo, fotos e fontes prontas antes da impressora abrir
    const imagens = [loja.logo, ...fotos.values()].filter((s): s is string => !!s)
    void Promise.all([...imagens.map(src => Object.assign(new Image(), { src }).decode().catch(() => {})), document.fonts?.ready]).then(() => onPronta?.())
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loja.logo, fotos])

  const cor = corDaLoja(loja.corPrimaria)
  const nome = loja.nomeLoja.trim()
  const iniciais = nome.split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || 'W'
  const data = f ? new Date(f.feitoEm) : undefined
  const quando = data && `${data.toLocaleDateString('pt-BR')}, ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  const marcas = f?.marcas ?? []
  const codigos = codigosDasMarcas(marcas)
  const itensDaFolha = [...itens, ...(f?.itens ?? []).filter(i => !itens.includes(i))]
  // 4 colunas quando os nomes cabem lado a lado (a lista padrão cabe); com nomes compridos, 3
  const letrasPorLinha = [0, 1, 2, 3].reduce((soma, col) => soma + Math.max(0, ...itensDaFolha.filter((_, i) => i % 4 === col).map(i => i.length)), 0)
  const colunas = letrasPorLinha <= 60 ? 'repeat(4, auto)' : 'repeat(3, minmax(0, 1fr))'

  const lado = (vista: Vista, nomeVista: string, frente?: string) => (
    <div>
      <div style={{ ...rotulo, height: 15, lineHeight: '14px', display: 'flex', justifyContent: 'space-between' }}><span>{nomeVista}</span><span>{frente}</span></div>
      <div style={{ aspectRatio: `${VISTAS[vista].w} / ${VISTAS[vista].h}` }}><CarroVista vista={vista} papel marcas={marcas} /></div>
    </div>
  )

  const folha = (qual: string, corpo: ReactNode) => (
    <div key={qual} className="folha-pagina" style={{
      width: LARGURA_A4, height: ALTURA_A4 - 3, background: '#fff', color: TINTA, fontFamily: 'Manrope, system-ui, sans-serif',
      boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden', fontVariantNumeric: 'normal', lineHeight: 1.35, fontSize: 12,
    }}>
      <div style={{ height: 9, background: cor, flexShrink: 0 }} />
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', padding: '20px 44px 22px' }}>
        {/* Loja e número da OS */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 24 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, minWidth: 0 }}>
            {loja.logo
              ? <img src={loja.logo} alt="" style={{ display: 'block', maxHeight: 64, maxWidth: 200, objectFit: 'contain' }} />
              : <div style={{ width: 56, height: 56, borderRadius: 15, background: cor, color: textoSobreCor(cor), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, flexShrink: 0 }}>{iniciais}</div>}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 800 }}>{nome}</div>
              <div style={{ fontSize: 11.5, color: '#4d5463', lineHeight: 1.5 }}>
                {[loja.telefone, loja.cnpj && `CNPJ ${loja.cnpj}`].filter(Boolean).join('  ·  ')}
                {(loja.endereco || loja.cidade) && <div>{[loja.endereco, loja.cidade].filter(Boolean).join(' · ')}</div>}
              </div>
            </div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.015em', lineHeight: 1.15 }}>{qual === 'folha' ? 'Checklist de entrada' : 'Fotos da entrada'}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#4d5463', marginTop: 2 }}>{os ? `OS nº ${os.numero}` : 'OS nº ____________'}</div>
          </div>
        </div>
        {corpo}
      </div>
    </div>
  )

  const quadro: CSSProperties = { border: `1.5px solid ${TINTA}`, borderRadius: '1.1em', padding: '0.95em 1.05em', marginTop: 15, overflow: 'hidden', minHeight: 0 }
  const semMarca = 'Carro entrou sem marcas na lataria.'
  const linhaDaMarca = (m: Marca, i: number) => <span key={m.id}>{i > 0 && ';  '}<b style={{ fontWeight: 800 }}>{codigos[i]}</b> {semLado(m.parte).toLowerCase()}</span>

  const primeira = folha('folha', (
    <>
      {/* Cliente e carro */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.45fr 1fr 1fr', columnGap: 20, rowGap: 5, marginTop: 14 }}>
        <Campo nome="Cliente" valor={cliente?.nome} />
        <Campo nome="Telefone" valor={cliente?.telefone} />
        <Campo nome="Entrada" valor={quando} vazio="___/___/____  ___:___" />
        <Campo nome="Carro" valor={veiculo ? `${veiculo.marca} ${veiculo.modelo}`.trim() : undefined} />
        <Campo nome="Placa" valor={veiculo?.placa} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
          <Campo nome="Cor" valor={veiculo?.cor} />
          <Campo nome="Km" valor={f?.km?.toLocaleString('pt-BR')} />
        </div>
      </div>

      {/* O carro aberto: cada lateral do lado da vista de frente ou de trás que encosta nela */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 18 }}>
        <span style={titulo}>Marcas no carro</span>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#4d5463' }}>{f ? 'Conferido na chegada do carro' : 'Dê a volta no carro antes de começar o serviço'}</span>
      </div>
      <div className="folha-carro">
        <div>
          {lado('passageiro', 'Lado do passageiro', 'frente →')}
          {lado('frente', 'Frente')}
          {lado('cima', 'Em cima', '← frente')}
          {!f ? (
            <div className="folha-quadro" style={quadro}>
              <div style={{ fontSize: '1.08em', fontWeight: 800 }}>Como marcar</div>
              <div style={{ fontSize: '0.92em', color: '#4d5463', marginBottom: '0.5em' }}>Escreva a letra em cima do lugar no desenho.</div>
              {TIPOS_MARCA.map(t => (
                <div key={t.tipo} style={{ display: 'flex', alignItems: 'center', gap: '0.75em', fontWeight: 700, fontSize: '1.04em', height: '2.5em' }}>
                  <Letra>{t.letra}</Letra>{t.nome}<span style={{ marginLeft: 'auto', color: APAGADO }}><IconeTipo tipo={t.tipo} tamanho="1.8em" /></span>
                </div>
              ))}
            </div>
          ) : (
            <div className="folha-quadro" style={quadro}>
              <div style={{ fontSize: '1.08em', fontWeight: 800 }}>{marcas.length ? 'O que foi marcado' : 'Sem marcas'}</div>
              {!marcas.length && <div style={{ color: '#4d5463' }}>{semMarca}</div>}
              {marcas.length > 0 && marcas.length <= NO_QUADRO && marcas.map((m, i) => (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6em', marginTop: '0.4em', fontSize: '0.9em', lineHeight: 1.22 }}>
                  <Letra fonte="0.88em">{codigos[i]}</Letra>
                  <span style={{ minWidth: 0 }}><b style={{ display: 'block', fontWeight: 800 }}>{tipoMarca(m.tipo).nome}{m.fotos?.length ? ', com foto' : ''}</b>{semLado(m.parte)}</span>
                </div>
              ))}
              {marcas.length > NO_QUADRO && TIPOS_MARCA.map(t => {
                const n = marcas.filter(m => m.tipo === t.tipo).length
                return n > 0 && <div key={t.tipo} style={{ display: 'flex', alignItems: 'center', gap: '0.75em', fontWeight: 700, fontSize: '1.04em', height: '2.4em' }}><Letra>{t.letra}</Letra>{t.nome}<span style={{ marginLeft: 'auto', fontWeight: 800 }}>{n}</span></div>
              })}
            </div>
          )}
          {lado('motorista', 'Lado do motorista', '← frente')}
          {lado('traseira', 'Traseira')}
        </div>
      </div>
      {marcas.length > NO_QUADRO && <div style={{ fontSize: 11, lineHeight: 1.45, marginTop: 6 }}>{marcas.map(linhaDaMarca)}</div>}

      {/* Combustível e o que ficou */}
      <div style={{ display: 'grid', gridTemplateColumns: '112px 1fr', rowGap: 12, marginTop: 11, alignItems: 'start' }}>
        <span style={{ ...titulo, fontSize: 13, alignSelf: 'center' }}>Combustível</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', border: `1.5px solid ${TINTA}`, borderRadius: 9, overflow: 'hidden', height: 27 }}>
          {COMBUSTIVEL.map((c, i) => <span key={c} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700, borderLeft: i ? `1px solid ${TINTA}` : undefined, ...(f?.combustivel === i && { background: TINTA, color: '#fff' }) }}>{c}</span>)}
        </div>
        <span style={{ ...titulo, fontSize: 13 }}>Ficou no carro</span>
        <div style={{ display: 'grid', gridTemplateColumns: colunas, gap: '7px 14px', justifyContent: 'space-between' }}>
          {itensDaFolha.map(i => <Quadrado key={i} marcado={f?.itens.includes(i)}>{i}</Quadrado>)}
        </div>
      </div>
      <CampoLivre nome="Outros objetos" valor={f?.outros} />
      <CampoLivre nome="Observação" valor={f?.observacao} />
      {!f && <CampoLivre />}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 34, marginTop: 'auto', paddingTop: 16 }}>
        <Assinaturas quando="Na entrada" texto="conferi e está certo" />
        <Assinaturas quando="Na retirada" texto="recebi o carro em ___/___/_____" />
      </div>
    </>
  ))

  const lista = f ? [
    ...marcas.flatMap((m, i) => (m.fotos ?? []).map(n => ({ n, codigo: codigos[i], nome: tipoMarca(m.tipo).nome, onde: semLado(m.parte) }))),
    ...(f.fotos ?? []).map(n => ({ n, codigo: '', nome: 'Carro inteiro', onde: 'na chegada' })),
  ] : []
  const folhasDeFotos = Array.from({ length: Math.ceil(lista.length / FOTOS_POR_FOLHA) }, (_, p) => folha(`fotos-${p}`, (
    <div style={{ display: 'grid', gridTemplateColumns: lista.length === 1 ? '1fr' : '1fr 1fr', gap: 20, marginTop: 20, alignContent: 'start' }}>
      {lista.slice(p * FOTOS_POR_FOLHA, (p + 1) * FOTOS_POR_FOLHA).map(x => {
        const url = fotos?.get(x.n)
        return (
          <div key={x.n}>
            <div style={{ aspectRatio: '4 / 3', background: '#eceef2', borderRadius: 9, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {url ? <img src={url} alt="" style={{ maxWidth: '100%', maxHeight: '100%', display: 'block' }} /> : <span style={rotulo}>A foto não carregou</span>}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 8, fontSize: 12.5, lineHeight: 1.3 }}>
              {x.codigo && <Letra fonte={11}>{x.codigo}</Letra>}
              <span><b style={{ display: 'block', fontWeight: 800 }}>{x.nome}</b>{x.onde} · {quando}</span>
            </div>
          </div>
        )
      })}
    </div>
  )))

  return <>{primeira}{folhasDeFotos}</>
}
