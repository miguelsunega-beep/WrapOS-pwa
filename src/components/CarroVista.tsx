import { memo, useId, useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react'
import { VISTAS, claridade, desenhoDoCarro, zonasDoCarro, type OpcoesCarro, type Vista } from '../lib/carroArte'
import { codigosDasMarcas, marcasPorTipo, nomeParte, tipoMarca, type Marca } from '../lib/checklist'

const Arte = memo(function Arte({ vista, cor, papel, placa }: { vista: Vista } & OpcoesCarro) {
  const id = `c${useId().replace(/\W/g, '')}`
  const svg = useMemo(() => desenhoDoCarro(vista, id, { cor, papel, placa }), [vista, id, cor, papel, placa])
  // Desenho nosso (carroArte.ts); a placa, único texto de fora, entra já limpa
  return <g dangerouslySetInnerHTML={{ __html: svg }} />
})

interface Props extends OpcoesCarro {
  vista: Vista
  /** Todas as marcas do checklist: cada vista mostra as suas, com o mesmo código em todo lugar. */
  marcas?: Marca[]
  escolhida?: string | null
  /** Raio da bolinha, na medida do desenho. */
  raio?: number
  onTocar?: (p: { v: Vista; x: number; y: number; parte: string }) => void
  onMarca?: (id: string) => void
  className?: string
}

/** Um lado do carro. Na tela dá pra tocar nas peças; no papel é só o desenho com as marcas. */
export function CarroVista({ vista, marcas = [], escolhida, raio = 11.5, onTocar, onMarca, className, ...arte }: Props) {
  const { w, h } = VISTAS[vista]
  const inicio = useRef<[number, number] | null>(null)
  const codigos = codigosDasMarcas(marcas)
  const daqui = marcas.map((m, i) => ({ ...m, codigo: codigos[i] })).filter(m => m.v === vista)
  const acesa = daqui.find(m => m.id === escolhida)?.parte
  const corMarca = arte.papel ? '#15171a' : '#cf2a1f'

  const tocar = (e: MouseEvent<SVGSVGElement>) => {
    if (!onTocar) return
    if (inicio.current && Math.abs(e.clientX - inicio.current[0]) > 14) return // foi arrastar, não tocar
    if ((e.target as Element).closest('[data-marca]')) return
    const svg = e.currentTarget
    // Dedo caiu do lado da peça (retrovisor, farol): vale a mais perto
    let peca = (e.target as Element).closest('[data-parte]')
    for (let r = 6; !peca && r <= 30; r += 6) {
      for (let a = 0; !peca && a < 12; a++) {
        const perto = document.elementFromPoint(e.clientX + r * Math.cos(a * Math.PI / 6), e.clientY + r * Math.sin(a * Math.PI / 6))?.closest('[data-parte]')
        if (perto && svg.contains(perto)) peca = perto
      }
    }
    if (!peca) return
    const q = svg.getBoundingClientRect()
    onTocar({ v: vista, x: Math.round((e.clientX - q.left) / q.width * w), y: Math.round((e.clientY - q.top) / q.height * h), parte: peca.getAttribute('data-parte')! })
  }

  const zonas = onTocar && zonasDoCarro(vista).map(([id, d], i) => <path key={i} d={d} data-parte={id} className={`carro-zona ${acesa === id ? 'acesa' : ''}`} />)
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`} className={className} role={onTocar ? 'group' : 'img'}
      aria-label={`${VISTAS[vista].nome}. ${daqui.length ? marcasPorTipo(daqui).map(t => `${t.nome}: ${t.lugares}`).join('. ') : 'Sem marcas'}`}
      onClick={tocar} onPointerDown={e => { inicio.current = [e.clientX, e.clientY] }}
      style={{
        display: 'block', cursor: onTocar ? 'pointer' : undefined, touchAction: onTocar ? 'pan-y' : undefined, userSelect: 'none', WebkitUserSelect: 'none', WebkitTapHighlightColor: 'transparent',
        // Lataria clara acende na cor da loja; escura ou forte acende em branco
        ['--carro-realce' as string]: claridade(arte.cor ?? '#c4c8cc') > 0.6 ? 'rgb(var(--wrap-accent-fundo-rgb) / 0.24)' : 'rgb(255 255 255 / 0.34)',
      }}
    >
      <Arte vista={vista} {...arte} />
      {vista === 'passageiro' ? <g transform={`translate(${w} 0) scale(-1 1)`}>{zonas}</g> : zonas}
      {daqui.map(m => (
        <g
          key={m.id} data-marca={m.codigo} className="marca-no-carro" style={{ cursor: onMarca ? 'pointer' : undefined }}
          {...(onMarca && {
            role: 'button', tabIndex: 0, 'aria-pressed': m.id === escolhida, 'aria-label': `${m.codigo}, ${tipoMarca(m.tipo).nome}: ${nomeParte(m.parte)}`,
            onClick: () => { onMarca(m.id) },
            onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onMarca(m.id) } },
          })}
        >
          {onMarca && <circle cx={m.x} cy={m.y} r={raio * 1.5} fill="transparent" />}
          {m.id === escolhida && <circle cx={m.x} cy={m.y} r={raio * 1.42} fill="none" stroke="var(--wrap-accent-fundo)" strokeWidth={raio * 0.22} />}
          <circle cx={m.x} cy={m.y} r={raio} fill={corMarca} stroke="#ffffff" strokeWidth={raio * 0.17} />
          <text x={m.x} y={m.y + raio * 0.36} textAnchor="middle" fontSize={raio * (m.codigo.length > 2 ? 0.82 : 1)} fontWeight={800} fill="#ffffff" fontFamily="Manrope, system-ui, sans-serif">{m.codigo}</text>
        </g>
      ))}
    </svg>
  )
}
