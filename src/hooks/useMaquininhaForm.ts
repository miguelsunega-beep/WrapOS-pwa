import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import { PARCELAS, TAXAS_VAZIAS, calcularRecebimento, maquininhaConfigurada } from '../lib/maquininha'
import type { TaxasMaquininha } from '../types'

/** Taxas como texto (campos do formulário: aceitam "3,19" e "3.19"). */
interface FormTaxas {
  repassar: boolean
  pix: string
  debito: string
  creditoVista: string
  parcelado: Record<string, string>
  parcelasMax: number
}

const paraTexto = (v: number) => (v > 0 ? String(v).replace('.', ',') : '')
const paraNumero = (t: string) => {
  const n = parseFloat(t.replace(',', '.'))
  return Number.isFinite(n) && n > 0 && n < 100 ? Math.round(n * 100) / 100 : 0
}

function taxasParaForm(t?: TaxasMaquininha): FormTaxas {
  const base = t ?? TAXAS_VAZIAS
  return {
    repassar: base.repassar,
    pix: paraTexto(base.pix), debito: paraTexto(base.debito), creditoVista: paraTexto(base.creditoVista),
    parcelado: Object.fromEntries(PARCELAS.map(n => [String(n), paraTexto(base.parcelado[String(n)] ?? 0)])),
    parcelasMax: base.parcelasMax,
  }
}

function formParaTaxas(f: FormTaxas): TaxasMaquininha {
  const parcelado: Record<string, number> = {}
  PARCELAS.forEach(n => { const v = paraNumero(f.parcelado[String(n)] ?? ''); if (v > 0) parcelado[String(n)] = v })
  return {
    repassar: f.repassar,
    pix: paraNumero(f.pix), debito: paraNumero(f.debito), creditoVista: paraNumero(f.creditoVista),
    parcelado, parcelasMax: f.parcelasMax,
  }
}

/** Cartão "Maquininha" de Configurações: taxas da loja e se o cliente paga a taxa. */
export function useMaquininhaForm() {
  const { configuracoes, atualizarConfiguracoes } = useApp()
  const [form, setForm] = useState<FormTaxas>(() => taxasParaForm(configuracoes.maquininha))

  // Quando a configuração chega do banco (ou muda em outra aba), o formulário acompanha
  const salvo = JSON.stringify(configuracoes.maquininha ?? null)
  useEffect(() => { setForm(taxasParaForm(configuracoes.maquininha)) }, [salvo]) // eslint-disable-line react-hooks/exhaustive-deps

  const setCampo = (campo: 'pix' | 'debito' | 'creditoVista', valor: string) =>
    setForm(f => ({ ...f, [campo]: valor.replace(/[^0-9.,]/g, '').slice(0, 6) }))
  const setParcela = (n: number, valor: string) =>
    setForm(f => ({ ...f, parcelado: { ...f.parcelado, [String(n)]: valor.replace(/[^0-9.,]/g, '').slice(0, 6) } }))
  const setRepassar = (v: boolean) => setForm(f => ({ ...f, repassar: v }))
  const setParcelasMax = (n: number) => setForm(f => ({ ...f, parcelasMax: n }))

  const taxas = formParaTaxas(form)
  const alterado = JSON.stringify(taxas) !== JSON.stringify(configuracoes.maquininha ?? TAXAS_VAZIAS)
  const configurada = maquininhaConfigurada(taxas)

  /** Exemplo ao vivo: venda de R$ 1.000 no maior parcelamento preenchido. */
  const maiorParcela = [...PARCELAS].reverse().find(n => (taxas.parcelado[String(n)] ?? 0) > 0 && n <= taxas.parcelasMax)
  const exemplo = configurada
    ? calcularRecebimento(1000, maiorParcela ? 'Cartão de Crédito' : taxas.creditoVista > 0 ? 'Cartão de Crédito' : 'Cartão de Débito',
        maiorParcela ?? 1, taxas, taxas.repassar)
    : null

  const salvar = () => {
    atualizarConfiguracoes({ maquininha: taxas })
    toast.success(configurada ? 'Taxas da maquininha salvas!' : 'Taxas da maquininha apagadas.')
  }

  return {
    form, setCampo, setParcela, setRepassar, setParcelasMax,
    alterado, configurada, exemplo, salvar,
  }
}
