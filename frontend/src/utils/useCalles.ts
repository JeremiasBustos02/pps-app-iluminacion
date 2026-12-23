import { useEffect, useState } from 'react'
import archivo from '../datos/calles-loberia.json?url'
import type { LuminariaMapa } from '../types/api'
import { cercaDe, prepararCalles, type Calle } from './calles'

let pedido: Promise<Calle[]> | null = null

/** Baja el archivo de calles una sola vez. Si falla, el próximo pedido lo intenta de nuevo. */
export function cargarCalles(): Promise<Calle[]> {
  pedido ??= fetch(archivo)
    .then((r) => {
      if (!r.ok) throw new Error(`No se pudo bajar el archivo de calles (${r.status})`)
      return r.json()
    })
    .then(prepararCalles)
    .catch((e) => {
      pedido = null
      throw e
    })
  return pedido
}

/** Luces halladas por su dirección: en una esquina, el reclamo la tiene que nombrar igual que la búsqueda. */
const buscadas = new Map<number, string>()
export const recordarDireccion = (luminariaId: number, direccion: string) => buscadas.set(luminariaId, direccion)

/** "Cerca de España 202", o null mientras no se sabe o si no hay ninguna calle cerca. */
export function useCercaDe(luz: Pick<LuminariaMapa, 'id' | 'latitud' | 'longitud'> | null): string | null {
  const [calles, setCalles] = useState<Calle[] | null>(null)
  useEffect(() => {
    let activo = true
    // Sin el archivo se sigue mostrando la zona
    cargarCalles().then((c) => activo && setCalles(c), () => {})
    return () => {
      activo = false
    }
  }, [])
  const direccion = luz && (buscadas.get(luz.id) ?? (calles && cercaDe(calles, luz)))
  return direccion ? `Cerca de ${direccion}` : null
}
