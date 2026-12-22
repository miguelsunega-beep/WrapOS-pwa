import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { useTheme } from '../context/ThemeContext'
import { corDaLoja } from '../utils/colors'
import { precosSugeridos, servicosPorUso } from '../lib/sugestoes'
import { resetarDadosTeste } from '../utils/resetDadosTeste'
import { reduzirImagem, mascaraCnpj } from '../utils/imagem'
import type { Servico } from '../types'

const blankServico = () => ({ nome: '', preco: '', tempEstimado: '' })

interface LojaForm    { nomeLoja: string; cidade: string; telefone: string; email: string; cnpj: string; endereco: string }
interface MetaForm    { faturamento: string; numeroOS: string; ticketMedio: string; novosClientes: string }
interface OpForm      { comissaoPadrao: string; corPrimaria: string }
interface ServicoForm { nome: string; preco: string; tempEstimado: string }

/** Serviço na lista de preços. */
export interface ServicoPreco {
  servico: Servico
  /** Sem preço na tabela, mas já cobrado antes: o valor mais comum. */
  costume?: number
}

export function useConfiguracoes(role: string) {
  const {
    configuracoes, atualizarConfiguracoes,
    servicos, ordens, adicionarServico, editarServico, deletarServico,
    meta, atualizarMeta,
  } = useApp()
  const { theme, toggleTheme } = useTheme()

  // ── Loja form ──────────────────────────────────────────────────
  const [loja, setLoja] = useState<LojaForm>({
    nomeLoja:  configuracoes.nomeLoja,
    cidade:    configuracoes.cidade,
    telefone:  configuracoes.telefone,
    email:     configuracoes.email,
    cnpj:      configuracoes.cnpj ?? '',
    endereco:  configuracoes.endereco ?? '',
  })

  // ── Operacional form ───────────────────────────────────────────
  const [op, setOp] = useState<OpForm>({
    comissaoPadrao: String(configuracoes.comissaoPadrao),
    corPrimaria:    corDaLoja(configuracoes.corPrimaria),
  })

  // `configuracoes` chega assíncrono do Supabase — no mount desta página ele
  // ainda pode estar no valor padrão (fetch em voo). Os useState acima só
  // capturam esse valor uma vez; sem isso os forms ficam presos no padrão
  // pra sempre quando a página monta antes do fetch resolver (refresh direto
  // em /configuracoes, ou navegação rápida logo após o login).
  useEffect(() => {
    setLoja({
      nomeLoja: configuracoes.nomeLoja,
      cidade:   configuracoes.cidade,
      telefone: configuracoes.telefone,
      email:    configuracoes.email,
      cnpj:     configuracoes.cnpj ?? '',
      endereco: configuracoes.endereco ?? '',
    })
  }, [configuracoes.nomeLoja, configuracoes.cidade, configuracoes.telefone, configuracoes.email, configuracoes.cnpj, configuracoes.endereco])

  useEffect(() => {
    setOp({
      comissaoPadrao: String(configuracoes.comissaoPadrao),
      corPrimaria:    corDaLoja(configuracoes.corPrimaria),
    })
  }, [configuracoes.comissaoPadrao, configuracoes.corPrimaria])

  // ── Meta do mês (mesma linha de `metas` que Equipe edita) ───────
  const metaParaForm = (): MetaForm => ({
    faturamento:   meta.faturamento   ? String(meta.faturamento)   : '',
    numeroOS:      meta.numeroOS      ? String(meta.numeroOS)      : '',
    ticketMedio:   meta.ticketMedio   ? String(meta.ticketMedio)   : '',
    novosClientes: meta.novosClientes ? String(meta.novosClientes) : '',
  })
  const [metaForm, setMetaForm] = useState<MetaForm>(metaParaForm)
  // `meta` chega assíncrono do Supabase — mesmo motivo do efeito dos forms acima.
  useEffect(() => {
    setMetaForm(metaParaForm())
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta.faturamento, meta.numeroOS, meta.ticketMedio, meta.novosClientes])

  const handleSalvarMeta = () => {
    atualizarMeta({
      faturamento:   Math.max(0, parseFloat(metaForm.faturamento)   || 0),
      numeroOS:      Math.max(0, parseInt(metaForm.numeroOS)         || 0),
      ticketMedio:   Math.max(0, parseFloat(metaForm.ticketMedio)    || 0),
      novosClientes: Math.max(0, parseInt(metaForm.novosClientes)    || 0),
    })
    toast.success('Meta do mês salva', { duration: 2500 })
  }

  // ── Save handlers ──────────────────────────────────────────────
  const handleSalvarLoja = () => {
    atualizarConfiguracoes({
      nomeLoja:  loja.nomeLoja.trim(),
      cidade:    loja.cidade.trim(),
      telefone:  loja.telefone.trim(),
      email:     loja.email.trim(),
      cnpj:      loja.cnpj.trim(),
      endereco:  loja.endereco.trim(),
    })
    toast.success('Dados da loja salvos', { duration: 2500 })
  }

  const setCnpj = (valor: string) => setLoja(p => ({ ...p, cnpj: mascaraCnpj(valor) }))

  // ── Logo (sai na OS impressa) — grava na hora, sem depender do "Salvar" ──
  const logo = configuracoes.logo || ''
  const [enviandoLogo, setEnviandoLogo] = useState(false)
  const enviarLogo = async (file: File | undefined) => {
    if (!file) return
    setEnviandoLogo(true)
    try {
      const dataUrl = await reduzirImagem(file)
      atualizarConfiguracoes({ logo: dataUrl })
      toast.success('Logo salvo! Ele sai no cabeçalho da OS impressa.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível usar essa imagem.')
    } finally {
      setEnviandoLogo(false)
    }
  }
  const removerLogo = () => {
    atualizarConfiguracoes({ logo: '' })
    toast.success('Logo removido.')
  }

  const handleSalvarOp = () => {
    atualizarConfiguracoes({
      numeroBoxes:    configuracoes.numeroBoxes ?? 1,
      comissaoPadrao: Math.max(0, Math.min(100, parseFloat(op.comissaoPadrao) || 0)),
      corPrimaria:    op.corPrimaria,
    })
    toast.success('Salvo!', { duration: 2500 })
  }

  // ── Serviço state ──────────────────────────────────────────────
  const [servForm,   setServForm]   = useState<ServicoForm>(blankServico)
  const [servEditId, setServEditId] = useState<string | null>(null)

  /** Do mais feito pro menos feito; sem preço na tabela, sugere o que a loja mais cobra. */
  const tabela = useMemo((): ServicoPreco[] => servicosPorUso(ordens, servicos).map(servico => ({
    servico,
    costume: servico.preco ? undefined : precosSugeridos(ordens, servico).find(p => p.origem === 'costume')?.valor,
  })), [ordens, servicos])

  const setPreco = (id: string, preco: number | null) => editarServico(id, { preco: preco ?? undefined })
  const usarCostumeEmTodos = () => {
    const semPreco = tabela.filter(t => t.costume)
    semPreco.forEach(t => editarServico(t.servico.id, { preco: t.costume }))
    toast.success(`${semPreco.length} ${semPreco.length === 1 ? 'preço preenchido' : 'preços preenchidos'}`, { duration: 2500 })
  }

  const prepararEditarServico = (s: Servico) => {
    setServEditId(s.id)
    setServForm({
      nome:         s.nome,
      preco:        s.preco !== undefined ? String(s.preco) : '',
      tempEstimado: s.tempEstimado !== undefined ? String(s.tempEstimado) : '',
    })
  }

  const resetServico = () => {
    setServEditId(null)
    setServForm(blankServico())
  }

  const salvarServico = (): boolean => {
    if (!servForm.nome.trim()) { toast.error('Nome é obrigatório.'); return false }
    const dados = {
      nome:         servForm.nome.trim(),
      preco:        servForm.preco.trim()        === '' ? undefined : Math.max(0, parseFloat(servForm.preco)        || 0),
      // A coluna é inteira: "1,5 h" era recusado pelo banco e o serviço sumia da lista
      tempEstimado: servForm.tempEstimado.trim() === '' ? undefined : Math.max(0, Math.round(parseFloat(servForm.tempEstimado) || 0)),
    }
    if (servEditId) {
      editarServico(servEditId, dados)
      toast.success('Serviço atualizado!')
    } else {
      adicionarServico(dados)
      toast.success('Serviço adicionado!')
    }
    resetServico()
    return true
  }

  const deletarServicoById = (id: string) => {
    deletarServico(id)
    toast.success('Serviço excluído.')
  }

  // ── Zona de Perigo: resetar dados de teste (só o OWNER da loja) ─
  const isOwner = role === 'OWNER'
  const [resetModalOpen, setResetModalOpen] = useState(false)
  const [resetConfirmText, setResetConfirmText] = useState('')

  const abrirResetModal = () => {
    if (!isOwner) return
    setResetConfirmText('')
    setResetModalOpen(true)
  }

  const cancelarReset = () => {
    setResetModalOpen(false)
    setResetConfirmText('')
  }

  const confirmarReset = async () => {
    if (!isOwner) {
      toast.error('Apenas o proprietário da loja pode executar esta ação.')
      throw new Error('Ação restrita ao OWNER')
    }

    const lojaId = sessionStorage.getItem('wrapos_perfil_ativo')
    if (!lojaId) {
      toast.error('Não foi possível identificar a loja atual.')
      throw new Error('lojaId ausente')
    }

    try {
      await resetarDadosTeste(lojaId)
      toast.success('Dados de teste apagados com sucesso! Recarregando...')
      setResetModalOpen(false)
      setResetConfirmText('')
      setTimeout(() => window.location.reload(), 800)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao apagar os dados de teste.')
      throw err
    }
  }

  return {
    setCnpj, logo, enviandoLogo, enviarLogo, removerLogo,
    metaForm, setMetaForm, handleSalvarMeta,
    loja,        setLoja,       handleSalvarLoja,
    op,          setOp,         handleSalvarOp,
    temaEscuro: theme === 'dark', alternarTema: toggleTheme,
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
  }
}
