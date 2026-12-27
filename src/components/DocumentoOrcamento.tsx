import { forwardRef, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  calcularTotais, dataBR, descricaoVeiculo, numeroOrcamento, reais, somarDias, textoSobreCor,
  type DadosLojaDocumento, type OrcamentoDocumento,
} from '../lib/orcamento'
import { hexToRgb } from '../utils/colors'
import { lerPlaca } from '../lib/busca'
import { corDaLista } from '../lib/coresVeiculo'

/** Folha A4 em pixels de tela (96 dpi). O PDF e a impressão usam este mesmo tamanho. */
export const LARGURA_A4 = 794
export const ALTURA_A4 = 1123

interface DocumentoProps {
  orcamento: OrcamentoDocumento
  loja: DadosLojaDocumento
  /** Cor da loja (corDaLoja). */
  cor: string
  /** Preço no cartão com a taxa repassada (precoNoCartao); ausente = loja não repassa. */
  cartao?: { parcelas: number; valorParcela: number; total: number } | null
}

// Cores fixas de propósito: o documento é papel branco nos dois temas do app.
const TINTA = '#15171a'
const APAGADO = '#5b6271'
const CLARO = '#9aa1ad'
const LINHA = '#e6e8ec'
const FUNDO = '#f5f6f8'
const VERDE = '#05785a'

const rgba = (hex: string, a: number) => `rgba(${hexToRgb(hex).split(' ').join(', ')}, ${a})`

const rotulo: CSSProperties = {
  fontSize: 10.5, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: APAGADO,
}

function Rotulo({ children, cor }: { children: ReactNode; cor?: string }) {
  return (
    <div style={{ ...rotulo, display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
      {cor && <span style={{ width: 10, height: 3, borderRadius: 2, background: cor }} />}
      {children}
    </div>
  )
}

function PlacaDoc({ placa }: { placa: string }) {
  const { texto, modelo } = lerPlaca(placa)
  const antiga = modelo === 'antiga'
  return (
    <span style={{
      display: 'inline-flex', flexDirection: 'column', width: 84, height: 28, borderRadius: 5,
      overflow: 'hidden', background: antiga ? '#c0c4c9' : '#fff', border: `1.5px solid ${antiga ? '#5d6268' : TINTA}`, verticalAlign: 'middle',
    }}>
      {modelo === 'mercosul' && <span style={{ height: 6, background: '#163e99' }} />}
      {antiga && <span style={{ height: 3, width: 42, margin: '2px auto 0', borderRadius: 1, background: '#8b9097' }} />}
      <span style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: '"Barlow Semi Condensed", "Arial Narrow", sans-serif', fontWeight: 600,
        fontSize: 15, letterSpacing: '0.06em', color: '#111214', lineHeight: 1,
      }}>
        {texto}
      </span>
    </span>
  )
}

/**
 * O orçamento como o cliente vê: folha A4 branca com a logo e a cor da loja.
 * Uma única versão serve pra prévia na tela, pro PDF (via html2canvas) e pra
 * impressão — por isso tudo é estilo inline com cores fixas (nada de tema).
 */
export const DocumentoOrcamento = forwardRef<HTMLDivElement, DocumentoProps>(function DocumentoOrcamento(
  { orcamento: o, loja, cor, cartao }, ref,
) {
  const sobreCor = textoSobreCor(cor)
  const { subtotal, desconto, total } = calcularTotais(o.itens, o.descontoTipo, o.descontoValor)
  const itens = o.itens.filter(i => i.nome.trim())
  const carro = descricaoVeiculo(o.veiculo)
  const corCarro = corDaLista(o.veiculo?.cor)?.hex
  const iniciais = loja.nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('') || 'W'
  const contatoLoja = [loja.telefone, loja.email].filter(Boolean).join('  ·  ')
  const enderecoLoja = [loja.endereco, loja.cidade].filter(Boolean).join(' · ')

  const infos = [
    o.prazoExecucao?.trim() && { titulo: 'Prazo de execução', texto: o.prazoExecucao.trim() },
    (o.condicoesPagamento?.trim() || cartao) && {
      titulo: 'Pagamento',
      texto: [
        o.condicoesPagamento?.trim(),
        cartao && (cartao.parcelas > 1
          ? `No cartão: até ${cartao.parcelas}x de ${reais(cartao.valorParcela)}\nTotal no cartão: ${reais(cartao.total)}`
          : `No cartão: ${reais(cartao.total)}`),
      ].filter(Boolean).join('\n'),
    },
    { titulo: 'Validade', texto: `${o.validadeDias} dias · até ${dataBR(somarDias(o.dataCriacao, o.validadeDias))}` },
  ].filter(Boolean) as { titulo: string; texto: string }[]

  return (
    <div
      ref={ref}
      style={{
        width: LARGURA_A4, minHeight: ALTURA_A4, background: '#ffffff', color: TINTA,
        fontFamily: 'Manrope, system-ui, sans-serif', display: 'flex', flexDirection: 'column',
        WebkitFontSmoothing: 'antialiased', boxSizing: 'border-box', position: 'relative',
        // O app usa números de largura fixa (body); o desenho do PDF (canvas) não sabe
        // fazer isso e deixava buracos em telefone, CNPJ e datas. Aqui, números normais.
        fontVariantNumeric: 'normal',
      }}
    >
      {/* Faixa da cor da loja */}
      <div style={{ height: 8, background: cor }} />

      {/* ── Cabeçalho ─────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 32, padding: '40px 56px 0' }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          {loja.logo ? (
            <img src={loja.logo} alt="" style={{ display: 'block', maxHeight: 92, maxWidth: 260, objectFit: 'contain', marginBottom: 14 }} />
          ) : (
            <div style={{
              width: 58, height: 58, borderRadius: 16, background: cor, color: sobreCor, marginBottom: 14,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 800, letterSpacing: '0.02em',
            }}>
              {iniciais}
            </div>
          )}
          <div style={{ fontSize: 19, fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.2 }}>{loja.nome}</div>
          <div style={{ marginTop: 6, fontSize: 11.5, lineHeight: 1.6, color: APAGADO }}>
            {loja.cnpj && <div>CNPJ {loja.cnpj}</div>}
            {enderecoLoja && <div>{enderecoLoja}</div>}
            {contatoLoja && <div>{contatoLoja}</div>}
          </div>
        </div>

        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ ...rotulo, color: cor, letterSpacing: '0.2em', fontSize: 11.5 }}>Orçamento</div>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1, marginTop: 4 }}>
            {o.numero ? `Nº ${numeroOrcamento(o.numero)}` : 'Nº ····'}
          </div>
          <div style={{ marginTop: 10, fontSize: 12, color: APAGADO, lineHeight: 1.7 }}>
            <div>Emitido em <b style={{ color: TINTA, fontWeight: 700 }}>{dataBR(o.dataCriacao)}</b></div>
            <div>Válido até <b style={{ color: TINTA, fontWeight: 700 }}>{dataBR(somarDias(o.dataCriacao, o.validadeDias))}</b></div>
          </div>
        </div>
      </div>

      {/* ── Cliente e carro ───────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: carro ? '1fr 1fr' : '1fr', gap: 14, padding: '32px 56px 0' }}>
        <div style={{ background: FUNDO, borderRadius: 14, padding: '16px 20px' }}>
          <Rotulo>Cliente</Rotulo>
          <div style={{ fontSize: 16.5, fontWeight: 800, lineHeight: 1.3 }}>{o.clienteNome.trim() || '—'}</div>
          {o.clienteTelefone?.trim() && <div style={{ fontSize: 12.5, color: APAGADO, marginTop: 3 }}>{o.clienteTelefone}</div>}
        </div>
        {carro && (
          <div style={{ background: FUNDO, borderRadius: 14, padding: '16px 20px' }}>
            <Rotulo>Veículo</Rotulo>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16.5, fontWeight: 800, lineHeight: 1.3 }}>{carro}</div>
                {o.veiculo?.cor && (
                  <div style={{ fontSize: 12.5, color: APAGADO, marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                    {corCarro && <span style={{ width: 10, height: 10, borderRadius: 99, background: corCarro, border: '1px solid rgba(0,0,0,0.15)' }} />}
                    {o.veiculo.cor}
                  </div>
                )}
              </div>
              {o.veiculo?.placa?.trim() && <PlacaDoc placa={o.veiculo.placa.trim()} />}
            </div>
          </div>
        )}
      </div>

      {/* ── Serviços ──────────────────────────────────────────── */}
      <div style={{ padding: '30px 56px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 10, borderBottom: `1.5px solid ${TINTA}` }}>
          <span style={rotulo}>Serviço</span>
          <span style={rotulo}>Valor</span>
        </div>
        {itens.length === 0 && (
          <div style={{ padding: '18px 0', fontSize: 13, color: CLARO, borderBottom: `1px solid ${LINHA}` }}>Nenhum serviço ainda</div>
        )}
        {itens.map((item, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '15px 0', borderBottom: `1px solid ${LINHA}` }}>
            <span style={{ width: 22, fontSize: 12, fontWeight: 800, color: cor, paddingTop: 2, flexShrink: 0 }}>
              {String(i + 1).padStart(2, '0')}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 700, lineHeight: 1.35 }}>{item.nome}</div>
              {item.detalhe?.trim() && (
                <div style={{ fontSize: 12, color: APAGADO, marginTop: 3, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{item.detalhe.trim()}</div>
              )}
            </div>
            <span style={{ fontSize: 14.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{reais(item.valor)}</span>
          </div>
        ))}

        {/* Totais */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
          <div style={{ width: 320 }}>
            {desconto > 0 && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: APAGADO, padding: '3px 4px' }}>
                  <span>Subtotal</span><span>{reais(subtotal)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: VERDE, fontWeight: 700, padding: '3px 4px 10px' }}>
                  <span>Desconto{o.descontoTipo === 'percentual' ? ` (${String(o.descontoValor).replace('.', ',')}%)` : ''}</span>
                  <span>− {reais(desconto)}</span>
                </div>
              </>
            )}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              background: cor, color: sobreCor, borderRadius: 14, padding: '15px 20px',
            }}>
              <span style={{ ...rotulo, color: sobreCor, opacity: 0.85, letterSpacing: '0.16em' }}>Total</span>
              <span style={{ fontSize: 26, fontWeight: 800, letterSpacing: '-0.01em' }}>{reais(total)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Prazo, pagamento e validade ───────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${infos.length}, 1fr)`, gap: 12, padding: '30px 56px 0' }}>
        {infos.map(info => (
          <div key={info.titulo} style={{ border: `1px solid ${LINHA}`, borderRadius: 14, padding: '14px 16px' }}>
            <Rotulo cor={cor}>{info.titulo}</Rotulo>
            <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{info.texto}</div>
          </div>
        ))}
      </div>

      {o.observacoes?.trim() && (
        <div style={{ padding: '22px 56px 0' }}>
          <Rotulo>Observações</Rotulo>
          <div style={{ fontSize: 12.5, lineHeight: 1.6, color: '#2f3540', whiteSpace: 'pre-line' }}>{o.observacoes.trim()}</div>
        </div>
      )}

      {/* ── Rodapé (sempre no pé da folha) ────────────────────── */}
      <div style={{ marginTop: 'auto', paddingTop: 36 }}>
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24,
          padding: '20px 56px 26px', background: rgba(cor, 0.06), borderTop: `1px solid ${rgba(cor, 0.18)}`,
        }}>
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 800 }}>Gostou? É só aprovar com a gente.</div>
            {(loja.telefone || loja.email) && (
              <div style={{ fontSize: 12, color: APAGADO, marginTop: 4 }}>{contatoLoja}</div>
            )}
          </div>
          <div style={{ fontSize: 10, color: CLARO, whiteSpace: 'nowrap' }}>Orçamento feito no WrapOS</div>
        </div>
      </div>
    </div>
  )
})

/** Mostra a folha A4 encolhida pra caber na largura disponível (celular, prévia ao lado do formulário). */
export function DocumentoEscalado(props: DocumentoProps & { className?: string }) {
  const caixa = useRef<HTMLDivElement>(null)
  const folha = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(0.5)
  const [altura, setAltura] = useState(ALTURA_A4)

  useEffect(() => {
    const medir = () => {
      if (caixa.current) setEscala(Math.min(caixa.current.clientWidth / LARGURA_A4, 1))
      if (folha.current) setAltura(folha.current.offsetHeight)
    }
    medir()
    const ro = new ResizeObserver(medir)
    if (caixa.current) ro.observe(caixa.current)
    if (folha.current) ro.observe(folha.current)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={caixa} className={props.className} style={{ width: '100%' }}>
      <div style={{
        height: altura * escala, overflow: 'hidden', borderRadius: 10,
        boxShadow: '0 1px 2px rgba(16,18,23,0.08), 0 8px 24px -8px rgba(16,18,23,0.18)',
      }}>
        <div style={{ width: LARGURA_A4, transform: `scale(${escala})`, transformOrigin: 'top left' }}>
          <DocumentoOrcamento ref={folha} orcamento={props.orcamento} loja={props.loja} cor={props.cor} cartao={props.cartao} />
        </div>
      </div>
    </div>
  )
}
