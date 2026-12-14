/**
 * Reduz uma imagem escolhida pelo usuário (logo da loja) no próprio navegador
 * e devolve como data URL, pronta pra gravar em `configuracoes.logo`.
 * Mantém PNG (logo costuma ter fundo transparente); se ficar grande demais,
 * cai pra JPEG com fundo branco.
 */
const LIMITE_BYTES = 180_000

export async function reduzirImagem(file: File, larguraMax = 480, alturaMax = 200): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem (PNG ou JPG).')

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload  = () => resolve(i)
      i.onerror = () => reject(new Error('Não foi possível abrir essa imagem.'))
      i.src = url
    })

    const escala = Math.min(1, larguraMax / img.width, alturaMax / img.height)
    const w = Math.max(1, Math.round(img.width * escala))
    const h = Math.max(1, Math.round(img.height * escala))

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível processar a imagem.')
    ctx.drawImage(img, 0, 0, w, h)

    const png = canvas.toDataURL('image/png')
    if (png.length <= LIMITE_BYTES) return png

    // Grande demais em PNG: JPEG com fundo branco (some a transparência, mas no papel é branco mesmo)
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, w, h)
    const jpg = canvas.toDataURL('image/jpeg', 0.85)
    if (jpg.length <= LIMITE_BYTES) return jpg
    throw new Error('Imagem muito pesada. Tente um arquivo menor.')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 00.000.000/0000-00 conforme digita (aceita só números). */
export function mascaraCnpj(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 14)
  return d
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')
}
