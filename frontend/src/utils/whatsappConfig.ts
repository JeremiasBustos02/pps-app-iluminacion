import { enlaceWhatsapp } from './whatsapp'

/** Chat con la municipalidad según las variables de entorno; null si no está configurado. */
export const ENLACE_WHATSAPP = enlaceWhatsapp(
  import.meta.env.VITE_WHATSAPP_NUMERO,
  import.meta.env.VITE_WHATSAPP_MENSAJE,
)

/** Clases que le dejan lugar al botón flotante: solo se aplican si el botón se muestra. */
export const siHayWhatsapp = (clases: string) => (ENLACE_WHATSAPP ? clases : '')
