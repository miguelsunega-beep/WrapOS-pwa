/**
 * Transforma a folha do orçamento (DocumentoOrcamento, em tamanho real) num
 * PDF A4. As duas bibliotecas só são baixadas quando alguém abre um
 * orçamento — não pesam na abertura do app.
 */
export async function gerarPdfDoElemento(elemento: HTMLElement): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ])

  // Letra e logo precisam estar carregadas, senão saem com a fonte do sistema.
  try { await document.fonts?.ready } catch { /* sem API de fontes: segue */ }
  await Promise.all(Array.from(elemento.querySelectorAll('img')).map(img =>
    img.complete ? Promise.resolve() : new Promise<void>(ok => { img.onload = () => ok(); img.onerror = () => ok() }),
  ))

  const canvas = await html2canvas(elemento, {
    scale: 2,
    backgroundColor: '#ffffff',
    logging: false,
    useCORS: true,
  })

  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true })
  const larguraPt = pdf.internal.pageSize.getWidth()
  const alturaPt = pdf.internal.pageSize.getHeight()
  // Quantos pixels do canvas cabem numa página A4
  const pxPorPagina = Math.floor(canvas.width * (alturaPt / larguraPt))
  // Folga de arredondamento: alguns px a mais não viram uma 2ª página quase vazia
  const folga = 12

  let y = 0
  let pagina = 0
  while (y < canvas.height - folga) {
    const altura = Math.min(pxPorPagina, canvas.height - y)
    const fatia = document.createElement('canvas')
    fatia.width = canvas.width
    fatia.height = altura
    const ctx = fatia.getContext('2d')
    if (!ctx) throw new Error('Canvas indisponível')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, fatia.width, fatia.height)
    ctx.drawImage(canvas, 0, y, canvas.width, altura, 0, 0, canvas.width, altura)

    if (pagina > 0) pdf.addPage()
    pdf.addImage(fatia.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, larguraPt, altura * (larguraPt / canvas.width), undefined, 'FAST')
    y += pxPorPagina
    pagina += 1
  }

  return pdf.output('blob')
}

/**
 * PDF de folhas que já vêm separadas (checklist: a folha e as fotos). Uma por vez,
 * porque o iPhone devolve imagem em branco quando o desenho todo passa do limite dele.
 */
export async function gerarPdfDasFolhas(folhas: HTMLElement[]): Promise<Blob> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas-pro'),
    import('jspdf'),
  ])
  try { await document.fonts?.ready } catch { /* sem API de fontes: segue */ }
  const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true })
  const largura = pdf.internal.pageSize.getWidth()
  for (const [i, folha] of folhas.entries()) {
    const canvas = await html2canvas(folha, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true })
    if (i > 0) pdf.addPage()
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, largura, canvas.height * (largura / canvas.width), undefined, 'FAST')
    canvas.width = canvas.height = 0
  }
  return pdf.output('blob')
}

/** O celular sabe compartilhar este arquivo (folha do iPhone/Android com WhatsApp etc.)? */
export function podeCompartilhar(arquivo: File): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] })
  } catch {
    return false
  }
}

export function baixarArquivo(arquivo: File) {
  const url = URL.createObjectURL(arquivo)
  const a = document.createElement('a')
  a.href = url
  a.download = arquivo.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/**
 * Abre a folha de compartilhar do celular com o PDF. Tem que ser chamada
 * direto do toque no botão, com o arquivo já pronto: o Safari do iPhone
 * recusa compartilhar se houver espera (gerar o PDF) entre o toque e a folha.
 */
export async function compartilharArquivo(arquivo: File, titulo: string): Promise<'ok' | 'cancelado' | 'baixado'> {
  if (podeCompartilhar(arquivo)) {
    try {
      await navigator.share({ files: [arquivo], title: titulo })
      return 'ok'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado'
    }
  }
  baixarArquivo(arquivo)
  return 'baixado'
}
