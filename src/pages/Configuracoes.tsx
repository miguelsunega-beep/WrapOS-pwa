import { useEffect, useState, type ElementType, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  AlertTriangle, Check, ChevronDown, ClipboardCheck, CreditCard, ImagePlus, Moon, Palette, Pencil, Percent, Plus, Store, Tag, Target, Trash2, UserRound,
} from 'lucide-react'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import { Chave } from '../components/CampoRecebimento'
import { CartaoMaquininha } from '../components/CartaoMaquininha'
import { CartaoSeuNome } from '../components/CartaoSeuNome'
import { CartaoPainelLojas } from '../components/CartaoPainelLojas'
import { CartaoChecklist } from '../components/CartaoChecklist'
import { useConfigChecklist } from '../hooks/useChecklist'
import { useConfiguracoes, type ServicoPreco } from '../hooks/useConfiguracoes'
import { lerValor, reaisCurto as reais } from '../lib/dinheiro'
import { useIsMobile } from '../hooks/useBreakpoint'
import { usePerfil } from '../context/PerfilContext'
import { maquininhaConfigurada, formatarPercentual } from '../lib/maquininha'
import type { Servico } from '../types'

const paraCampo = (v?: number) => (v === undefined || v === null ? '' : String(v).replace('.', ','))

const inputCls = 'mt-1 w-full h-11 bg-surface-700 border border-ui-border rounded-[11px] px-3 text-[15px] text-ui-text placeholder-gray-600 focus:border-accent focus:outline-none transition-colors'
const labelCls = 'text-[13px] text-gray-500 font-semibold'

/** Preço direto na lista: digita e sai do campo (ou Enter), já está salvo. */
function LinhaPreco({ item, onPreco, onEditar, onExcluir }: {
  item: ServicoPreco; onPreco: (v: number | null) => void; onEditar: () => void; onExcluir: () => void
}) {
  const { servico: s, costume } = item
  const [texto, setTexto] = useState(paraCampo(s.preco))
  const [salvo, setSalvo] = useState(false)
  useEffect(() => { setTexto(paraCampo(s.preco)) }, [s.preco])
  useEffect(() => { if (salvo) { const t = setTimeout(() => setSalvo(false), 1600); return () => clearTimeout(t) } }, [salvo])

  const gravar = (t: string) => {
    const v = lerValor(t)
    if ((v ?? undefined) === (s.preco ?? undefined)) { setTexto(paraCampo(s.preco)); return }
    onPreco(v)
    setSalvo(true)
  }

  return (
    <div className="flex items-center gap-2 py-2 min-h-[60px]">
      <div className="flex-1 min-w-0">
        <button onClick={onEditar} className="block max-w-full py-1.5 -my-1 text-left text-[15px] font-bold text-ui-text truncate md:hover:text-accent" title="Editar serviço">{s.nome}</button>
        {costume
          ? <button onClick={() => { setTexto(paraCampo(costume)); gravar(paraCampo(costume)) }} aria-label={`Usar ${reais(costume)}, o preço de sempre, em ${s.nome}`} className="mt-0.5 min-h-[36px] px-2.5 rounded-[9px] bg-accent/10 text-[13px] font-bold text-accent">De sempre: {reais(costume)}</button>
          : <span className="block text-[13px] text-gray-500">{s.preco ? '' : 'sem preço'}{s.tempEstimado ? `${s.preco ? '' : ' · '}${paraCampo(s.tempEstimado)} h` : ''}</span>}
      </div>
      <label className="relative w-[112px] shrink-0">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[14px] font-bold text-gray-500 pointer-events-none">
          {salvo ? <Check size={16} strokeWidth={3} className="text-emerald-400" aria-label="Salvo" /> : 'R$'}
        </span>
        <input
          type="text" inputMode="decimal" autoComplete="off" placeholder="0" aria-label={`Preço de ${s.nome}`}
          value={texto}
          onChange={e => setTexto(e.target.value.replace(/[^\d.,]/g, ''))}
          onFocus={e => e.target.select()}
          onBlur={() => gravar(texto)}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}
          className="w-full h-11 rounded-[11px] border border-ui-border bg-surface-700 pl-9 pr-2.5 text-right text-[15px] font-bold text-ui-text placeholder-gray-600 focus:border-accent outline-none"
        />
      </label>
      <button onClick={onEditar} aria-label={`Editar ${s.nome}`} className="max-md:hidden w-9 h-9 rounded-lg flex items-center justify-center text-gray-500 hover:text-ui-text hover:bg-surface-600"><Pencil size={15} /></button>
      <button onClick={onExcluir} aria-label={`Excluir ${s.nome}`} className="w-9 h-11 -mr-2 rounded-lg flex items-center justify-center text-gray-500 md:hover:text-red-400"><Trash2 size={16} /></button>
    </div>
  )
}

interface Secao { id: string; titulo: string; resumo: string; icone: ElementType; conteudo: ReactNode; atencao?: boolean; perigo?: boolean }

export function Configuracoes({ usuarioRole }: { usuarioRole: string }) {
  const {
    metaForm,    setMetaForm,   handleSalvarMeta,
    loja,        setLoja,       handleSalvarLoja,
    setCnpj, logo, enviandoLogo, enviarLogo, removerLogo,
    op,          setOp,         handleSalvarOp,
    temaEscuro, alternarTema,
    configuracoes, meta, servicos, tabela, setPreco, usarCostumeEmTodos,
    servForm,    setServForm,
    servEditId,
    prepararEditarServico,
    resetServico,
    salvarServico,
    deletarServicoById,
    isOwner,
    resetModalOpen,     abrirResetModal, cancelarReset,
    resetConfirmText,   setResetConfirmText,
    confirmarReset,
  } = useConfiguracoes(usuarioRole)
  const { usuario } = usePerfil()
  const checklist = useConfigChecklist()
  const isMobile = useIsMobile()

  const [servModalOpen, setServModalOpen] = useState(false)
  const [servDeletarId, setServDeletarId] = useState<string | null>(null)

  // Atalhos de outras telas: /configuracoes#meta, #maquininha, #servicos abrem direto na parte certa
  const location = useLocation()
  const [aberta, setAberta] = useState<string | null>(() => window.location.hash.slice(1) || null)
  useEffect(() => {
    const id = location.hash.slice(1)
    if (!id) return
    setAberta(id)
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 80)
    return () => clearTimeout(t)
  }, [location.hash])

  // Celular: fechar uma parte comprida lá de cima não pode deixar a que abriu fora da tela
  const abrirSecao = (id: string | null) => {
    setAberta(id)
    if (id) requestAnimationFrame(() => {
      const el = document.getElementById(id)
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' })
    })
  }

  const abrirEditarServico = (s: Servico) => {
    prepararEditarServico(s)
    setServModalOpen(true)
  }

  const handleSalvarServico = () => {
    if (!salvarServico()) return false
    setServModalOpen(false)
  }

  const handleDeletarServico = () => {
    if (!servDeletarId) return
    deletarServicoById(servDeletarId)
    setServDeletarId(null)
  }

  const semPreco   = servicos.filter(s => !s.preco).length
  const comCostume = tabela.filter(t => t.costume).length
  const taxas      = configuracoes.maquininha

  const secoes: Secao[] = [
    {
      id: 'nome', titulo: 'Seu nome', icone: UserRound, resumo: usuario.nome,
      conteudo: <CartaoSeuNome inputCls={inputCls} labelCls={labelCls} />,
    },
    {
      id: 'servicos', titulo: 'Serviços e preços', icone: Tag, atencao: semPreco > 0,
      resumo: servicos.length === 0 ? 'Nenhum serviço cadastrado' : semPreco > 0 ? `${servicos.length} serviços, ${semPreco} sem preço` : `${servicos.length} serviços`,
      conteudo: (
        <div>
          <p className="text-[13px] text-gray-500 mb-1">O preço daqui já aparece preenchido na entrada e no orçamento. Dá pra mudar na hora.</p>
          {comCostume > 1 && (
            <button onClick={usarCostumeEmTodos} className="my-2 min-h-[44px] px-4 rounded-[12px] bg-accent/10 text-accent text-[14px] font-bold">Preencher os {comCostume} com o preço de sempre</button>
          )}
          <div className="divide-y divide-ui-border">
            {tabela.map(t => (
              <LinhaPreco key={t.servico.id} item={t} onPreco={v => setPreco(t.servico.id, v)} onEditar={() => abrirEditarServico(t.servico)} onExcluir={() => setServDeletarId(t.servico.id)} />
            ))}
          </div>
          <button onClick={() => { resetServico(); setServModalOpen(true) }} className="mt-2 min-h-[44px] inline-flex items-center gap-1.5 text-[14px] font-bold text-accent"><Plus size={17} strokeWidth={2.4} /> Adicionar serviço</button>
        </div>
      ),
    },
    {
      id: 'maquininha', titulo: 'Maquininha de cartão', icone: CreditCard,
      resumo: taxas && maquininhaConfigurada(taxas) ? `Crédito ${formatarPercentual(taxas.creditoVista)}, ${taxas.repassar ? 'o cliente paga a taxa' : 'a loja paga a taxa'}` : 'Taxas não preenchidas',
      conteudo: (
        <>
          <p className="text-[13px] text-gray-500 mb-4">Copie as taxas do app da maquininha (já com a antecipação, se você recebe na hora). Ao receber no cartão, a taxa entra sozinha no Financeiro.</p>
          <CartaoMaquininha inputCls={inputCls} labelCls={labelCls} />
        </>
      ),
    },
    {
      id: 'meta', titulo: 'Meta do mês', icone: Target,
      resumo: meta.faturamento > 0 ? `${reais(meta.faturamento)} por mês` : 'Sem meta',
      conteudo: (
        <>
          <p className="text-[13px] text-gray-500 mb-3">Aparece no Início e em Equipe. Deixe em branco o que não quiser acompanhar.</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {([
              { label: 'Faturamento (R$)',  key: 'faturamento',   step: 100, placeholder: 'Ex: 60000' },
              { label: 'OS concluídas',      key: 'numeroOS',      step: 1,   placeholder: 'Ex: 25'    },
              { label: 'Ticket médio (R$)', key: 'ticketMedio',   step: 50,  placeholder: 'Ex: 2400'  },
              { label: 'Clientes novos',    key: 'novosClientes', step: 1,   placeholder: 'Ex: 10'    },
            ] as const).map(f => (
              <label key={f.key} className="block">
                <span className={labelCls}>{f.label}</span>
                <input
                  type="number" min={0} step={f.step} inputMode="decimal"
                  value={metaForm[f.key]}
                  onChange={e => setMetaForm(p => ({ ...p, [f.key]: e.target.value }))}
                  placeholder={f.placeholder}
                  className={inputCls}
                />
              </label>
            ))}
          </div>
          <Button onClick={handleSalvarMeta} className="mt-4 h-11 w-full md:w-auto">Salvar meta</Button>
        </>
      ),
    },
    {
      id: 'loja', titulo: 'Dados da loja', icone: Store,
      resumo: [configuracoes.nomeLoja, logo ? '' : 'sem logo'].filter(Boolean).join(', '),
      conteudo: (
        <>
          <p className="text-[13px] text-gray-500 mb-3">Logo, CNPJ e endereço saem no orçamento e na OS impressa.</p>
          {/* Logo: grava na hora que escolhe a imagem */}
          <div className="flex items-center gap-4 flex-wrap mb-4">
            <div className="w-[150px] h-[64px] rounded-lg border border-dashed border-ui-border bg-surface-700 flex items-center justify-center overflow-hidden shrink-0">
              {logo
                ? <img src={logo} alt="Logo da loja" className="max-w-full max-h-full object-contain p-1.5" />
                : <span className="text-[13px] text-gray-500 flex items-center gap-1.5"><ImagePlus size={15} /> Sem logo</span>}
            </div>
            <div className="flex items-center gap-2">
              <label className={`inline-flex items-center gap-1.5 px-4 h-11 rounded-[11px] text-[14px] font-semibold bg-surface-600 text-ui-text border border-ui-border cursor-pointer focus-within:ring-2 focus-within:ring-accent ${enviandoLogo ? 'opacity-50 pointer-events-none' : ''}`}>
                <ImagePlus size={15} /> {enviandoLogo ? 'Enviando...' : logo ? 'Trocar' : 'Escolher logo'}
                <input
                  type="file" accept="image/png,image/jpeg,image/webp" className="sr-only"
                  onChange={e => { enviarLogo(e.target.files?.[0]); e.target.value = '' }}
                />
              </label>
              {logo && <button onClick={removerLogo} className="px-3 h-11 rounded-[11px] text-[14px] font-semibold text-red-400">Remover</button>}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {([
              { label: 'Nome da loja', key: 'nomeLoja', tipo: 'text',  ph: '' },
              { label: 'Telefone',     key: 'telefone', tipo: 'tel',   ph: '(11) 99999-0000' },
              { label: 'CNPJ',         key: 'cnpj',     tipo: 'text',  ph: '00.000.000/0000-00' },
              { label: 'Endereço',     key: 'endereco', tipo: 'text',  ph: 'Rua, número e bairro' },
              { label: 'Cidade',       key: 'cidade',   tipo: 'text',  ph: '' },
              { label: 'E-mail',       key: 'email',    tipo: 'email', ph: '' },
            ] as const).map(f => (
              <label key={f.key} className="block">
                <span className={labelCls}>{f.label}</span>
                <input
                  type={f.tipo} inputMode={f.key === 'cnpj' ? 'numeric' : undefined} placeholder={f.ph}
                  value={loja[f.key]}
                  onChange={e => (f.key === 'cnpj' ? setCnpj(e.target.value) : setLoja(p => ({ ...p, [f.key]: e.target.value })))}
                  className={inputCls}
                />
              </label>
            ))}
          </div>
          <Button onClick={handleSalvarLoja} className="mt-4 h-11 w-full md:w-auto">Salvar dados</Button>
        </>
      ),
    },
    {
      id: 'checklist', titulo: 'Checklist de entrada', icone: ClipboardCheck,
      resumo: checklist.usar ? 'Opcional, na OS ou no papel' : 'Desligado',
      conteudo: <CartaoChecklist inputCls={inputCls} />,
    },
    {
      id: 'comissao', titulo: 'Comissão', icone: Percent,
      resumo: configuracoes.comissaoPadrao > 0 ? `${paraCampo(configuracoes.comissaoPadrao)}% por serviço` : 'Sem comissão',
      conteudo: (
        <div className="flex flex-col md:flex-row md:items-end gap-3">
          <label className="block md:w-52">
            <span className={labelCls}>Comissão padrão (%)</span>
            <input type="number" min={0} max={100} step={0.5} inputMode="decimal" value={op.comissaoPadrao} onChange={e => setOp(p => ({ ...p, comissaoPadrao: e.target.value }))} className={inputCls} />
          </label>
          <Button onClick={handleSalvarOp} className="h-11">Salvar comissão</Button>
        </div>
      ),
    },
    {
      id: 'aparencia', titulo: 'Aparência', icone: Palette, resumo: temaEscuro ? 'Tema escuro' : 'Tema claro',
      conteudo: (
        <div className="space-y-4">
          <label className="flex items-center justify-between gap-4 min-h-[44px] max-w-md cursor-pointer">
            <span className="flex items-center gap-2.5 text-[15px] font-semibold text-ui-text"><Moon size={17} className="text-gray-500" /> Tema escuro</span>
            <Chave ligada={temaEscuro} onChange={alternarTema} />
          </label>
          <div className="flex items-end gap-3">
            <label className="block">
              <span className={labelCls}>Cor do sistema</span>
              <input type="color" value={op.corPrimaria} onChange={e => setOp(p => ({ ...p, corPrimaria: e.target.value }))} className="mt-1 block w-16 h-11 rounded-[11px] border border-ui-border cursor-pointer bg-transparent p-1" />
            </label>
            <Button onClick={handleSalvarOp} className="h-11">Salvar cor</Button>
          </div>
        </div>
      ),
    },
    ...(isOwner ? [{
      id: 'apagar', titulo: 'Apagar dados', icone: AlertTriangle, perigo: true, resumo: 'Zerar a loja pra começar do zero',
      conteudo: (
        <>
          <p className="text-[14px] text-gray-500 mb-4 max-w-xl">
            Apaga clientes, carros, OS, produtos, lançamentos, agendamentos, instaladores, garantias, serviços e meta desta loja.
            Seu login e os dados da loja continuam. Não dá pra desfazer.
          </p>
          <Button variant="danger" onClick={abrirResetModal} className="h-11"><Trash2 size={15} /> Resetar dados de teste</Button>
        </>
      ),
    }] : []),
  ]

  // Computador: sempre uma aberta. Celular: começa fechado, só a lista.
  const ativa = secoes.find(s => s.id === aberta) ?? (isMobile ? undefined : secoes.find(s => s.id === 'servicos'))

  const icone = (s: Secao, size = 19) => {
    const Icone = s.icone
    return <Icone size={size} className={`shrink-0 ${s.perigo ? 'text-red-400' : 'text-gray-500'}`} />
  }

  return (
    <div className="p-4 md:p-6 space-y-4 md:space-y-5">
      <h1 className="text-[22px] md:text-xl font-extrabold text-ui-text">Configurações</h1>
      <CartaoPainelLojas />

      {isMobile ? (
        <div className="rounded-[14px] border border-ui-border bg-surface-800 divide-y divide-ui-border overflow-hidden">
          {secoes.map(s => {
            const on = ativa?.id === s.id
            return (
              <section key={s.id} id={s.id} className="scroll-mt-4">
                <button onClick={() => abrirSecao(on ? null : s.id)} aria-expanded={on} className="w-full min-h-[64px] px-3.5 py-2.5 flex items-center gap-3 text-left active:bg-surface-600">
                  {icone(s)}
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[15px] font-bold ${s.perigo ? 'text-red-400' : 'text-ui-text'}`}>{s.titulo}</span>
                    <span className={`block text-[13px] truncate ${s.atencao ? 'font-semibold text-amber-400' : 'text-gray-500'}`}>{s.resumo}</span>
                  </span>
                  <ChevronDown size={18} className={`text-gray-500 shrink-0 transition-transform ${on ? 'rotate-180' : ''}`} />
                </button>
                {on && <div className="px-3.5 pb-5 pt-1">{s.conteudo}</div>}
              </section>
            )
          })}
        </div>
      ) : (
        <div className="grid grid-cols-[270px_minmax(0,1fr)] gap-5 items-start">
          <nav aria-label="Partes das configurações" className="rounded-[14px] border border-ui-border bg-surface-800 p-1.5 space-y-0.5">
            {secoes.map(s => {
              const on = ativa?.id === s.id
              return (
                <button key={s.id} onClick={() => setAberta(s.id)} aria-current={on ? 'true' : undefined} className={`w-full px-3 py-2.5 rounded-[10px] flex items-center gap-3 text-left transition-colors ${on ? 'bg-accent/10' : 'hover:bg-surface-600'}`}>
                  {icone(s, 17)}
                  <span className="flex-1 min-w-0">
                    <span className={`block text-[14px] font-bold ${s.perigo ? 'text-red-400' : on ? 'text-accent' : 'text-ui-text'}`}>{s.titulo}</span>
                    <span className={`block text-[12px] truncate ${s.atencao ? 'font-semibold text-amber-400' : 'text-gray-500'}`}>{s.resumo}</span>
                  </span>
                </button>
              )
            })}
          </nav>
          {ativa && (
            <section id={ativa.id} className="rounded-[14px] border border-ui-border bg-surface-800 p-6 max-w-[760px]">
              <h2 className={`text-[17px] font-extrabold mb-3 ${ativa.perigo ? 'text-red-400' : 'text-ui-text'}`}>{ativa.titulo}</h2>
              {ativa.conteudo}
            </section>
          )}
        </div>
      )}

      {/* Modal Serviço */}
      <Modal
        isOpen={servModalOpen}
        onClose={() => { setServModalOpen(false); resetServico() }}
        title={servEditId ? 'Editar Serviço' : 'Novo Serviço'}
        size="sm"
      >
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Nome do Serviço <span className="text-accent">*</span></label>
            <input
              value={servForm.nome}
              onChange={e => setServForm(p => ({ ...p, nome: e.target.value }))}
              placeholder="Ex: PPF Full Body"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Preço (R$)</label>
              <input
                type="number"
                min={0}
                step={10}
                value={servForm.preco}
                onChange={e => setServForm(p => ({ ...p, preco: e.target.value }))}
                placeholder="0"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Tempo Estimado (horas)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={servForm.tempEstimado}
                onChange={e => setServForm(p => ({ ...p, tempEstimado: e.target.value }))}
                placeholder="0"
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1 border-t border-ui-border">
            <Button variant="secondary" onClick={() => { setServModalOpen(false); resetServico() }}>Cancelar</Button>
            <ActionButton onClick={handleSalvarServico}>{servEditId ? 'Salvar' : 'Adicionar Serviço'}</ActionButton>
          </div>
        </div>
      </Modal>

      {/* Modal Excluir Serviço */}
      <Modal isOpen={!!servDeletarId} onClose={() => setServDeletarId(null)} title="Excluir Serviço" size="sm">
        <p className="text-sm text-gray-400 mb-5">Tem certeza que deseja excluir este serviço? Esta ação não pode ser desfeita.</p>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setServDeletarId(null)}>Cancelar</Button>
          <Button variant="danger" onClick={handleDeletarServico}><Trash2 size={14} /> Excluir</Button>
        </div>
      </Modal>

      {/* Modal Resetar Dados de Teste */}
      <Modal isOpen={resetModalOpen} onClose={cancelarReset} title="Resetar Dados de Teste" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-gray-400">
            Isso vai apagar permanentemente clientes, veículos, ordens de serviço, produtos, lançamentos financeiros,
            agendamentos, instaladores, garantias, serviços e meta desta loja. Seu login e os dados da loja não são
            afetados. Esta ação não pode ser desfeita.
          </p>
          <div>
            <label className={labelCls}>Digite APAGAR para confirmar</label>
            <input
              type="text"
              value={resetConfirmText}
              onChange={e => setResetConfirmText(e.target.value)}
              placeholder="APAGAR"
              className={inputCls}
              autoComplete="off"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={cancelarReset}>Cancelar</Button>
            <ActionButton variant="danger" disabled={resetConfirmText !== 'APAGAR'} onClick={confirmarReset}>
              <Trash2 size={14} /> Apagar dados de teste
            </ActionButton>
          </div>
        </div>
      </Modal>
    </div>
  )
}
