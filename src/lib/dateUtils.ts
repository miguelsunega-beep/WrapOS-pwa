/**
 * "2026-12-22" no fuso do aparelho. Na mão, e não com toLocaleDateString, que monta
 * um formatador por chamada: as telas pedem a data de hoje dezenas de vezes.
 */
export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * Retorna a data local de hoje no formato YYYY-MM-DD (timezone do dispositivo).
 *
 * Por que não usar new Date().toISOString().split('T')[0]?
 * toISOString() sempre retorna UTC. Entre 21h e meia-noite em GMT-3 o resultado
 * é a data do dia seguinte, quebrando todos os filtros que comparam com data local.
 */
export function todayLocal(): string {
  return isoLocal(new Date())
}

/** Momento gravado no banco, curto: "hoje 10:40" ou "22/12 10:40". */
export function quandoFoi(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const dia = isoLocal(d)
  const hora = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  return `${dia === todayLocal() ? 'hoje' : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`} ${hora}`
}

export const diasDesde = (iso: string, hoje: string) =>
  Math.round((new Date(hoje + 'T12:00:00').getTime() - new Date(iso + 'T12:00:00').getTime()) / 86_400_000)

/** "hoje", "há 12 dias", "há 3 meses" */
export function haQuantoTempo(iso: string, hoje: string): string {
  if (!iso) return ''
  const d = diasDesde(iso, hoje)
  if (d <= 0) return 'hoje'
  if (d === 1) return 'ontem'
  if (d < 60) return `há ${d} dias`
  if (d < 365) return `há ${Math.round(d / 30)} meses`
  return d < 730 ? 'há mais de 1 ano' : `há ${Math.floor(d / 365)} anos`
}

export const somarDias = (iso: string, dias: number) => {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + dias)
  return isoLocal(d)
}
