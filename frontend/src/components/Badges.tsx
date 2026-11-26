import type { EstadoReclamo } from '../types/api'
import { ESTADO_TEXTO, nivelPrioridad } from '../utils/format'

const PRIORIDAD_CLASES = {
  ALTA: 'bg-tinta text-white',
  MEDIA: 'bg-slate-500 text-white',
  BAJA: 'bg-slate-200 text-slate-600',
} as const

export function BadgePrioridad({ prioridad }: { prioridad: number | null | undefined }) {
  const nivel = nivelPrioridad(prioridad)
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider ${PRIORIDAD_CLASES[nivel]}`}
    >
      {nivel}
    </span>
  )
}

const ESTADO_CLASES: Record<EstadoReclamo, string> = {
  PENDIENTE: 'bg-amber-100 text-amber-700',
  ASIGNADO: 'bg-marca-100 text-marca-700',
  ESPERA_EDEA: 'bg-red-100 text-red-700',
  ESPERA_MATERIAL: 'bg-orange-100 text-orange-700',
  RESUELTO: 'bg-green-100 text-green-700',
  CERRADO: 'bg-slate-200 text-slate-600',
  RECHAZADO: 'bg-slate-200 text-slate-500',
}

export function BadgeEstado({ estado }: { estado: EstadoReclamo }) {
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${ESTADO_CLASES[estado]}`}
    >
      {ESTADO_TEXTO[estado]}
    </span>
  )
}

export function Chip({ tono, children }: { tono: 'ok' | 'bajo' | 'sin'; children: string }) {
  const clases = {
    ok: 'bg-green-100 text-green-700',
    bajo: 'bg-amber-100 text-amber-700',
    sin: 'bg-red-100 text-red-700',
  }[tono]
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 font-mono text-[9px] font-semibold uppercase ${clases}`}>
      {children}
    </span>
  )
}
