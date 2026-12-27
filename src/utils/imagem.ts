/**
 * Reduz uma imagem escolhida pelo usuário (logo da loja) no próprio navegador
 * e devolve como data URL, pronta pra gravar em `configuracoes.logo`.
 * Mantém PNG (logo costuma ter fundo transparente); se ficar grande demais,
 * cai pra JPEG com fundo branco.
 */
const LIMITE_BYTES = 180_000

function abrirImagem(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const i = new Image()
    i.onload  = () => resolve(i)
    i.onerror = () => reject(new Error('Não foi possível abrir essa imagem.'))
    i.src = src
  })
}

type Caixa = { x: number; y: number; w: number; h: number }

/**
 * Onde está o desenho da logo, sem a sobra vazia em volta. Muita logo vem num
 * quadrado com o nome no meio e muito espaço em branco (ou transparente) em
 * volta, e aí ela sai minúscula no documento.
 *
 * O fundo é deduzido pelos 4 cantos: todos transparentes → corta o
 * transparente; todos brancos → corta o branco. Cantos coloridos (logo dentro
 * de um quadro de cor) → não mexe. Devolve null quando não há o que cortar.
 */
function caixaDoDesenho(img: HTMLImageElement): Caixa | null {
  // Imagem enorme: mede numa cópia menor (só pra achar a caixa)
  const fator = Math.min(1, 1200 / Math.max(img.width, img.height))
  const W = Math.max(1, Math.round(img.width * fator))
  const H = Math.max(1, Math.round(img.height * fator))
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, W, H)
  const px = ctx.getImageData(0, 0, W, H).data

  const ALFA = 16
  const quaseBranco = (i: number) => px[i] >= 235 && px[i + 1] >= 235 && px[i + 2] >= 235
  const cantos = [0, W - 1, (H - 1) * W, H * W - 1].map(p => p * 4)
  let temDesenho: (i: number) => boolean
  if (cantos.every(i => px[i + 3] < ALFA)) {
    temDesenho = i => px[i + 3] >= ALFA
  } else if (cantos.every(i => px[i + 3] >= 250 && quaseBranco(i))) {
    temDesenho = i => px[i + 3] >= ALFA && !quaseBranco(i)
  } else {
    return null
  }

  let x0 = W, y0 = H, x1 = -1, y1 = -1
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!temDesenho((y * W + x) * 4)) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return null // imagem toda vazia: deixa como está

  // Um respiro pequeno em volta, pra não colar na borda
  const respiro = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03)
  x0 = Math.max(0, x0 - respiro); y0 = Math.max(0, y0 - respiro)
  x1 = Math.min(W - 1, x1 + respiro); y1 = Math.min(H - 1, y1 + respiro)
  const w = x1 - x0 + 1, h = y1 - y0 + 1
  if (w >= W * 0.96 && h >= H * 0.96) return null // já está justa

  return { x: x0 / fator, y: y0 / fator, w: w / fator, h: h / fator }
}

/**
 * A mesma logo sem a sobra vazia em volta (ver caixaDoDesenho), pra logos que
 * já estão gravadas. Devolve a original quando não há o que cortar.
 */
export async function recortarLogo(dataUrl: string): Promise<string> {
  const img = await abrirImagem(dataUrl)
  const c = caixaDoDesenho(img)
  if (!c) return dataUrl
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(c.w))
  canvas.height = Math.max(1, Math.round(c.h))
  const ctx = canvas.getContext('2d')
  if (!ctx) return dataUrl
  ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

export async function reduzirImagem(file: File, larguraMax = 720, alturaMax = 300): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem (PNG ou JPG).')

  const url = URL.createObjectURL(file)
  try {
    const img = await abrirImagem(url)

    // Corta a sobra vazia antes de reduzir: a logo grava justa e com mais resolução
    const c = caixaDoDesenho(img) ?? { x: 0, y: 0, w: img.width, h: img.height }
    const escala = Math.min(1, larguraMax / c.w, alturaMax / c.h)
    const w = Math.max(1, Math.round(c.w * escala))
    const h = Math.max(1, Math.round(c.h * escala))

    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível processar a imagem.')
    ctx.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, w, h)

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

/**
 * Foto do celular (3 a 8 MB) encolhida no próprio aparelho antes de subir: fica com
 * até 1280px no lado maior, o bastante pra ver um risco na tela e no papel.
 */
export async function reduzirFoto(file: File, ladoMax = 1280): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await abrirImagem(url)
    const escala = Math.min(1, ladoMax / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Não foi possível processar a foto.')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', 0.72))
    // O iPhone segura a memória de cada canvas até a página fechar: solta na hora
    canvas.width = canvas.height = 0
    if (!blob) throw new Error('Não foi possível processar a foto.')
    return blob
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
