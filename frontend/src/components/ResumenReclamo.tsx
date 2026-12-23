import type { ReclamoListado } from '../types/api'
import { ESTADOS_ABIERTOS, fecha } from '../utils/format'
import { BadgeEstado, BadgeSinAtender, BadgeVencimiento } from './Badges'

export function MarcasReclamo({ r }: { r: ReclamoListado }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <BadgeEstado estado={r.estado} />
      {r.sinAtender && <BadgeSinAtender />}
    </span>
  )
}

export function PlazoReclamo({ r }: { r: ReclamoListado }) {
  if (r.estado === 'ESPERA_EDEA') return <>En pausa desde el {fecha(r.slaPausadoDesde)}</>
  if (!ESTADOS_ABIERTOS.includes(r.estado)) return <>—</>
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {fecha(r.fechaEstimadaResolucion)}
      <BadgeVencimiento fechaLimite={r.fechaEstimadaResolucion} />
    </span>
  )
}
