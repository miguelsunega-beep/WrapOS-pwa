/**
 * O carro do checklist de entrada: desenho 2D em cinco vistas, em escala de verdade
 * (1 unidade = 1 cm; um sedã de 4,60 m). A arte vira SVG pronto; por cima vão as
 * zonas de toque, uma por peça. Quem usa: CarroVista (tela) e FolhaChecklist (papel).
 * Sem React de propósito, e só baixa quando alguém abre um checklist.
 */
import { lerPlaca } from './busca'

/** Nome da peça (o que vai pro banco) e o contorno dela. */
type Zona = [string, string]

// O passageiro é o mesmo desenho do motorista, virado (scale(-1 1)).
export type Vista = 'motorista' | 'passageiro' | 'cima' | 'frente' | 'traseira'

export const VISTAS: Record<Vista, { nome: string; w: number; h: number }> = {
  motorista:  { nome: 'Motorista',  w: 472, h: 160 },
  passageiro: { nome: 'Passageiro', w: 472, h: 160 },
  cima:       { nome: 'Em cima',    w: 472, h: 212 },
  frente:     { nome: 'Frente',     w: 212, h: 160 },
  traseira:   { nome: 'Traseira',   w: 212, h: 160 },
}

/** Claridade de uma cor, de 0 (preto) a 1 (branco). */
export const claridade = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

/* Tons da tela (lataria na cor do carro) e do papel (quase tudo branco, pra caneta aparecer). */
function tons(cor: string, papel: boolean) {
  if (papel) return {
    papel, lata: '#ffffff', luz: 0, sombra: 0.05, traco: '#2b313b', fino: '#6a7280', vidro1: '#e9edf2', vidro2: '#d7dde5', brilho: 0.75,
    pneu: '#4a515d', aro: '#ffffff', fundoAro: '#c5cbd4', friso: '#6d7582', farol1: '#ffffff', farol2: '#e3e8ee', lanterna1: '#c9cfd8', lanterna2: '#aeb6c1', grade: '#7b8390', chao: 0,
  }
  const escuro = claridade(cor) < 0.34
  return {
    papel, lata: cor, luz: escuro ? 0.2 : 0.42, sombra: escuro ? 0.34 : 0.17,
    traco: escuro ? '#0b0d11' : '#2a303a', fino: escuro ? 'rgba(255,255,255,.34)' : 'rgba(22,27,36,.5)',
    vidro1: '#39424f', vidro2: '#1b212a', brilho: 0.17, pneu: '#1d2026', aro: '#dfe3e8', fundoAro: '#3a404a', friso: '#22262d',
    farol1: '#ffffff', farol2: '#b9c8dc', lanterna1: '#e8483d', lanterna2: '#9f1c18', grade: '#15181d', chao: 0.16,
  }
}

type Tons = ReturnType<typeof tons>

const g = (id: string, x1: number, y1: number, x2: number, y2: number, paradas: [number, string, number?][]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${paradas.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`

/* ───────────── Lateral (frente pra esquerda) ───────────── */
const RODAS = [94, 364], CY = 118.5
const CORPO_L = 'M9 124 C5.5 119 4.2 111 4.8 103 C5.3 95.5 7.5 89.5 13 84.5 C19 79.5 30 76.2 43 73.2 C73 66.4 108 62.6 142 60.4 C163 45.5 186 29.5 206 20.3 C222 13 246 9.4 270 9.4 C296 9.4 319 13.2 338 21 C359 29.7 379 41.5 396 50.8 C414 51 433 51.4 448 53 C453.5 53.7 455.6 56.2 456.4 60.5 C458.2 69 460.8 80 461.2 92 C461.5 103 460.6 113 457.6 120.5 C455.6 125.6 451 128.2 445 128.6 L400.3 130.2 A38 38 0 1 0 327.9 130.6 L130.3 132 A38 38 0 1 0 57.9 131 L20 129.6 C14.5 129.2 11.2 127.4 9 124 Z'
const VIDROS_L: Record<string, string> = {
  vidro_f: 'M168.5 57.6 C184 45.2 200 32.8 213.5 25.2 C220 21.7 231 19 243.6 17.7 L245.4 55 Z',
  vidro_p: 'M250.6 17.2 C258 16.7 264 16.6 271 16.6 C291 16.7 309 19.3 322 24.2 L334.5 51.9 L252.6 54.8 Z',
  vidro_q: 'M327.5 26.4 C341 32 354 40 366 47.6 C366.8 49.3 365.8 50.7 363.8 50.9 L340 51.7 Z',
}
const ZONAS_L: Zona[] = [
  ['capo', 'M13 84.5 C19 79.5 30 76.2 43 73.2 C73 66.4 108 62.6 142 60.4 L150 62.6 C112 65 74 69.5 50 76 L20 83.5 Z'],
  ['farol', 'M9.8 90.2 C17 83.6 35 78.4 61 76.4 C58 81.4 51 85 42 86.8 C31 89 19 90.8 9.8 90.2 Z'],
  ['canto_f', 'M9 124 C4 116 3.5 100 9.5 91 C24 92.6 42 91 55 84.5 L63 96.5 A38 38 0 0 0 57.9 131 L20 129.6 C14.5 129.2 11.2 127.4 9 124 Z'],
  ['paralama', 'M60 76.6 C80 70.5 112 65.2 150 62.4 C145 76 142.6 90 142.8 104 C143 114 144.6 122.5 147.4 130 L130.3 131.8 A38 38 0 0 0 94 80.5 A38 38 0 0 0 63 96.5 L55.5 85 Z'],
  ['porta_f', 'M150.6 60.8 C145.4 75 143 90 143.2 104 C143.4 114 145 121.5 148 127.2 L245.8 126.6 L248 55.6 Z'],
  ['porta_t', 'M250.6 55.6 L336 52.4 C341.6 63 341.4 74.5 335 85 C327.5 96.5 321.5 105 320 115 C319 121.5 316.5 125 311 126.2 L248.4 126.6 Z'],
  ['lateral', 'M338.5 52.3 L368 51 C384 50.4 420 50.8 448 53 L455 58 C441 60.5 428 64.5 420 71 C424 76 440 78.5 459.5 78.6 L460.6 86 C440 86.5 421 90 406 98 L399 103.5 A38 38 0 0 0 326 113 C328 104 333 96 338.5 87 C345 76 345 63 338.5 52.3 Z'],
  ['lanterna', 'M456 58.5 C441 60.5 428 64.5 420 71 C427 76.5 442 78.7 459.6 78.7 C458.8 71 457.4 64.5 456 58.5 Z'],
  ['canto_t', 'M460.7 86.5 C440 87 421 90.5 406 98.5 L399.5 104.5 A38 38 0 0 1 400.3 130.2 L445 128.6 C451 128.2 455.6 125.6 457.6 120.5 C461 111 461.7 98 460.7 86.5 Z'],
  ['soleira', 'M130.3 132 C141 131 146 128.6 148.5 127.6 L311 126.8 C318 126 320.5 122.5 322 117 A42 38 0 0 0 327.9 130.6 L327.9 134 L130.3 135 Z'],
  ['coluna', 'M142 60.4 C163 45.5 186 29.5 206 20.3 C222 13 246 9.4 270 9.4 C296 9.4 319 13.2 338 21 C359 29.7 379 41.5 396 50.8 L368.5 50.8 C355 41 340 31.5 324 24.5 C309 18.3 291 16.5 271 16.5 C249 16.5 226 18.3 213.5 25.2 C200 32.8 184 45.2 168.5 57.6 L150 61.5 Z'],
  ['vidro_f', VIDROS_L.vidro_f],
  ['vidro_p', VIDROS_L.vidro_p],
  ['vidro_p', VIDROS_L.vidro_q],
  ['retrovisor', 'M159.5 50.5 C160 46.6 164 44.4 170 44 C176.5 43.6 181 45.2 181.5 49 C181.9 53 178.5 56.6 172 57.6 L166.5 60.2 C163 60.8 159 56 159.5 50.5 Z'],
]

function roda(x: number, y: number, t: Tons) {
  const raio = (a: number) => `rotate(${a} ${x} ${y})`
  const braco = `M${x - 5.6} ${y - 23} C${x - 4.2} ${y - 15} ${x - 3.4} ${y - 9} ${x - 3.2} ${y - 4} L${x - 0.7} ${y - 4} C${x - 0.9} ${y - 10} ${x - 1.3} ${y - 16} ${x - 1.9} ${y - 23.4} Z M${x + 5.6} ${y - 23} C${x + 4.2} ${y - 15} ${x + 3.4} ${y - 9} ${x + 3.2} ${y - 4} L${x + 0.7} ${y - 4} C${x + 0.9} ${y - 10} ${x + 1.3} ${y - 16} ${x + 1.9} ${y - 23.4} Z`
  const contorno = t.papel ? `stroke="${t.traco}" stroke-width=".7"` : ''
  return `
    <circle cx="${x}" cy="${y}" r="32.5" fill="${t.pneu}" ${t.papel ? `stroke="${t.traco}" stroke-width="1.2"` : ''}/>
    <circle cx="${x}" cy="${y}" r="29.3" fill="none" stroke="#fff" stroke-opacity="${t.papel ? 0.35 : 0.1}" stroke-width=".9"/>
    <circle cx="${x}" cy="${y}" r="25" fill="${t.aro}" ${contorno}/>
    <circle cx="${x}" cy="${y}" r="23" fill="${t.fundoAro}"/>
    <circle cx="${x}" cy="${y}" r="15.5" fill="${t.papel ? '#dfe3e9' : '#6b737f'}"/>
    <circle cx="${x}" cy="${y}" r="15.5" fill="none" stroke="#000" stroke-opacity=".18" stroke-width=".7"/>
    ${[0, 72, 144, 216, 288].map(a => `<path d="${braco}" transform="${raio(a)}" fill="${t.aro}" ${contorno}/>`).join('')}
    <circle cx="${x}" cy="${y}" r="6.4" fill="${t.aro}" ${contorno}/>
    <circle cx="${x}" cy="${y}" r="3.1" fill="${t.papel ? '#c5cbd4' : '#8b939f'}"/>
    ${[0, 72, 144, 216, 288].map(a => `<circle cx="${x}" cy="${y - 4.7}" r=".62" transform="${raio(a + 36)}" fill="#59616d"/>`).join('')}`
}

function lateral(t: Tons, u: string) {
  const fin = `stroke="${t.fino}" fill="none" stroke-linecap="round" stroke-linejoin="round"`
  return `
  <defs>
    ${g(u + 'v', 200, 12, 214, 60, [[0, t.vidro1], [1, t.vidro2]])}
    ${g(u + 's', 0, 58, 0, 132, [[0, '#fff', t.luz * 0.9], [0.24, '#fff', t.luz * 0.35], [0.36, '#fff', 0], [0.6, '#000', 0], [1, '#000', t.sombra]])}
    ${g(u + 't', 0, 9, 0, 24, [[0, '#fff', t.luz], [1, '#fff', 0]])}
    ${g(u + 'f', 10, 80, 60, 88, [[0, t.farol1], [1, t.farol2]])}
    ${g(u + 'l', 420, 66, 460, 74, [[0, t.lanterna2], [1, t.lanterna1]])}
    <clipPath id="${u}c"><path d="${CORPO_L}"/></clipPath>
    <clipPath id="${u}w">${Object.values(VIDROS_L).map(d => `<path d="${d}"/>`).join('')}</clipPath>
  </defs>
  ${t.chao ? `<ellipse cx="232" cy="151.5" rx="222" ry="4.2" fill="#000" opacity="${t.chao}"/>` : `<path d="M30 151.3H440" stroke="${t.fino}" stroke-width=".7" stroke-linecap="round" opacity=".7"/>`}
  <path d="M57 131.5 A39 39 0 1 1 131 131.5 Z M327 131.5 A39 39 0 1 1 401 131.5 Z" fill="${t.papel ? '#8d95a2' : '#0c0e12'}"/>
  <path d="${CORPO_L}" fill="${t.lata}"/>
  <g clip-path="url(#${u}c)">
    <rect y="50" width="472" height="90" fill="url(#${u}s)"/>
    <path d="M130 8H410V26H130Z" fill="url(#${u}t)"/>
    ${t.papel ? '' : `
    <path d="M62 84.5 C122 73 230 69 330 66.5 C366 65.7 396 66.5 419 69.8 C396 68.6 366 68.8 330 69.8 C230 72.5 122 75.5 62 84.5 Z" fill="#fff" opacity="${t.luz * 0.75}"/>
    <path d="M62 84.5 C122 75.5 230 72.5 330 69.8 C366 68.8 396 68.6 419 69.8 C392 74.5 366 77 330 78.5 C230 82.5 122 84 62 84.5 Z" fill="#000" opacity="${t.sombra * 0.42}"/>
    <path d="M146 118 C205 113.5 268 107.5 318 99 C300 110 262 116.5 205 118.5 C182 119.2 162 119 146 118 Z" fill="#fff" opacity="${t.luz * 0.34}"/>`}
    <path d="M6 121.5 C20 124.5 40 125 60 124.5 L60 134 H4Z M126 128 C200 127.7 270 127.3 330 126 V136 H126Z M398 124 C420 124.3 440 123 459 119 V132 H398Z" fill="${t.friso}"/>
  </g>
  <path d="M156 60.6 C178 43 198 28.5 212 21.8 C228 15.7 250 13.4 271 13.4 C293 13.4 312 16.2 326 21.8 C343 28.7 358 38 371.5 47.2 C374 49.4 373 52.6 369 52.9 Z" fill="${t.papel ? '#aab1bc' : '#12151a'}"/>
  ${Object.values(VIDROS_L).map(d => `<path d="${d}" fill="url(#${u}v)"/>`).join('')}
  <g clip-path="url(#${u}w)" fill="#fff" opacity="${t.brilho}"><path d="M186 60 L226 10 H240 L200 60Z M206 60 L246 10 H250 L210 60Z M276 60 L316 10 H334 L294 60Z M300 60 L340 10 H344 L304 60Z"/></g>
  <g ${fin} stroke-width="1.05">
    <path d="M50 76.2 C74 69.7 112 65.2 150 62.6"/>
    <path d="M55.5 85.2 L63 96.5"/>
    <path d="M151 60.2 C145.4 75 143 90 143.2 104 C143.4 114 145 121.5 148 127.4"/>
    <path d="M249.3 55.2 L247.2 126.8"/>
    <path d="M337 52.3 C343 63 342.8 75 336.3 86 C328.5 98 322 106 320.7 115.5 C319.8 122 317 125.7 311 126.7"/>
    <path d="M460.7 86.5 C440 87 421 90.5 406 98.5 L399.5 104"/>
    <path d="M396 50.8 C404 54.5 412 60.5 420 71"/>
  </g>
  <g ${fin} stroke-width=".8" opacity=".85">
    <path d="M62 84.5 C122 75 230 72 330 69.3 C366 68.4 396 68.3 419 69.8"/>
    <path d="M152 117 C205 116 268 112.5 314 107.5"/>
    <rect x="374" y="61.5" width="14" height="12" rx="3.6"/>
    <path d="M36 108.5 C43 109.8 49 109.8 54.5 108.8"/>
    <path d="M459.5 108 C446 111 424 112.5 404 112"/>
  </g>
  <g stroke="${t.fino}" stroke-width=".7" fill="${t.lata}">
    <path d="M217 66.9 h20 q2.6 0 2.6 2.3 t-2.6 2.3 h-20 q-2.6 0 -2.6 -2.3 t2.6 -2.3Z M307 64.1 h20 q2.6 0 2.6 2.3 t-2.6 2.3 h-20 q-2.6 0 -2.6 -2.3 t2.6 -2.3Z"/>
  </g>
  <path d="M9.8 90.2 C17 83.6 35 78.4 61 76.4 C58 81.4 51 85 42 86.8 C31 89 19 90.8 9.8 90.2 Z" fill="url(#${u}f)" stroke="${t.traco}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M16 88 C26 83.6 40 80.6 55 79" fill="none" stroke="${t.papel ? t.fino : '#7f93ad'}" stroke-width="1"/>
  <circle cx="36" cy="85" r="2.2" fill="${t.papel ? '#fff' : '#eaf1fa'}" stroke="${t.fino}" stroke-width=".6"/><circle cx="28" cy="87" r="1.8" fill="${t.papel ? '#fff' : '#eaf1fa'}" stroke="${t.fino}" stroke-width=".6"/>
  <path d="M456 58.5 C441 60.5 428 64.5 420 71 C427 76.5 442 78.7 459.6 78.7 C458.8 71 457.4 64.5 456 58.5 Z" fill="url(#${u}l)" stroke="${t.traco}" stroke-width=".9" stroke-linejoin="round"/>
  <path d="M428 70.6 C438 67.4 448 66 457.5 65.8" fill="none" stroke="#fff" stroke-opacity="${t.papel ? 0.9 : 0.5}" stroke-width="1.1"/>
  <path d="M7.2 101.5 C14 100.2 24 101 32 104 C29 109.5 20 112.5 8.4 112 C7 108.5 6.8 105 7.2 101.5Z" fill="${t.grade}"/>
  <path d="M297 11 C300 8.6 304 6.7 308.5 6.3 C309.2 8.6 309.6 10.8 310 12.8Z" fill="${t.papel ? '#fff' : t.friso}" stroke="${t.traco}" stroke-width=".8" stroke-linejoin="round"/>
  ${RODAS.map(x => roda(x, CY, t)).join('')}
  <path d="${CORPO_L}" fill="none" stroke="${t.traco}" stroke-width="1.65" stroke-linejoin="round"/>
  <path d="M159.5 50.5 C160 46.6 164 44.4 170 44 C176.5 43.6 181 45.2 181.5 49 C181.9 53 178.5 56.6 172 57.6 L166.5 60.2 C163 60.8 159 56 159.5 50.5 Z" fill="${t.lata}" stroke="${t.traco}" stroke-width="1.1"/>
  <path d="M161.5 52.4 C167 54 175 53.5 180.6 51.5 C179.5 54.5 176.5 56.5 172 57.4 L166.5 59.8 C164 60 161.8 56 161.5 52.4Z" fill="${t.papel ? '#c5cbd4' : '#000'}" opacity="${t.papel ? 1 : 0.35}"/>`
}

/* ───────────── Em cima (frente pra esquerda) ───────────── */
const esp = (d: string) => d.replace(/([MLC])([^MLCZ]*)/g, (_, c: string, n: string) => c + n.trim().split(/[\s,]+/).map((v, i) => i % 2 ? +(212 - Number(v)).toFixed(2) : v).join(' '))
const CORPO_C = 'M5 106 C5 84 7 62 13.5 47 C19 34.5 31 26 48 22.3 C74 17.5 112 18.5 146 17.3 C210 15.2 300 15.2 372 18.3 C404 19.7 430 22 443 30 C452 36 455.5 46 457.6 60 C459.6 74 460.5 90 460.5 106 C460.5 122 459.6 138 457.6 152 C455.5 166 452 176 443 182 C430 190 404 192.3 372 193.7 C300 196.8 210 196.8 146 194.7 C112 193.5 74 194.5 48 189.7 C31 186 19 177.5 13.5 165 C7 150 5 128 5 106 Z'
const TOPO: Record<string, string> = {
  parabrisa: 'M160 33 C146 54 139.5 80 139.5 106 C139.5 132 146 158 160 179 C176 172.5 196 166 214.5 162 C208 144 205.5 125 205.5 106 C205.5 87 208 68 214.5 50 C196 46 176 39.5 160 33 Z',
  vidro_t: 'M329 51 C334.5 68 336.5 87 336.5 106 C336.5 125 334.5 144 329 161 C350 165 374 170.5 393 176.5 C400.5 155 403.5 130 403.5 106 C403.5 82 400.5 57 393 35.5 C374 41.5 350 47 329 51 Z',
  teto: 'M217.5 49 C211 68 208.5 87 208.5 106 C208.5 125 211 144 217.5 163 C250 168.5 294 168.5 326 163 C331.5 145 333.5 126 333.5 106 C333.5 86 331.5 67 326 49 C294 43.5 250 43.5 217.5 49 Z',
  capo: 'M24 47.5 C52 38.5 100 32 157 31.5 C143 53 136.5 80 136.5 106 C136.5 132 143 159 157 180.5 C100 180 52 173.5 24 164.5 C18 146 15.5 126 15.5 106 C15.5 86 18 66 24 47.5 Z',
  portamalas: 'M396.5 35 C416 36.5 434 40.5 445.5 46 C450.5 64 452 85 452 106 C452 127 450.5 148 445.5 166 C434 171.5 416 175.5 396.5 177 C404 155 406.5 130 406.5 106 C406.5 82 404 57 396.5 35 Z',
}
const LADO_C: Record<string, string> = { // metade de cima do desenho = lado do passageiro; a outra é o espelho
  vidro_f: 'M172 29.3 C194 26.8 222 25.5 250 25.2 L250.5 42.2 C239 42.7 228 43.8 218 45.6 C202 42 186 36.5 172 29.3 Z',
  vidro_p: 'M255.5 25.2 C284 25.2 314 26 341 28 C350 28.7 360 30 370 31.6 C356 37 341 42.3 326.5 45.6 C304 42.3 279 41.5 256 42 Z',
  porta_f: 'M152 17 C184 15.9 218 15.6 251.5 15.6 L252 24 C222 24.2 194 25.5 170 28.3 L160 31.5 C156 27 153.5 22 152 17 Z',
  porta_t: 'M254 15.6 C284 15.6 314 16 341 17 C342.5 20 343 24 342.5 27 C314 25 284 24 254 24 Z',
  paralama: 'M48 22.3 C76 17.3 112 18.3 149.5 17.2 C151 22 153.5 27 157.5 31.3 C100 31.5 52 38 26 46.5 C31 34 38 25.5 48 22.3 Z',
  lateral: 'M343.5 17.1 C376 18.2 404 19.6 424 23.5 C433 25.2 440 28 444 31 C445.5 35 446 40 445.5 45 C433 39.5 414 35.5 395.5 34 C378 30.5 361 28.3 345 27.2 C345.5 24 345 20 343.5 17.1 Z',
  farol: 'M13.5 58 C16 45 23 35 35.5 29 C41 26.5 47 25.2 51 25.5 C47 34 39 41 28.5 45 C22 48.5 17 53 13.5 58 Z',
  coluna: 'M327 48.2 C344 44.5 362 38 376 31.3 C383 32 389 33 394.5 34.2 C374 40.5 350 46.5 329 50.6 Z M160 31.8 C176 38.5 196 44.5 216.5 48.2 L214.5 50 C196 46 176 39.5 160 33 Z',
  lanterna: 'M456 63 C453 49.5 446 39 432 32.5 C427 30.2 421 29 416.5 29.2 C421 35.5 429 40 440 43.5 C447 47.5 452 54.5 456 63 Z',
  retrovisor: 'M161 17.5 C160.5 12 161.5 5.5 165 1.8 C170 .2 176 1 177.5 4.2 C178.5 8.5 176 13.5 173 17 Z',
}
const ZONAS_C: Zona[] = [
  ['parachoque_f', 'M5 106 C5 84 7 62 13.5 47 C17 40 22 34 30 29 L26 46.5 C17 66 14.5 86 14.5 106 C14.5 126 17 146 26 165.5 L30 183 C22 178 17 172 13.5 165 C7 150 5 128 5 106 Z'],
  ['parachoque_t', 'M446.5 46 C451.5 64 453 85 453 106 C453 127 451.5 148 446.5 166 L444 181 C452 176 455.5 166 457.6 152 C459.6 138 460.5 122 460.5 106 C460.5 90 459.6 74 457.6 60 C455.5 46 452 36 444 31 Z'],
  ...['capo', 'parabrisa', 'teto', 'vidro_t', 'portamalas'].map((k): Zona => [k, TOPO[k]]),
  ...Object.entries(LADO_C).flatMap(([k, d]): Zona[] => [[k + '-d', d], [k + '-e', esp(d)]]),
]

function cima(t: Tons, u: string) {
  const fin = `stroke="${t.fino}" fill="none" stroke-linecap="round" stroke-linejoin="round"`
  const dois = (parte: string) => `${parte}<g transform="translate(0 212) scale(1 -1)">${parte}</g>`
  return `
  <defs>
    ${g(u + 'b', 0, 16, 0, 196, [[0, '#000', t.sombra * 1.1], [0.1, '#000', 0], [0.2, '#fff', t.luz * 0.55], [0.42, '#fff', 0], [0.62, '#000', 0], [0.9, '#000', t.sombra * 0.35], [1, '#000', t.sombra * 1.3]])}
    ${g(u + 'v', 150, 40, 200, 172, [[0, t.vidro1], [1, t.vidro2]])}
    ${g(u + 'f', 14, 50, 50, 28, [[0, t.farol1], [1, t.farol2]])}
    ${g(u + 'l', 420, 30, 456, 60, [[0, t.lanterna2], [1, t.lanterna1]])}
    <clipPath id="${u}p"><path d="${TOPO.parabrisa}"/><path d="${TOPO.vidro_t}"/></clipPath>
    <clipPath id="${u}c"><path d="${CORPO_C}"/></clipPath>
  </defs>
  ${t.chao ? `<path d="${CORPO_C}" transform="translate(0 5)" fill="#000" opacity="${t.chao}"/>` : ''}
  ${dois(`<path d="${LADO_C.retrovisor}" fill="${t.lata}" stroke="${t.traco}" stroke-width="1.2" stroke-linejoin="round"/>`)}
  <path d="${CORPO_C}" fill="${t.lata}"/>
  <path d="${CORPO_C}" fill="url(#${u}b)"/>
  <g clip-path="url(#${u}c)">${t.papel ? '' : `
    <path d="M19 78 C52 60 104 50 145 51 C140 60 137.5 66 135.5 74 C98 70 56 72 19 78 Z" fill="#fff" opacity="${t.luz * 0.45}"/>
    <path d="M19 134 C52 152 104 162 145 161 C140 152 137.5 146 135.5 138 C98 142 56 140 19 134 Z" fill="#000" opacity="${t.sombra * 0.32}"/>
    <path d="M211 76 C236 58 304 58 332 76 C300 70 244 70 211 76 Z" fill="#fff" opacity="${t.luz * 0.5}"/>`}
  </g>
  <path d="M160 30 C190 22.5 230 23 255 23 C300 23 345 26 376 31.3 C362 38 344 44.5 327 48 C294 42.5 250 42.5 216.5 48 C196 44 176 37.5 160 30 Z" fill="${t.papel ? '#aab1bc' : '#12151a'}"/>
  <path d="${esp('M160 30 C190 22.5 230 23 255 23 C300 23 345 26 376 31.3 C362 38 344 44.5 327 48 C294 42.5 250 42.5 216.5 48 C196 44 176 37.5 160 30 Z')}" fill="${t.papel ? '#aab1bc' : '#12151a'}"/>
  ${dois(`<path d="${LADO_C.vidro_f}" fill="url(#${u}v)"/><path d="${LADO_C.vidro_p}" fill="url(#${u}v)"/>`)}
  <path d="${TOPO.parabrisa}" fill="url(#${u}v)" stroke="${t.traco}" stroke-width="1" stroke-linejoin="round"/>
  <path d="${TOPO.vidro_t}" fill="url(#${u}v)" stroke="${t.traco}" stroke-width="1" stroke-linejoin="round"/>
  <g clip-path="url(#${u}p)"><path d="M136 84 L230 34 V52 L136 104Z M136 112 L230 62 V68 L136 119Z M330 96 L412 52 V72 L330 117Z M330 125 L412 81 V87 L330 132Z" fill="#fff" opacity="${t.brilho * 0.8}"/></g>
  <g ${fin} stroke-width=".55" opacity=".55">${[60, 72, 84, 96, 116, 128, 140, 152].map(y => `<path d="M${336 + (Math.abs(y - 106) > 40 ? -3 : 0)} ${y} L${402 - Math.abs(y - 106) * 0.06} ${106 + (y - 106) * 1.18}"/>`).join('')}</g>
  <g ${fin} stroke-width="1.05">
    <path d="${TOPO.capo}"/><path d="${TOPO.portamalas}"/>
    <path d="M217.5 49 C250 43.5 294 43.5 326 49 M217.5 163 C250 168.5 294 168.5 326 163"/>
    ${dois(`<path d="M151 17.2 C153 23 156 28 160 32"/><path d="M252.7 15.6 L253 24"/><path d="M342.3 17 C344 20 344.5 24 343.8 27.5"/>`)}
  </g>
  <g ${fin} stroke-width=".8" opacity=".85">
    <path d="M30 74 C66 64 100 60.5 141 60.5 M30 138 C66 148 100 151.5 141 151.5"/>
    <path d="M414 60 C422 62 434 64 447 65 M414 152 C422 150 434 148 447 147" opacity=".7"/>
    <path d="M222 56 C254 52 292 52 322 56 M222 156 C254 160 292 160 322 156" opacity=".7"/>
  </g>
  <g stroke="${t.papel ? t.traco : '#0a0c10'}" stroke-linecap="round" fill="none"><path d="M153 61 C148.8 75 146.2 90 145.8 104" stroke-width="1.5"/><path d="M145.8 110 C146.3 124 149 139 153.6 153" stroke-width="1.5"/></g>
  <path d="M300 103.2 C308 102 318 103 322 106 C318 109 308 110 300 108.8 C298.5 107.5 298.5 104.5 300 103.2Z" fill="${t.papel ? '#fff' : t.friso}" stroke="${t.traco}" stroke-width=".8"/>
  ${dois(`<path d="${LADO_C.farol}" fill="url(#${u}f)" stroke="${t.traco}" stroke-width=".9" stroke-linejoin="round"/><path d="M19 51 C24 43 33 35.5 45 29" fill="none" stroke="${t.papel ? t.fino : '#7f93ad'}" stroke-width="1"/><path d="${LADO_C.lanterna}" fill="url(#${u}l)" stroke="${t.traco}" stroke-width=".9" stroke-linejoin="round"/>`)}
  <path d="${CORPO_C}" fill="none" stroke="${t.traco}" stroke-width="1.65"/>`
}

/* ───────────── Frente e traseira ───────────── */
const espX = (d: string) => d.replace(/([MLC])([^MLCZ]*)/g, (_, c: string, n: string) => c + n.trim().split(/[\s,]+/).map((v, i) => i % 2 ? v : +(212 - Number(v)).toFixed(2)).join(' '))
const inteiro = (d: string) => { // fecha uma metade esquerda (de cima, no centro, até embaixo, no centro) com o seu espelho
  const p = [...d.matchAll(/([MLC])([^MLC]*)/g)].map((m): [string, number[]] => [m[1], m[2].trim().split(/[\s,]+/).map(Number)])
  let atual: number[] = []
  const segs: [string, number[], number[]][] = []
  p.forEach(([c, n]) => { if (c === 'M') atual = n; else if (c === 'L') { segs.push([c, atual, n]); atual = n } else for (let i = 0; i < n.length; i += 6) { segs.push(['C', atual, n.slice(i, i + 6)]); atual = n.slice(i + 4, i + 6) } })
  const e = (x: number, y: number) => `${+(212 - x).toFixed(2)} ${y}`
  const volta = segs.reverse().map(([c, ini, n]) => c === 'L' ? `L${e(ini[0], ini[1])}` : `C${e(n[2], n[3])} ${e(n[0], n[1])} ${e(ini[0], ini[1])}`).join(' ')
  return `${d} ${volta} Z`
}
const CORPO_F = inteiro('M106 9.2 C88 9.2 73 10.4 62 15 C52.5 25 42 40.5 33.5 56.5 C26 59.5 21.5 65 19.5 73 C17.2 82 16.6 94 17 106 C17.3 116 18.4 124 21.5 129.5 C24 133 30 134.2 38 134.4 L106 135')
const PARABRISA_F = inteiro('M106 16.2 C89 16.2 74.5 17 66 19.8 C57.5 30.5 48.5 44 41.5 57.8 C58 61.2 82 62.6 106 62.6')
const CAPO_F = inteiro('M106 64.4 C82 64.4 57 62.8 39 59 C34.5 62.5 31.5 68.5 31 77.2 C46 82.5 62 87.5 74 89.3 C84 90.5 95 90.8 106 90.8')
const FAROL_F = 'M21 80.5 C24 77.5 27.5 77 32 78.2 C45 82.5 59 87 71.5 89.2 C70 94.5 64 97.6 55 97.2 C41 96.6 28.5 92.5 21.5 87.5 C20.5 85 20.3 82.5 21 80.5 Z'
const VIDRO_T = inteiro('M106 16 C90 16 75.5 16.8 67 19.6 C59.5 28.5 51.5 40 45.5 51.2 C62 54.4 84 55.4 106 55.4')
const TAMPA_T = inteiro('M106 57.2 C84 57.2 60.5 56.2 42.5 52.4 C38 55 35 59.5 33.5 65.3 C44 68.5 52 73 56.5 79.5 C58 88 60.5 94.5 65 99.5 C78 101 92 101.5 106 101.5')
const LANTERNA_T = 'M21 69.5 C25 64.5 31 64.5 38 66.7 C46 69.2 52.5 73.5 56 80 C56.7 84 55.5 86 52 86 C41 86 29 84.5 19.6 81.5 C19.5 77 20 73 21 69.5 Z'

const RETRO = 'M27.5 53 C20 54.2 9.5 53.7 5 51.2 C2 49.5 2.5 42.5 6 40.5 C12 38 23.5 39.5 28.5 43 C31.5 46 31 51.5 27.5 53 Z'
const ZONAS_F: Zona[] = [
  ['teto', inteiro('M106 9.2 C88 9.2 73 10.4 62 15 C52.5 25 42 40.5 33.5 56.5 L41 57.6 C48 44 57 30.5 65.5 19.5 C74 16.5 89 15.8 106 15.8')],
  ['parabrisa', PARABRISA_F], ['capo', CAPO_F],
  ['paralama-d', 'M33.5 56.5 C26 59.5 22 65 20 73 L19 78 C23 76 27 76 30.5 76.6 C31 68.5 34 62.5 38.5 59 Z'],
  ['paralama-e', espX('M33.5 56.5 C26 59.5 22 65 20 73 L19 78 C23 76 27 76 30.5 76.6 C31 68.5 34 62.5 38.5 59 Z')],
  ['parachoque_f', inteiro('M106 91.5 C95 91.5 84 91.2 72.5 90 C70 96 64 98.6 55 98.2 C41 97.6 28 93.5 18.3 86.5 C16.5 97 16.5 110 18 119 C19 126 22 132 30 133.8 L106 135')],
  ['farol-d', FAROL_F], ['farol-e', espX(FAROL_F)],
  ['retrovisor-d', RETRO],
  ['retrovisor-e', espX(RETRO)],
]
const ZONAS_T: Zona[] = [
  ['teto', inteiro('M106 9.2 C88 9.2 73 10.4 62 15 C52.5 25 42 40.5 33.5 56.5 L45 51 C51 40 59 28.5 66.5 19.3 C75 16.5 90 15.7 106 15.7')],
  ['vidro_t', VIDRO_T], ['portamalas', TAMPA_T],
  ['parachoque_t', inteiro('M106 102.5 C92 102.5 78 102 64.5 100.5 C60 96 57.5 91 56.5 86.5 C42 87.5 28 85.5 18.3 82.5 C16.5 96 16.5 110 18 119 C19 126 22 132 30 133.8 L106 135')],
  ['lateral-e', 'M33.5 56.5 C27 59.5 23 63.5 20.8 69 C25.5 64 29 64 33 65 C34.5 59.5 37.5 55.5 42 52.5 Z'],
  ['lateral-d', espX('M33.5 56.5 C27 59.5 23 63.5 20.8 69 C25.5 64 29 64 33 65 C34.5 59.5 37.5 55.5 42 52.5 Z')],
  ['lanterna-e', LANTERNA_T], ['lanterna-d', espX(LANTERNA_T)],
  ['retrovisor-e', RETRO], ['retrovisor-d', espX(RETRO)],
]

const placa = (x: number, y: number, w: number, h: number, texto: string | undefined, t: Tons, antiga = /^[A-Z]{3}-?\d{4}$/.test(texto ?? '')) => `
  <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${antiga && !t.papel ? '#c0c4c9' : '#fff'}" stroke="${t.traco}" stroke-width=".8"/>
  ${antiga ? `<rect x="${x + w * 0.24}" y="${y + 1.3}" width="${w * 0.52}" height="1.7" rx=".5" fill="#8b9097"/>` : ''}<path visibility="${antiga ? 'hidden' : 'visible'}" d="M${x + 0.5} ${y + 3.3} V${y + 1.5} Q${x + 0.5} ${y + 0.4} ${x + 1.6} ${y + 0.4} H${x + w - 1.6} Q${x + w - 0.5} ${y + 0.4} ${x + w - 0.5} ${y + 1.5} V${y + 3.3}Z" fill="${t.papel ? '#8d95a2' : '#24439c'}"/>
  ${texto ? `<text x="${x + w / 2}" y="${y + h - 2.3}" text-anchor="middle" font-family="'Barlow Semi Condensed','Manrope',sans-serif" font-weight="600" font-size="8.6" letter-spacing=".5" fill="#1a1d23">${texto}</text>` : ''}`

const pneus = (t: Tons) => `<g fill="${t.pneu}" ${t.papel ? `stroke="${t.traco}" stroke-width="1"` : ''}><path d="M22 120 H47 V147 Q47 151 43 151 H27 Q22.5 151 22 146Z M190 120 H165 V147 Q165 151 169 151 H185 Q189.5 151 190 146Z"/></g>
  <path d="M28 135 V150 M34 135 V151 M40 135 V150 M184 135 V150 M178 135 V151 M172 135 V150" stroke="${t.papel ? '#fff' : '#000'}" stroke-opacity=".5" stroke-width="1"/>`
const retros = (t: Tons, atras: boolean) => [RETRO].flatMap(d => [d, espX(d)]).map(d => `<path d="${d}" fill="${t.lata}" stroke="${t.traco}" stroke-width="1.2" stroke-linejoin="round"/>`).join('')
  + ['M25.5 51 C19 51.8 11 51.2 7 49.5 C5.3 48.5 5.6 44 7.5 42.8 C13 41 21.5 42 26 44.5 C28 46.2 27.8 50.2 25.5 51 Z'].flatMap(d => [d, espX(d)]).map(d => `<path d="${d}" fill="${atras ? t.vidro2 : '#000'}" opacity="${atras ? 1 : (t.papel ? 0.05 : 0.12)}"/>`).join('')
  + `<path d="M30 51.5 L38 56 M182 51.5 L174 56" stroke="${t.traco}" stroke-width="3" stroke-linecap="round"/>`

function frenteOuTras(t: Tons, u: string, atras: boolean, textoPlaca?: string) {
  const fin = `stroke="${t.fino}" fill="none" stroke-linecap="round" stroke-linejoin="round"`
  const dois = (parte: string) => `${parte}<g transform="translate(212 0) scale(-1 1)">${parte}</g>`
  const vidro = atras ? VIDRO_T : PARABRISA_F
  return `
  <defs>
    ${g(u + 'v', 70, 14, 130, 64, [[0, t.vidro1], [1, t.vidro2]])}
    ${g(u + 's', 0, 56, 0, 135, [[0, '#fff', t.luz], [0.34, '#fff', t.luz * 0.12], [0.46, '#000', 0], [1, '#000', t.sombra]])}
    ${g(u + 'h', 17, 0, 195, 0, [[0, '#000', t.sombra * 1.1], [0.13, '#000', 0], [0.87, '#000', 0], [1, '#000', t.sombra * 1.1]])}
    ${g(u + 'f', 20, 78, 70, 98, [[0, t.farol1], [1, t.farol2]])}
    ${g(u + 'l', 20, 66, 56, 86, [[0, t.lanterna1], [1, t.lanterna2]])}
    <clipPath id="${u}c"><path d="${CORPO_F}"/></clipPath>
    <clipPath id="${u}w"><path d="${vidro}"/></clipPath>
  </defs>
  ${t.chao ? `<ellipse cx="106" cy="151" rx="96" ry="4" fill="#000" opacity="${t.chao}"/>` : `<path d="M14 151.3H198" stroke="${t.fino}" stroke-width=".7" stroke-linecap="round" opacity=".7"/>`}
  ${pneus(t)}
  ${retros(t, atras)}
  <path d="${CORPO_F}" fill="${t.lata}"/>
  <g clip-path="url(#${u}c)"><rect y="54" width="212" height="84" fill="url(#${u}s)"/><rect width="212" height="140" fill="url(#${u}h)"/></g>
  <path d="${inteiro('M106 13.6 C88 13.6 72.5 14.6 64 17.8 C54.5 29 45 43.5 38 58.4 C56 63.2 82 64.4 106 64.4')}" fill="${t.papel ? '#aab1bc' : '#12151a'}" ${atras ? 'opacity="0"' : ''}/>
  ${atras ? `<path d="${inteiro('M106 13.8 C88 13.8 73.5 14.9 65 18 C56.5 28 48.5 39.5 42 51.7 C60 56.7 84 57.2 106 57.2')}" fill="${t.papel ? '#aab1bc' : '#12151a'}"/>` : ''}
  <path d="${vidro}" fill="url(#${u}v)"/>
  <g clip-path="url(#${u}w)" fill="#fff" opacity="${t.brilho}"><path d="M62 66 L104 8 H122 L80 66Z M88 66 L130 8 H136 L94 66Z"/></g>
  ${atras ? `
    <g ${fin} stroke-width=".55" opacity=".6">${[24, 30, 36, 42, 48].map(y => `<path d="M${66 - (y - 20) * 0.42} ${y} Q106 ${y + 1.6} ${146 + (y - 20) * 0.42} ${y}"/>`).join('')}</g>
    <path d="M70 14.5 Q106 9.5 142 14.5 L143.5 17 Q106 12.5 68.5 17Z" fill="${t.papel ? '#c5cbd4' : '#12151a'}"/>
    <rect x="93" y="13.8" width="26" height="1.9" rx=".9" fill="${t.lanterna1}"/>
    <path d="${inteiro('M106 105.5 C88 105.5 70 105 52 103.5 L50 108 C70 110 88 110.5 106 110.5')}" fill="#000" opacity="${t.papel ? 0.05 : t.sombra * 0.4}"/>
    <path d="${inteiro('M106 117.5 C84 117.5 62 117 44 115.5 C40 121 37 127 36 134.2 L106 134.9')}" fill="${t.friso}"/>
    ${dois(`<path d="M50 124.5 C56 123.5 64 123.5 70 124.5 L69 130.5 C63 131.3 56 131.3 51 130.5 Z" fill="${t.papel ? '#fff' : '#0b0d10'}" stroke="${t.papel ? t.traco : '#a9b1bc'}" stroke-width="1.1"/><path d="M22.5 104 C27 105 33 106 38 106.2 L37 110.5 C32 110.3 27 109.5 23 108.5Z" fill="${t.lanterna1}" opacity=".85"/>`)}
    <path d="M84 118 L80 134 M132 118 L128 134 M106 118 V134" stroke="${t.papel ? '#fff' : '#000'}" stroke-opacity=".5" stroke-width="1.2" transform="translate(0 0)"/>
    <g ${fin} stroke-width="1.05"><path d="${TAMPA_T}"/><path d="M57 80.5 C59 86.5 62 95 66 100 M155 80.5 C153 86.5 150 95 146 100" opacity="0"/><path d="M18.5 90 C30 92.5 44 93 57.5 91.5 M193.5 90 C182 92.5 168 93 154.5 91.5"/></g>
    <path d="${inteiro('M106 70.5 C88 70.5 72 70.3 55.5 76 C57 78.5 57.5 81 58 83.5 C74 79 90 78 106 78')}" fill="${t.papel ? '#d9dee5' : t.lanterna2}" stroke="${t.traco}" stroke-width=".8"/>
    <path d="M60 78.5 C76 74.5 92 74.2 106 74.2 C120 74.2 136 74.5 152 78.5" fill="none" stroke="${t.papel ? '#fff' : '#ff8a80'}" stroke-width="1.3" stroke-linecap="round"/>
    ${dois(`<path d="${LANTERNA_T}" fill="url(#${u}l)" stroke="${t.traco}" stroke-width=".9" stroke-linejoin="round"/><path d="M24 74 C32 71.5 42 73 51 81" fill="none" stroke="#fff" stroke-opacity="${t.papel ? 0.95 : 0.6}" stroke-width="1.5" stroke-linecap="round"/>`)}
    ${placa(86, 84.5, 40, 13.5, textoPlaca, t)}` : `
    <g ${fin} stroke-width=".8" opacity=".85"><path d="M68 64 C68 72 71 82 80 89.6 M144 64 C144 72 141 82 132 89.6"/></g>
    <g stroke="${t.papel ? t.traco : '#0a0c10'}" fill="none" stroke-width="1.5" stroke-linecap="round"><path d="M54 58.5 C70 55.5 90 56 105 60"/><path d="M103 60.5 C120 57 140 56 156 58.5"/></g>
    <path d="${inteiro('M106 93.8 C94 93.8 84 93.5 75.5 92.5 C74.5 95.8 77 99.8 81 100.6 C89 101.6 98 101.8 106 101.8')}" fill="${t.grade}" stroke="${t.traco}" stroke-width=".8"/>
    <path d="M79 97.2 Q106 98.6 133 97.2" fill="none" stroke="${t.papel ? '#fff' : '#8b939f'}" stroke-width="1"/>
    <path d="${inteiro('M106 112.5 C88 112.5 72 112 60 111 C56 115 52.5 121 52 127 C68 129 88 129.5 106 129.5')}" fill="${t.grade}" stroke="${t.traco}" stroke-width=".8" stroke-linejoin="round"/>
    <g stroke="${t.papel ? '#fff' : '#454c57'}" stroke-width=".9" stroke-opacity=".75" fill="none"><path d="M58 116.5 Q106 119 154 116.5 M55 120.8 Q106 123.3 157 120.8 M53 125 Q106 127.5 159 125"/></g>
    ${dois(`<path d="M22 106 C29 105.5 38 107.5 45 111.5 C44 117 39.5 121.5 33 122 C27 121.5 23.5 118 22.5 113 Z" fill="${t.grade}" stroke="${t.traco}" stroke-width=".8" stroke-linejoin="round"/><path d="M26 111 C31 110.8 37 112 41 114" fill="none" stroke="${t.papel ? '#fff' : '#dbe5f1'}" stroke-width="1.7" stroke-linecap="round"/>`)}
    <path d="${inteiro('M106 131.6 C76 131.6 48 131 22.5 129.6 C25 133.5 31 134.3 38 134.5 L106 135')}" fill="${t.friso}"/>
    <g ${fin} stroke-width="1.05"><path d="${CAPO_F}"/><path d="M72.5 90 C70.5 95 69 100 63 104 C52 104.5 34 101.5 18 95 M139.5 90 C141.5 95 143 100 149 104 C160 104.5 178 101.5 194 95" opacity=".8"/></g>
    ${dois(`<path d="${FAROL_F}" fill="url(#${u}f)" stroke="${t.traco}" stroke-width=".9" stroke-linejoin="round"/><path d="M24.5 82 C38 85.5 52 89.5 66 91.5" fill="none" stroke="${t.papel ? t.fino : '#7f93ad'}" stroke-width="1.1"/><circle cx="37" cy="89.8" r="2.7" fill="${t.papel ? '#fff' : '#eaf1fa'}" stroke="${t.fino}" stroke-width=".7"/><circle cx="47.5" cy="92.3" r="2.7" fill="${t.papel ? '#fff' : '#eaf1fa'}" stroke="${t.fino}" stroke-width=".7"/>`)}
    ${placa(86, 101.5, 40, 13, textoPlaca, t)}`}
  <path d="${CORPO_F}" fill="none" stroke="${t.traco}" stroke-width="1.65" stroke-linejoin="round"/>`
}

/* ───────────── Zonas e montagem ───────────── */
/** As peças que dá pra tocar em cada vista. O passageiro é o desenho do motorista virado (ver CarroVista). */
export function zonasDoCarro(vista: Vista): Zona[] {
  if (vista === 'motorista' || vista === 'passageiro') {
    const lado = vista === 'motorista' ? 'e' : 'd'
    return [
      ...ZONAS_L.map(([id, d]): Zona => [id === 'capo' ? 'capo' : `${id}-${lado}`, d]),
      ...RODAS.map((x, i): Zona => [`${i ? 'roda_t' : 'roda_f'}-${lado}`, `M${x - 33} ${CY} a33 33 0 1 0 66 0 a33 33 0 1 0 -66 0Z`]),
    ]
  }
  return vista === 'cima' ? ZONAS_C : vista === 'frente' ? ZONAS_F : ZONAS_T
}

export interface OpcoesCarro {
  /** Cor da lataria na tela (hex). No papel é sempre branco, pra caneta aparecer. */
  cor?: string
  papel?: boolean
  /** Texto da placa (frente e traseira). */
  placa?: string
}

const soTexto = (s?: string) => s?.replace(/[^A-Za-z0-9 -]/g, '').slice(0, 8).toUpperCase()

/** O desenho pronto, em SVG. `id` separa as cores de um desenho das de outro na mesma página. */
export function desenhoDoCarro(vista: Vista, id: string, { cor = '#c4c8cc', papel = false, placa: texto }: OpcoesCarro = {}): string {
  const t = tons(cor, papel)
  if (vista === 'motorista') return lateral(t, id)
  if (vista === 'passageiro') return `<g transform="translate(${VISTAS.passageiro.w} 0) scale(-1 1)">${lateral(t, id)}</g>`
  if (vista === 'cima') return cima(t, id)
  return frenteOuTras(t, id, vista === 'traseira', soTexto(lerPlaca(texto).texto))
}
