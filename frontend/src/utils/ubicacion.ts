import { latLng } from 'leaflet'
import type { LuminariaMapa } from '../types/api'

/** Más lejos que esto de cualquier luz, la persona no está en el partido. */
const LEJOS_METROS = 3000
/** Con más error que esto, el punto no sirve para reconocer la cuadra. */
const IMPRECISA_METROS = 300

export type ResultadoUbicacion =
  | { punto: [number, number]; precision: number; mensaje: string }
  | { punto: null; mensaje: string }

/**
 * Pide la ubicación al dispositivo una sola vez. Se usa para centrar el mapa y nada más: no se guarda ni se
 * manda al servidor. No elige una luz: el error del GPS alcanza para confundirla con la de al lado.
 */
export function pedirUbicacion(luces: LuminariaMapa[]): Promise<ResultadoUbicacion> {
  return new Promise((resolver) => {
    const falla = (mensaje: string) => resolver({ punto: null, mensaje })
    if (!navigator.geolocation) return falla('Tu teléfono no comparte la ubicación. Mové el mapa hasta tu calle.')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const aca = latLng(coords.latitude, coords.longitude)
        if (!luces.some((l) => aca.distanceTo([l.latitud, l.longitud]) <= LEJOS_METROS)) {
          return falla('Parece que no estás en Lobería. Mové el mapa hasta la luz.')
        }
        resolver({
          punto: [coords.latitude, coords.longitude],
          precision: coords.accuracy,
          mensaje:
            coords.accuracy > IMPRECISA_METROS
              ? 'Estás por esta zona. Mové el mapa y tocá la luz.'
              : 'Estás acá. Tocá la luz que no anda.',
        })
      },
      (e) =>
        falla(
          e.code === e.PERMISSION_DENIED
            ? 'No diste permiso para ver tu ubicación. Mové el mapa hasta tu calle.'
            : 'No pudimos ubicarte. Probá de nuevo o mové el mapa.',
        ),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    )
  })
}
