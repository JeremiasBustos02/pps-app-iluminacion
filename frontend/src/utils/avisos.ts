import { normalizarCelular } from './telefono'

export interface Avisos {
  celular: string
  avisosEmail: boolean
  avisosWhatsapp: boolean
}

/** Los avisos como los espera la API, o null si el celular no es válido. */
export function avisosParaEnviar(a: Avisos) {
  const celular = normalizarCelular(a.celular)
  if (celular === null) return null
  return {
    celular: celular || undefined,
    avisosEmail: a.avisosEmail,
    avisosWhatsapp: a.avisosWhatsapp && celular !== '',
  }
}
