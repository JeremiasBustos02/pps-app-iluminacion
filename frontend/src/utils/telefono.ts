/**
 * Celulares argentinos en formato internacional (+549 + 10 dígitos). Repite la regla de Telefono.java,
 * que es la que decide: si cambia una, cambiar la otra.
 */
export const ERROR_CELULAR = 'El celular no es válido. Escribilo con código de área, por ejemplo 2262 15-123456'

/** Devuelve el celular como +549XXXXXXXXXX, '' si está vacío o null si no se puede interpretar. */
export function normalizarCelular(celular: string): string | null {
  const texto = celular.trim()
  if (!texto) return ''
  if (!/^\+?[\d\s().-]+$/.test(texto)) return null

  let d = texto.replace(/\D/g, '')
  const internacional = texto.startsWith('+') || d.startsWith('00')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.startsWith('54') && d.length >= 12) d = d.slice(2)
  else if (internacional) return null // otro país

  // 9 (celular desde el exterior) y 0 (larga distancia) no son parte del número
  if (d.startsWith('9')) d = d.slice(1)
  if (d.startsWith('0')) d = d.slice(1)

  // El 15 va después del código de área (2, 3 o 4 dígitos)
  if (d.length === 12) {
    const posicion = (d.startsWith('11') ? [2] : [3, 4]).find((i) => d.startsWith('15', i))
    if (posicion !== undefined) d = d.slice(0, posicion) + d.slice(posicion + 2)
  }
  return /^(11|[23]\d)\d{8}$/.test(d) ? `+549${d}` : null
}
