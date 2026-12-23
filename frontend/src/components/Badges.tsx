import type { EstadoReclamo } from '../types/api'
import { ESTADO_TEXTO, nivelPrioridad, vencimiento } from '../utils/format'
import { Icono } from './Icono'

const PRIORIDAD_CLASES = {
  ALTA: 'bg-red-50 text-red-700 ring-red-600/15',
  MEDIA: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  BAJA: 'bg-slate-100 text-slate-600 ring-slate-500/15',
} as const

export function BadgePrioridad({ prioridad }: { prioridad: number | null | undefined }) {
  const nivel = nivelPrioridad(prioridad)
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${PRIORIDAD_CLASES[nivel]}`}
    >
      {nivel.charAt(0) + nivel.slice(1).toLowerCase()}
    </span>
  )
}

const ESTADO_CLASES: Record<EstadoReclamo, string> = {
  PENDIENTE: 'bg-amber-50 text-amber-700 ring-amber-600/20 [--punto:var(--color-amber-500)]',
  ASIGNADO: 'bg-marca-50 text-marca-700 ring-marca-600/20 [--punto:var(--color-marca-500)]',
  ESPERA_EDEA: 'bg-red-50 text-red-700 ring-red-600/15 [--punto:var(--color-red-500)]',
  ESPERA_MATERIAL: 'bg-orange-50 text-orange-700 ring-orange-600/20 [--punto:var(--color-orange-500)]',
  RESUELTO: 'bg-green-50 text-green-700 ring-green-600/20 [--punto:var(--color-green-500)]',
  CERRADO: 'bg-slate-100 text-slate-600 ring-slate-500/15 [--punto:var(--color-slate-400)]',
  RECHAZADO: 'bg-slate-100 text-slate-500 ring-slate-500/15 [--punto:var(--color-slate-400)]',
}

/** `texto` reemplaza al nombre del estado donde hace falta uno más preciso. */
export function BadgeEstado({ estado, texto }: { estado: EstadoReclamo; texto?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${ESTADO_CLASES[estado]}`}
    >
      <span className="size-1.5 rounded-full bg-[var(--punto)]" aria-hidden="true" />
      {texto ?? ESTADO_TEXTO[estado]}
    </span>
  )
}

/** Marca los reclamos con el plazo vencido o que vence hoy; si falta más, no muestra nada. */
export function BadgeVencimiento({ fechaLimite }: { fechaLimite: string | null }) {
  const texto = vencimiento(fechaLimite)
  if (!texto) return null
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${
        texto === 'Vencido' ? PRIORIDAD_CLASES.ALTA : PRIORIDAD_CLASES.MEDIA
      }`}
    >
      <Icono nombre="reloj" width={12} height={12} />
      {texto}
    </span>
  )
}

/** El reclamo figura asignado, pero no está en ninguna hoja de hoy en adelante. */
export function BadgeSinAtender() {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
      <Icono nombre="alerta" width={12} height={12} />
      Sin atender
    </span>
  )
}

export function Chip({ tono, children }: { tono: 'ok' | 'bajo' | 'sin'; children: string }) {
  const clases = {
    ok: 'bg-green-50 text-green-700 ring-green-600/20',
    bajo: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    sin: 'bg-red-50 text-red-700 ring-red-600/15',
  }[tono]
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${clases}`}>
      {children}
    </span>
  )
}
