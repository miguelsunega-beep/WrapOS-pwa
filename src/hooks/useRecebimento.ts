import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { calcularRecebimento, maquininhaConfigurada, tipoDaForma, type RecebimentoCalculado } from '../lib/maquininha'

/** Formas que dá pra escolher na hora de receber (mesma lista de FORMAS_PAGAMENTO). */
const FORMAS = ['PIX', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito', 'Parcelado']

/**
 * Estado da hora de receber uma OS: forma, parcelas e se o cliente paga a
 * taxa. Calcula na hora o que a maquininha leva e o que cai na conta.
 * Loja sem maquininha configurada: `recebimento` sai undefined e tudo
 * funciona como antes (entra o valor da OS, nenhuma taxa).
 */
export function useRecebimento(valor: number) {
  const { configuracoes } = useApp()
  const taxas = configuracoes.maquininha
  const configurada = maquininhaConfigurada(taxas)

  const [forma, setFormaState] = useState('')
  const [parcelas, setParcelas] = useState(1)
  const [repassar, setRepassar] = useState(taxas?.repassar ?? false)

  /**
   * Ao abrir: começa da forma prevista na OS e da escolha padrão da loja.
   * OS sem forma prevista (entrada pelo check-in ou pela agenda, "A definir")
   * começa sem nada marcado: antes a lista mostrava "PIX" na tela e gravava em
   * branco no Financeiro.
   */
  const iniciar = (formaPrevista: string) => {
    setFormaState(FORMAS.includes(formaPrevista) ? formaPrevista : '')
    setParcelas(formaPrevista.toLowerCase().includes('parcelado') ? 2 : 1)
    setRepassar(taxas?.repassar ?? false)
  }

  const setForma = (f: string) => {
    setFormaState(f)
    if (tipoDaForma(f) !== 'credito') setParcelas(1)
    else if (f.toLowerCase().includes('parcelado') && parcelas < 2) setParcelas(2)
  }

  const calculado = calcularRecebimento(valor, forma, parcelas, taxas, repassar)
  const ehCartao = ['debito', 'credito'].includes(tipoDaForma(forma))
  const parcelasMax = Math.min(Math.max(taxas?.parcelasMax ?? 12, 1), 12)

  return {
    configurada,
    iniciar,
    forma, setForma,
    parcelas, setParcelas,
    repassar, setRepassar,
    ehCredito: tipoDaForma(forma) === 'credito',
    ehCartao,
    parcelasMax,
    calculado,
    /** O que vai pro concluirOS/registrarPagamentoOS (undefined = sem maquininha configurada). */
    recebimento: (configurada ? calculado : undefined) as RecebimentoCalculado | undefined,
  }
}
