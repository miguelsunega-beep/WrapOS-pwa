import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { gravacoesPendentes, supabase } from '../lib/supabase'
import { modeloDoCarro } from '../lib/carro'
import { linkConversa, msgCarroPronto } from '../lib/whatsapp'
import type { RecebimentoCalculado } from '../lib/maquininha'
import { reaisCurto as reais } from '../lib/dinheiro'
import type { MaterialUsado, OrdemServico } from '../types'

/** Tudo que se decide na hora de fechar a OS, numa janela só. */
export interface Fechamento {
  materiais?: MaterialUsado[]
  pago: boolean
  /** Forma escolhida (só quando pago). */
  forma?: string
  recebimento?: RecebimentoCalculado
  /** O carro já foi embora: sai do pátio junto com a conclusão. */
  entregar: boolean
}

const espera = (ms: number) => new Promise(r => setTimeout(r, ms))
const NOME_FORMA: Record<string, string> = { 'Cartão de Débito': 'no débito', 'Cartão de Crédito': 'no crédito', PIX: 'no PIX', Dinheiro: 'em dinheiro', Parcelado: 'parcelado' }

/**
 * A conclusão (concluir_os_atomica) grava `entregue = false`. Marcar a entrega
 * antes de ela terminar faria o carro voltar pro pátio se a conclusão chegasse
 * por último. Por isso a entrega só vai depois que o banco confirma a OS
 * concluída; se a conclusão falhar, a entrega não acontece.
 * `naoFoi`: nada mais está sendo gravado e a OS continua aberta no banco, ou seja,
 * ele recusou (o aviso de "concluído" sai da tela, fica só o de erro).
 */
async function conclusaoGravada(osId: string, naoFoi: () => void): Promise<boolean> {
  const lojaId = sessionStorage.getItem('wrapos_perfil_ativo') ?? ''
  let paradas = 0
  for (const ms of [120, 200, 350, 600, 1000, 2000, 4000, 8000]) {
    await espera(ms)
    const parada = gravacoesPendentes() === 0
    const { data } = await supabase.from('ordens_servico').select('status').eq('lojaId', lojaId).eq('id', osId).maybeSingle()
    if ((data as { status?: string } | null)?.status === 'concluido') return true
    // Duas conferidas seguidas: a primeira pode ter saído antes da gravação começar
    if (parada && ++paradas === 2) naoFoi()
  }
  return false
}

/** Concluir, receber e entregar em um toque, com o aviso certo de cada caso. */
export function useFinalizarOS() {
  const { veiculos, clientes, configuracoes, concluirOS, registrarPagamentoOS, entregarVeiculo, editarOS } = useApp()

  const modeloDe = (os: OrdemServico) => modeloDoCarro(veiculos.find(v => v.id === os.veiculoId))

  /** Botão "Avisar cliente" do aviso, quando o carro ficou pronto e ainda está na loja. */
  const avisarCliente = (os: OrdemServico) => {
    const cliente = clientes.find(c => c.id === os.clienteId)
    const link = cliente && linkConversa(cliente.telefone, msgCarroPronto(cliente.nome, modeloDe(os), configuracoes.nomeLoja))
    return link ? { label: 'Avisar cliente', onClick: () => { window.open(link, '_blank', 'noopener') } } : undefined
  }

  const finalizar = (os: OrdemServico, f: Fechamento) => {
    const materiais = (f.materiais ?? []).filter(m =>
      m.quantidade > 0 && (
        (m.origem === 'estoque' && m.produtoId) ||
        (m.origem === 'compra'  && m.nome?.trim() && (m.custo ?? 0) > 0) ||
        (m.origem === 'retalho' && m.nome?.trim())
      ))
    const { created } = concluirOS(
      os.id, materiais, f.pago, f.pago ? f.forma : undefined, f.pago ? f.recebimento : undefined,
    )

    const partes = [
      f.pago
        ? `${reais(f.recebimento?.valorCobrado ?? os.valorTotal)} ${NOME_FORMA[f.forma ?? ''] ?? ''}`.trim()
        : `${reais(os.valorTotal)} a receber`,
      created.includes('taxa_maquininha') ? `taxa de ${reais(f.recebimento?.taxa ?? 0)} lançada` : '',
      created.includes('despesa_material') ? 'material lançado' : '',
      f.entregar ? 'carro entregue' : '',
    ].filter(Boolean)
    const aviso = `fim-${os.id}`
    toast.success(`${modeloDe(os)} concluído`, {
      id: aviso,
      description: partes.join(' · '),
      action: f.entregar ? undefined : avisarCliente(os),
      duration: f.entregar ? 3000 : 6000,
    })

    void conclusaoGravada(os.id, () => toast.dismiss(aviso))
      .then(ok => { if (ok && f.entregar) entregarVeiculo(os.id) })
  }

  /** Carro pago que o cliente veio buscar: um toque, com desfazer no lugar da pergunta. */
  const entregar = (os: OrdemServico) => {
    entregarVeiculo(os.id)
    toast.success(`${modeloDe(os)} entregue`, {
      action: { label: 'Desfazer', onClick: () => editarOS(os.id, { entregue: false }) },
      duration: 6000,
    })
  }

  /** Carro pronto que faltava receber: registra o pagamento e entrega. */
  const receberEEntregar = (os: OrdemServico, forma: string, recebimento?: RecebimentoCalculado) => {
    registrarPagamentoOS(os.id, forma, recebimento)
    entregarVeiculo(os.id)
    toast.success(`${modeloDe(os)} entregue`, {
      description: `${reais(recebimento?.valorCobrado ?? os.valorTotal)} ${NOME_FORMA[forma] ?? ''}`.trim(),
      duration: 3000,
    })
  }

  return { finalizar, entregar, receberEEntregar, avisarCliente }
}
