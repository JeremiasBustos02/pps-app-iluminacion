export const MENSAJE_WHATSAPP = 'Hola, quiero hacer una consulta sobre el alumbrado público'

/**
 * Número argentino como lo pide wa.me: 54, el 9 si es celular y 10 dígitos (código de área + número),
 * sin "+", espacios ni guiones. El 9 es opcional porque WhatsApp Business también admite líneas fijas.
 */
export function esNumeroWhatsapp(numero: string): boolean {
  return /^549?(11|[23]\d)\d{8}$/.test(numero)
}

/** Link al chat con el mensaje ya escrito, o null si el número falta o no es válido. */
export function enlaceWhatsapp(numero?: string, mensaje?: string): string | null {
  const n = numero?.trim() ?? ''
  if (!esNumeroWhatsapp(n)) return null
  return `https://wa.me/${n}?text=${encodeURIComponent(mensaje?.trim() || MENSAJE_WHATSAPP)}`
}
