import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Settings, Store, Palette, Tag, Plus, Pencil, Trash2, AlertTriangle, Target, ImagePlus, Printer } from 'lucide-react'
import { Card } from '../components/Card'
import { Button } from '../components/Button'
import { ActionButton } from '../components/ActionButton'
import { Modal } from '../components/Modal'
import { CartaoMaquininha } from '../components/CartaoMaquininha'
import { CartaoSeuNome } from '../components/CartaoSeuNome'
import { useConfiguracoes } from '../hooks/useConfiguracoes'
import { fmt } from '../hooks/useOrdemServico'
import type { Servico } from '../types'

interface ConfiguracoesProps {
  usuarioRole: string
}

export function Configuracoes({ usuarioRole }: ConfiguracoesProps) {
  const {
    metaForm,    setMetaForm,   handleSalvarMeta,
    loja,        setLoja,       handleSalvarLoja,
    setCnpj, logo, enviandoLogo, enviarLogo, removerLogo,
    op,          setOp,         handleSalvarOp,
    toggles,
    servicos,
    servForm,    setServForm,
    servEditId,
    categorias,
    prepararEditarServico,
    resetServico,
    salvarServico,
    deletarServicoById,
    isOwner,
    resetModalOpen,     abrirResetModal, cancelarReset,
    resetConfirmText,   setResetConfirmText,
    confirmarReset,
  } = useConfiguracoes(usuarioRole)

  const [servModalOpen, setServModalOpen] = useState(false)

  // Início → "Configurar agora" abre direto na meta (/configuracoes#meta)
  const location = useLocation()
  const metaRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (location.hash === '#meta') metaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (location.hash === '#maquininha') document.getElementById('maquininha')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [location.hash])
  const [servDeletarId, setServDeletarId] = useState<string | null>(null)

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

  const inputCls = 'mt-1 w-full bg-surface-600 border border-ui-border rounded-lg px-3 py-2 text-sm text-ui-text focus:border-accent/50 focus:outline-none transition-colors'
  const labelCls = 'text-[11px] text-gray-600 font-medium uppercase tracking-wider'

  return (
    <div className="p-4 md:p-6 space-y-5">

      {/* Header */}
      <div className="flex items-center gap-2">
        <Settings size={20} className="text-accent" />
        <div>
          <h1 className="text-xl font-bold text-ui-text">Configurações</h1>
          <p className="text-gray-500 text-xs mt-0.5">Preferências e configurações do sistema</p>
        </div>
      </div>

      {/* Seu nome (de quem está logado) */}
      <CartaoSeuNome inputCls={inputCls} labelCls={labelCls} />

      {/* Dados da Loja */}
      <Card>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
            <Store size={15} className="text-accent" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ui-text">Dados da Loja</h2>
            <p className="text-[11px] text-gray-600">Nome, contato, CNPJ e endereço. CNPJ, endereço e logo saem na OS impressa.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Nome da Loja</label>
            <input
              type="text"
              value={loja.nomeLoja}
              onChange={e => setLoja(p => ({ ...p, nomeLoja: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Cidade</label>
            <input
              type="text"
              value={loja.cidade}
              onChange={e => setLoja(p => ({ ...p, cidade: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Telefone</label>
            <input
              type="text"
              value={loja.telefone}
              onChange={e => setLoja(p => ({ ...p, telefone: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>E-mail</label>
            <input
              type="email"
              value={loja.email}
              onChange={e => setLoja(p => ({ ...p, email: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>CNPJ</label>
            <input
              type="text"
              inputMode="numeric"
              value={loja.cnpj}
              onChange={e => setCnpj(e.target.value)}
              placeholder="00.000.000/0000-00"
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Endereço</label>
            <input
              type="text"
              value={loja.endereco}
              onChange={e => setLoja(p => ({ ...p, endereco: e.target.value }))}
              placeholder="Rua, número e bairro"
              className={inputCls}
            />
          </div>
        </div>

        {/* Logo: grava na hora que escolhe a imagem */}
        <div className="mt-4 pt-4 border-t border-ui-border flex items-center gap-4 flex-wrap">
          <div
            className="w-[150px] h-[64px] rounded-lg border border-dashed border-ui-border bg-surface-700 flex items-center justify-center overflow-hidden shrink-0"
          >
            {logo
              ? <img src={logo} alt="Logo da loja" className="max-w-full max-h-full object-contain p-1.5" />
              : <span className="text-[11px] text-gray-500 flex items-center gap-1.5"><ImagePlus size={14} /> Sem logo</span>}
          </div>
          <div className="flex-1 min-w-[180px]">
            <p className="text-sm font-medium text-ui-text flex items-center gap-1.5"><Printer size={13} className="text-gray-500" /> Logo da OS impressa</p>
            <p className="text-[11px] text-gray-500 mt-0.5">PNG ou JPG. A gente reduz o tamanho sozinho.</p>
            <div className="flex items-center gap-2 mt-2">
              <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-xs font-semibold bg-surface-600 hover:bg-surface-500 text-ui-text border border-ui-border cursor-pointer ${enviandoLogo ? 'opacity-50 pointer-events-none' : ''}`}>
                <ImagePlus size={13} /> {enviandoLogo ? 'Enviando...' : logo ? 'Trocar logo' : 'Escolher logo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={e => { enviarLogo(e.target.files?.[0]); e.target.value = '' }}
                />
              </label>
              {logo && (
                <button onClick={removerLogo} className="px-3 py-1.5 rounded-[10px] text-xs font-semibold text-red-400 hover:bg-red-500/10 transition-colors">
                  Remover
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button size="sm" onClick={handleSalvarLoja} className="w-full md:w-auto">Salvar Alterações</Button>
        </div>
      </Card>

      {/* Meta do mês */}
      <div ref={metaRef} id="meta" className="scroll-mt-20">
      <Card>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
            <Target size={15} className="text-accent" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ui-text">Meta do mês</h2>
            <p className="text-[11px] text-gray-600">Aparece no Início e em Equipe. Deixe em branco o que não quiser acompanhar.</p>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {([
            { label: 'Faturamento (R$)', key: 'faturamento',   step: 100, placeholder: 'Ex: 60000' },
            { label: 'Número de OS',     key: 'numeroOS',      step: 1,   placeholder: 'Ex: 25'    },
            { label: 'Ticket médio (R$)', key: 'ticketMedio',  step: 50,  placeholder: 'Ex: 2400'  },
            { label: 'Clientes novos',   key: 'novosClientes', step: 1,   placeholder: 'Ex: 10'    },
          ] as const).map(f => (
            <div key={f.key}>
              <label className={labelCls}>{f.label}</label>
              <input
                type="number"
                min={0}
                step={f.step}
                inputMode="decimal"
                value={metaForm[f.key]}
                onChange={e => setMetaForm(p => ({ ...p, [f.key]: e.target.value }))}
                placeholder={f.placeholder}
                className={inputCls}
              />
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button size="sm" onClick={handleSalvarMeta} className="w-full md:w-auto">Salvar meta</Button>
        </div>
      </Card>
      </div>

      {/* Maquininha de cartão (taxas) */}
      <CartaoMaquininha inputCls={inputCls} labelCls={labelCls} />

      {/* Operacional */}
      <Card>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 bg-blue-500/10 rounded-lg flex items-center justify-center shrink-0">
            <Settings size={15} className="text-blue-400" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ui-text">Operacional</h2>
            <p className="text-[11px] text-gray-600">Capacidade da loja e configurações de comissão</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Comissão Padrão (%)</label>
            <input
              type="number"
              min={0}
              max={100}
              step={0.5}
              value={op.comissaoPadrao}
              onChange={e => setOp(p => ({ ...p, comissaoPadrao: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelCls}>Cor Primária</label>
            <div className="flex items-center gap-3 mt-1">
              <input
                type="color"
                value={op.corPrimaria}
                onChange={e => setOp(p => ({ ...p, corPrimaria: e.target.value }))}
                className="w-10 h-9 rounded-lg border border-ui-border cursor-pointer bg-transparent p-0.5"
              />
              <span className="text-sm text-gray-400 font-mono">{op.corPrimaria}</span>
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button size="sm" onClick={handleSalvarOp} className="w-full sm:w-auto">Salvar</Button>
        </div>
      </Card>

      {/* Preferências */}
      <Card>
        <div className="flex items-center gap-2.5 mb-4">
          <div className="w-8 h-8 bg-accent/10 rounded-lg flex items-center justify-center shrink-0">
            <Palette size={15} className="text-accent" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-ui-text">Preferências</h2>
            <p className="text-[11px] text-gray-600">Aparência do sistema</p>
          </div>
        </div>
        <div className="space-y-3">
          {toggles.map(item => {
            const Icon = item.icon
            return (
              <div key={item.titulo} className="flex items-center justify-between py-2.5 border-b border-ui-border last:border-0">
                <div className="flex items-center gap-2.5">
                  <Icon size={14} className="text-gray-500" />
                  <p className={`text-sm transition-colors ${item.ativo ? 'text-ui-text font-medium' : 'text-gray-400'}`}>{item.titulo}</p>
                </div>
                <button
                  onClick={item.toggle}
                  className={`relative w-10 h-5 rounded-full transition-colors ${item.ativo ? 'bg-accent' : 'bg-surface-600 border border-ui-border'}`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${item.ativo ? 'translate-x-5' : 'translate-x-0'}`}
                  />
                </button>
              </div>
            )
          })}
        </div>
      </Card>

      {/* Serviços e Precificação */}
      <Card padding={false}>
        <div className="px-5 py-4 border-b border-ui-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-emerald-500/10 rounded-lg flex items-center justify-center shrink-0">
              <Tag size={15} className="text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ui-text">Serviços e Precificação</h2>
              <p className="text-[11px] text-gray-600">Catálogo de serviços com preços e tempos estimados</p>
            </div>
          </div>
          <Button size="sm" onClick={() => { resetServico(); setServModalOpen(true) }}>
            <Plus size={13} /> Adicionar
          </Button>
        </div>
        {servicos.length === 0 ? (
          <div className="px-5 py-8 text-center text-gray-600 text-sm">Nenhum serviço cadastrado.</div>
        ) : (
          <div>
            {Object.entries(categorias).map(([cat, list]) => (
              <div key={cat}>
                <div className="px-5 py-2 bg-surface-700/40 border-b border-ui-border">
                  <span className="text-[10px] font-bold text-gray-600 uppercase tracking-wider">{cat}</span>
                </div>
                {list.map(s => (
                  <div key={s.id} className="group px-5 py-3 flex items-center gap-3 hover:bg-surface-600/30 border-b border-ui-border last:border-0 transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-ui-text truncate">{s.nome}</p>
                      <p className="text-[11px] text-gray-600 mt-0.5">
                        {s.preco !== undefined ? fmt(s.preco) : 'Sem preço definido'}
                        {s.tempEstimado !== undefined ? ` · ${s.tempEstimado}h estimadas` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 md:opacity-0 md:group-hover:opacity-100 transition-opacity shrink-0">
                      <button onClick={() => abrirEditarServico(s)} className="p-1.5 rounded-lg hover:bg-surface-500 text-gray-500 hover:text-ui-text transition-colors">
                        <Pencil size={13} />
                      </button>
                      <button onClick={() => setServDeletarId(s.id)} className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-500 hover:text-red-400 transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Zona de Perigo — só visível ao OWNER da loja */}
      {isOwner && (
        <Card className="border-red-500/30">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="w-8 h-8 bg-red-500/10 rounded-lg flex items-center justify-center shrink-0">
              <AlertTriangle size={15} className="text-red-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-red-400">Zona de Perigo</h2>
              <p className="text-[11px] text-gray-600">Ações destrutivas — não afetam login, loja ou dados de conta</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-sm text-ui-text">Resetar dados de teste</p>
              <p className="text-[11px] text-gray-600 mt-0.5 max-w-md">
                Apaga clientes, veículos, ordens de serviço, produtos, lançamentos, agendamentos, instaladores,
                garantias, serviços e meta desta loja. Não afeta seu login nem os dados da loja em "Dados da Loja".
              </p>
            </div>
            <Button size="sm" variant="danger" onClick={abrirResetModal}>
              <Trash2 size={13} /> Resetar dados de teste
            </Button>
          </div>
        </Card>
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
                step={0.5}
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
