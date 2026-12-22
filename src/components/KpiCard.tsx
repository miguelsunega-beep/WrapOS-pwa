/** Cartão de número do Início. Só mostra ▲/▼ quando existe comparação de verdade. */
interface SparklineProps {
  data: number[]
  positive: boolean
}

function Sparkline({ data, positive }: SparklineProps) {
  if (data.length < 2) return <div className="w-20 h-8" />
  const max   = Math.max(...data, 1)
  const min   = Math.min(...data)
  const range = max - min || 1
  const W = 80, H = 32, PAD = 3

  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * W
      const y = H - PAD - ((v - min) / range) * (H - PAD * 2)
      return `${x},${y}`
    })
    .join(' ')

  const color = positive ? '#34d399' : '#ff6b35'

  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="overflow-visible opacity-80" aria-hidden>
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

interface KpiCardProps {
  label: string
  value: string
  detalhe: string
  variacaoPct?: number
  sparkline?: number[]
  onClick?: () => void
}

export function KpiCard({ label, value, detalhe, variacaoPct, sparkline, onClick }: KpiCardProps) {
  const up = (variacaoPct ?? 0) >= 0

  return (
    <button
      onClick={onClick}
      className="text-left rounded-[14px] p-4 flex flex-col items-stretch transition-colors hover:border-[var(--wrap-border2)] active:scale-[0.99]"
      style={{ background: 'var(--wrap-surface)', border: '1px solid var(--wrap-border)' }}
    >
      <p className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'var(--wrap-muted)' }}>
        {label}
      </p>
      <p className="text-2xl font-bold mt-1.5" style={{ color: 'var(--wrap-text)' }}>{value}</p>
      <div className="flex items-end justify-between mt-auto pt-2 gap-2">
        <div className={`flex items-center gap-1 text-xs font-semibold min-h-[16px] ${up ? 'text-emerald-400' : 'text-red-400'}`}>
          {variacaoPct !== undefined && (
            <span className="whitespace-nowrap">{up ? '▲' : '▼'} {Math.abs(variacaoPct)}%</span>
          )}
          <span className="font-medium text-[12px] leading-tight" style={{ color: 'var(--wrap-muted)' }}>
            {detalhe}
          </span>
        </div>
        {sparkline && (
          <div className="hidden md:block flex-1 min-w-[36px] max-w-[80px]">
            <Sparkline data={sparkline} positive={up} />
          </div>
        )}
      </div>
    </button>
  )
}
