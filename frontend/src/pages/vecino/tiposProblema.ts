import type { NombreIcono } from '../../components/Icono'
import type { TipoReclamo } from '../../types/api'

interface Presentacion {
  /** Cómo lo dice un vecino. En los paneles internos se sigue viendo el nombre del catálogo. */
  nombre: string
  icono: NombreIcono
  /** Única ayuda de la observación. */
  ejemplo: string
}

/**
 * Presentación de cada tipo de reclamo en las pantallas del vecino, según su nombre en el catálogo. El
 * orden viene de la base. Un tipo que no figure usa su propio nombre y los valores genéricos.
 */
const POR_NOMBRE: Record<string, Presentacion> = {
  'Luminaria apagada': {
    nombre: 'Luz apagada o quemada',
    icono: 'focoApagado',
    ejemplo: 'Ej.: no prende desde el lunes',
  },
  'Parpadeo intermitente': {
    nombre: 'La luz parpadea',
    icono: 'parpadeo',
    ejemplo: 'Ej.: parpadea toda la noche',
  },
  'Caída de rama': {
    nombre: 'Rama caída',
    icono: 'rama',
    ejemplo: 'Ej.: tapa la vereda',
  },
  'Poste dañado o caído': {
    nombre: 'Poste caído o dañado',
    icono: 'poste',
    ejemplo: 'Ej.: está inclinado hacia la calle',
  },
  'Cableado expuesto': {
    nombre: 'Cables sueltos',
    icono: 'rayo',
    ejemplo: 'Ej.: cuelgan sobre la vereda',
  },
  'Corte de luz general': {
    nombre: 'Toda la zona sin luz',
    icono: 'enchufe',
    ejemplo: 'Ej.: tampoco hay luz en las casas',
  },
  Otro: {
    nombre: 'Otro problema',
    icono: 'puntos',
    ejemplo: 'Contanos qué pasa',
  },
}

export function presentacionDe(nombreCatalogo: string): Presentacion {
  return POR_NOMBRE[nombreCatalogo] ?? { nombre: nombreCatalogo, icono: 'alerta', ejemplo: 'Contanos qué pasa' }
}

const PRIORIDAD_ALTA = 3

/** Rojo: hay riesgo para las personas. Ámbar: informativo. Los tipos nuevos de prioridad alta van en rojo. */
export function avisoDe(tipo: TipoReclamo): 'peligro' | 'red' | null {
  if (tipo.nombre === 'Corte de luz general') return 'red'
  return tipo.prioridad >= PRIORIDAD_ALTA ? 'peligro' : null
}
