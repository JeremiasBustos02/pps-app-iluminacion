/** Tamaño de cada punto de luz según el acercamiento del mapa. */
export function radioPorZoom(zoom: number) {
  if (zoom >= 18) return 8
  if (zoom >= 17) return 6
  if (zoom >= 16) return 4.5
  if (zoom >= 15) return 3
  return 2
}

/**
 * Link de Google Maps con el recorrido hasta un punto. En el celular abre la aplicación de mapas.
 * Lleva solo las coordenadas de la luminaria: ni el reclamo ni el vecino.
 */
export function enlaceComoLlegar(latitud: number, longitud: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitud}%2C${longitud}`
}

/** Colores de las luces en el mapa del vecino. */
export const COLOR_LUZ_VECINO = { sinAvisos: '#16a34a', reportada: '#d97706' }
