import { useNavigate } from 'react-router-dom'
import { FileText, ImagePlus, Plus, Search, X } from 'lucide-react'
import { AbasOS } from '../components/AbasOS'
import { Card } from '../components/Card'
import { DocumentoEscalado } from '../components/DocumentoOrcamento'
import { OrcamentoEditor } from '../components/OrcamentoEditor'
import { OrcamentoAberto } from '../components/OrcamentoAberto'
import { useOrcamentos, type FiltroOrcamento, type OrcamentoNaLista } from '../hooks/useOrcamentos'
import { useIsMobile } from '../hooks/useBreakpoint'
import { todayLocal } from '../lib/dateUtils'
import {
  STATUS_ORCAMENTO, dataBR, descricaoVeiculo, numeroOrcamento, reaisCurto, type OrcamentoDocumento,
} from '../lib/orcamento'

const FILTROS: { id: FiltroOrcamento; label: string }[] = [
  { id: 'todos',    label: 'Todos'      },
  { id: 'pendente', label: 'Aguardando' },
  { id: 'aprovado', label: 'Aprovados'  },
  { id: 'recusado', label: 'Recusados'  },
  { id: 'vencido',  label: 'Vencidos'   },
]

/** Orçamento de exemplo da tela vazia: mostra como fica com a logo e a cor da loja. */
const EXEMPLO: OrcamentoDocumento = {
  numero: 1,
  clienteNome: 'Carlos Mendes',
  clienteTelefone: '(11) 98888-1234',
  veiculo: { marca: 'BMW', modelo: '320i', ano: 2023, cor: 'Preto', placa: 'BRA2E19' },
  itens: [
    { servicoId: 'a', nome: 'PPF Frontal', valor: 3900, detalhe: 'Capô, para-choque, faróis e retrovisores' },
    { servicoId: 'b', nome: 'Insulfilm', valor: 650, detalhe: 'Laterais e traseiro' },
  ],
  descontoTipo: 'valor', descontoValor: 250,
  prazoExecucao: '3 dias úteis', condicoesPagamento: 'Pix à vista\nCartão em até 10x',
  validadeDias: 7, dataCriacao: todayLocal(),
}

function Situacao({ o }: { o: OrcamentoNaLista }) {
  const s = STATUS_ORCAMENTO[o.efetivo]
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] font-bold whitespace-nowrap" style={{ color: s.cor }}>
      <span className="w-[7px] h-[7px] rounded-full" style={{ background: s.cor }} />
      {s.label}
      {o.efetivo === 'pendente' && (
        <span className="font-semibold text-gray-500">· {o.dias === 0 ? 'vence hoje' : `${o.dias} ${o.dias === 1 ? 'dia' : 'dias'}`}</span>
      )}
      {o.efetivo === 'aprovado' && o.osNumero && <span className="font-semibold text-gray-500">· OS {o.osNumero}</span>}
    </span>
  )
}

const resumoServicos = (o: OrcamentoNaLista) =>
  o.itens.length === 0 ? '—' : o.itens.length === 1 ? o.itens[0].nome : `${o.itens[0].nome} +${o.itens.length - 1}`

export function Orcamentos() {
  const tela = useOrcamentos()
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const {
    carregando, lista, contagem, filtro, setFiltro, busca, setBusca, valorAguardando, taxaAprovacao,
    editor, editorAberto, editando, abrirNovo, fecharEditor, salvar, salvando,
    setAbertoId, loja, cor, cartaoDe,
  } = tela

  const vazio = !carregando && contagem.todos === 0
  const subtitulo = [
    contagem.pendente > 0
      ? `${contagem.pendente} aguardando resposta · ${reaisCurto(valorAguardando)}`
      : `${contagem.todos} ${contagem.todos === 1 ? 'orçamento' : 'orçamentos'}`,
    taxaAprovacao !== null && !isMobile ? `${taxaAprovacao}% aprovados` : '',
  ].filter(Boolean).join(' · ')

  const tituloEditor = editando ? `Editar orçamento nº ${numeroOrcamento(editando.numero)}` : 'Novo orçamento'

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-ui-text">Orçamentos</h1>
          {!vazio && <p className="text-gray-500 text-xs mt-0.5 truncate">{subtitulo}</p>}
        </div>
        <button
          onClick={abrirNovo}
          className="h-10 px-3.5 md:px-4 rounded-xl text-[14px] font-bold text-white flex items-center gap-1.5 shrink-0 shadow-sm"
          style={{ background: 'var(--wrap-accent)' }}
        >
          <Plus size={17} strokeWidth={2.4} /> {isMobile ? 'Novo' : 'Novo orçamento'}
        </button>
      </div>

      <AbasOS />

      {/* Sem logo: o orçamento sai com as iniciais da loja */}
      {!loja.logo && !carregando && (
        <button
          onClick={() => navigate('/configuracoes')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left bg-surface-700 border-ui-border"
        >
          <span className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgb(var(--wrap-accent-rgb) / 0.12)', color: 'var(--wrap-accent)' }}>
            <ImagePlus size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold text-ui-text">Coloque a logo da sua loja</span>
            <span className="block text-[12.5px] text-gray-500">Ela sai no topo de todo orçamento. É em Configurações.</span>
          </span>
        </button>
      )}

      {vazio ? (
        /* ── Tela vazia: exemplo do documento com a cara da loja ── */
        <Card>
          <div className="grid md:grid-cols-[minmax(0,1fr)_340px] gap-6 items-center p-1 md:p-4">
            <div className="order-2 md:order-1 max-w-[420px]">
              <h2 className="text-[20px] md:text-[24px] font-extrabold text-ui-text leading-tight">
                Orçamento bonito, com a logo da sua loja, direto no WhatsApp do cliente.
              </h2>
              <p className="mt-2 text-[14px] text-gray-500">
                Escolha os serviços, ponha o valor e mande o PDF. Quando o cliente aprovar, ele vira OS com um toque.
              </p>
              <button
                onClick={abrirNovo}
                className="mt-5 h-12 px-5 rounded-xl text-[15px] font-bold text-white inline-flex items-center gap-2"
                style={{ background: 'var(--wrap-accent)' }}
              >
                <FileText size={18} /> Fazer o primeiro orçamento
              </button>
            </div>
            <div className="order-1 md:order-2 max-w-[260px] md:max-w-[340px] mx-auto w-full md:rotate-[1.5deg]">
              <DocumentoEscalado orcamento={EXEMPLO} loja={loja} cor={cor} cartao={cartaoDe(4300)} />
              <p className="mt-2 text-center text-[11px] text-gray-500">Exemplo</p>
            </div>
          </div>
        </Card>
      ) : (
        <>
          {/* Filtros e busca */}
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 no-scrollbar">
              {FILTROS.filter(f => f.id !== 'vencido' || contagem.vencido > 0).map(f => {
                const ativo = filtro === f.id
                return (
                  <button
                    key={f.id}
                    onClick={() => setFiltro(f.id)}
                    className={`h-9 px-3.5 rounded-full text-[13px] font-bold whitespace-nowrap border transition-colors ${
                      ativo ? 'text-white border-transparent' : 'bg-surface-700 text-ui-text border-ui-border'
                    }`}
                    style={ativo ? { background: 'var(--wrap-accent)' } : undefined}
                  >
                    {f.label} <span className={ativo ? 'text-white/80' : 'text-gray-500'}>{contagem[f.id]}</span>
                  </button>
                )
              })}
            </div>
            <div className="relative md:ml-auto md:w-72">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={busca}
                onChange={e => setBusca(e.target.value)}
                placeholder="Buscar cliente, nº, carro ou serviço"
                className="w-full bg-surface-700 border border-ui-border rounded-xl pl-8 pr-8 py-2 text-sm text-ui-text placeholder-gray-500 focus:border-accent/50 outline-none"
              />
              {busca && (
                <button onClick={() => setBusca('')} aria-label="Limpar busca" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-500">
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Lista */}
          {carregando ? (
            <p className="py-10 text-center text-sm text-gray-500">Carregando orçamentos…</p>
          ) : lista.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">Nenhum orçamento aqui.</p>
          ) : isMobile ? (
            <div className="space-y-2">
              {lista.map(o => (
                <button
                  key={o.id}
                  onClick={() => setAbertoId(o.id)}
                  className="w-full text-left bg-surface-700 border border-ui-border rounded-2xl px-4 py-3 active:scale-[0.99] transition-transform"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[15px] font-extrabold text-ui-text truncate">{o.clienteNome}</p>
                    <p className="text-[15px] font-extrabold text-ui-text tabular-nums whitespace-nowrap">{reaisCurto(o.valorTotal)}</p>
                  </div>
                  <p className="text-[13px] text-gray-500 truncate mt-0.5">
                    {[descricaoVeiculo(o.veiculo), resumoServicos(o)].filter(Boolean).join(' · ')}
                  </p>
                  <div className="flex items-center justify-between gap-3 mt-2">
                    <span className="text-[12px] font-semibold text-gray-500 tabular-nums">Nº {numeroOrcamento(o.numero)} · {dataBR(o.dataCriacao).slice(0, 5)}</span>
                    <Situacao o={o} />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <Card padding={false}>
              <table className="w-full">
                <thead>
                  <tr className="border-b border-ui-border">
                    {['Nº', 'Cliente', 'Serviços', 'Emitido', 'Situação', 'Total'].map(h => (
                      <th key={h} className={`py-2.5 px-4 text-[10px] font-semibold text-gray-600 uppercase tracking-wider ${h === 'Total' ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ui-border">
                  {lista.map(o => (
                    <tr key={o.id} onClick={() => setAbertoId(o.id)} className="cursor-pointer hover:bg-[var(--wrap-surface2)] transition-colors">
                      <td className="py-3.5 px-4 text-[13px] font-bold text-gray-500 tabular-nums">{numeroOrcamento(o.numero)}</td>
                      <td className="py-3.5 px-4">
                        <p className="text-sm font-semibold text-ui-text">{o.clienteNome}</p>
                        {descricaoVeiculo(o.veiculo) && <p className="text-[12px] text-gray-500">{descricaoVeiculo(o.veiculo)}</p>}
                      </td>
                      <td className="py-3.5 px-4 text-[13px] text-ui-text">{resumoServicos(o)}</td>
                      <td className="py-3.5 px-4 text-[13px] text-gray-500 tabular-nums">{dataBR(o.dataCriacao)}</td>
                      <td className="py-3.5 px-4"><Situacao o={o} /></td>
                      <td className="py-3.5 px-4 text-right text-sm font-bold text-ui-text tabular-nums">{reaisCurto(o.valorTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      <OrcamentoEditor
        aberta={!!editorAberto}
        titulo={tituloEditor}
        editor={editor}
        loja={loja}
        cor={cor}
        cartaoDe={cartaoDe}
        salvando={salvando}
        onFechar={fecharEditor}
        onSalvar={salvar}
      />

      {!editorAberto && <OrcamentoAberto tela={tela} />}
    </div>
  )
}
