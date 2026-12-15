import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { baixarArquivo, compartilharArquivo, gerarPdfDoElemento, podeCompartilhar } from '../utils/pdfOrcamento'

/**
 * PDF do orçamento aberto. Começa a gerar assim que o orçamento abre (e de
 * novo se ele mudar), pra que o toque em "Enviar" já abra a folha de
 * compartilhar na hora — o Safari do iPhone não deixa esperar entre o toque
 * e o compartilhamento.
 *
 * `chave` muda quando qualquer coisa do documento muda; `nomeArquivo` é o
 * nome que o cliente vê no WhatsApp.
 */
export function usePdfOrcamento(chave: string | null, nomeArquivo: string, titulo: string) {
  const folhaRef = useRef<HTMLDivElement>(null)
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [gerando, setGerando] = useState(false)

  useEffect(() => {
    setArquivo(null)
    if (!chave) return
    let cancelado = false
    setGerando(true)
    // Espera a folha (renderizada fora da tela) montar e pintar
    const t = window.setTimeout(async () => {
      const el = folhaRef.current
      if (!el) { setGerando(false); return }
      try {
        const blob = await gerarPdfDoElemento(el)
        if (!cancelado) setArquivo(new File([blob], nomeArquivo, { type: 'application/pdf' }))
      } catch (e) {
        console.error(e)
        if (!cancelado) toast.error('Não foi possível montar o PDF. Tente abrir o orçamento de novo.')
      } finally {
        if (!cancelado) setGerando(false)
      }
    }, 250)
    return () => { cancelado = true; window.clearTimeout(t) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave])

  const compartilhar = async () => {
    if (!arquivo) return
    const r = await compartilharArquivo(arquivo, titulo)
    if (r === 'baixado') toast.success('PDF baixado.')
  }

  const baixar = () => {
    if (!arquivo) return
    baixarArquivo(arquivo)
  }

  /** Imprime só a folha do orçamento (o resto do app some na impressão — ver index.css). */
  const imprimir = () => {
    const limpar = () => {
      document.body.classList.remove('imprimindo-orcamento')
      window.removeEventListener('afterprint', limpar)
    }
    document.body.classList.add('imprimindo-orcamento')
    window.addEventListener('afterprint', limpar)
    window.print()
  }

  return {
    folhaRef,
    pronto: !!arquivo,
    gerando,
    /** O aparelho abre a folha de compartilhar (celular); senão o botão vira "Baixar". */
    compartilhavel: arquivo ? podeCompartilhar(arquivo) : true,
    compartilhar, baixar, imprimir,
  }
}
