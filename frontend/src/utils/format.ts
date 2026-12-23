import type { ColorLuminaria, EstadoReclamo } from '../types/api'

const fechaFmt = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
const horaFmt = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' })
const fechaLargaFmt = new Intl.DateTimeFormat('es-AR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : d
}

export function fecha(iso: string | null | undefined): string {
  const d = parse(iso)
  return d ? fechaFmt.format(d) : '—'
}

export function fechaHora(iso: string | null | undefined): string {
  const d = parse(iso)
  return d ? `${fechaFmt.format(d)} · ${horaFmt.format(d)}` : '—'
}

export function fechaLarga(iso: string | Date): string {
  const d = typeof iso === 'string' ? parse(iso) : iso
  if (!d) return '—'
  const s = fechaLargaFmt.format(d)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function hoyISO(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Cómo está el plazo de un reclamo, o null si todavía falta o no tiene. */
export function vencimiento(fechaLimite: string | null, ahora = new Date()): 'Vencido' | 'Vence hoy' | null {
  const limite = parse(fechaLimite)
  if (!limite) return null
  if (limite < ahora) return 'Vencido'
  return limite.toDateString() === ahora.toDateString() ? 'Vence hoy' : null
}

export type NivelPrioridad = 'ALTA' | 'MEDIA' | 'BAJA'

export function nivelPrioridad(prioridad: number | null | undefined): NivelPrioridad {
  if (prioridad != null && prioridad >= 3) return 'ALTA'
  if (prioridad === 2) return 'MEDIA'
  return 'BAJA'
}

export function horasATexto(horas: number | null | undefined): string {
  if (horas == null) return '—'
  if (horas < 48) return `${horas} horas`
  const dias = Math.round((horas / 24) * 10) / 10
  return `${dias.toLocaleString('es-AR')} días`
}

export const ESTADO_TEXTO: Record<EstadoReclamo, string> = {
  PENDIENTE: 'Pendiente',
  ASIGNADO: 'Asignado',
  ESPERA_EDEA: 'Espera EDEA',
  ESPERA_MATERIAL: 'Espera material',
  RESUELTO: 'Resuelto',
  CERRADO: 'Cerrado',
  RECHAZADO: 'Rechazado',
}

/** Todavía hay algo para hacer (EstadoReclamo.esActivo en el backend). */
export const ESTADOS_ABIERTOS: EstadoReclamo[] = ['PENDIENTE', 'ASIGNADO', 'ESPERA_EDEA', 'ESPERA_MATERIAL']

export const COLOR_TEXTO: Record<ColorLuminaria | 'GRIS', string> = {
  VERDE: 'Sin reclamo',
  AMARILLO: 'Prioridad media / baja',
  ROJO: 'Alta prioridad / Sin servicio',
  GRIS: 'Zona no urbana',
}

export const COLOR_HEX: Record<ColorLuminaria | 'GRIS', string> = {
  VERDE: '#16a34a',
  AMARILLO: '#ca8a04',
  ROJO: '#dc2626',
  GRIS: '#9ca3af',
}

export function colorVisible(l: { color: ColorLuminaria; marcaGris: boolean }): ColorLuminaria | 'GRIS' {
  if (l.marcaGris && l.color === 'VERDE') return 'GRIS'
  return l.color
}

/** Para el vecino alcanza con saber si la Municipalidad ya está al tanto; la prioridad es un dato interno. */
export function yaReportada(l: { color: ColorLuminaria }): boolean {
  return l.color !== 'VERDE'
}

export function moneda(valor: number | null | undefined): string {
  if (valor == null) return '—'
  return valor.toLocaleString('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 })
}

/** Iniciales (máximo dos) para avatares. */
export function iniciales(nombre: string | undefined) {
  return (nombre ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}
