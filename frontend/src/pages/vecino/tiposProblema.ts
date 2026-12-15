import type { NombreIcono } from '../../components/Icono'
import type { TipoReclamo } from '../../types/api'

/**
 * Presentación de cada tipo de reclamo en la pantalla del vecino. La descripción y el orden vienen
 * de la base; acá solo va lo visual. Un tipo que no figure usa los valores genéricos.
 */
const POR_NOMBRE: Record<string, { icono: NombreIcono; ejemplo: string }> = {
  'Luminaria apagada': {
    icono: 'focoApagado',
    ejemplo: 'Desde cuándo está apagada y si las de al lado funcionan.',
  },
  'Parpadeo intermitente': {
    icono: 'parpadeo',
    ejemplo: 'Cada cuánto parpadea y en qué horario lo notaste.',
  },
  'Caída de rama': {
    icono: 'rama',
    ejemplo: 'Si la rama toca los cables y si obstruye la vereda o la calle.',
  },
  'Poste dañado o caído': {
    icono: 'poste',
    ejemplo: 'Si está inclinado o en el suelo y si corta el paso.',
  },
  'Cableado expuesto': {
    icono: 'rayo',
    ejemplo: 'A qué altura están los cables y si echan chispas.',
  },
  'Corte de luz general': {
    icono: 'enchufe',
    ejemplo: 'Qué cuadras están sin luz y si las casas también se quedaron sin luz.',
  },
  Otro: {
    icono: 'puntos',
    ejemplo: 'Qué está pasando y desde cuándo.',
  },
}

const GENERICO = { icono: 'alerta' as NombreIcono, ejemplo: 'Desde cuándo pasa y alguna referencia para ubicar el lugar.' }

export function presentacionDe(tipo: TipoReclamo | undefined) {
  return (tipo && POR_NOMBRE[tipo.nombre]) || GENERICO
}

const PRIORIDAD_ALTA = 3

/** Rojo: hay riesgo para las personas. Ámbar: informativo. Los tipos nuevos de prioridad alta van en rojo. */
export function avisoDe(tipo: TipoReclamo): 'peligro' | 'red' | null {
  if (tipo.nombre === 'Corte de luz general') return 'red'
  return tipo.prioridad >= PRIORIDAD_ALTA ? 'peligro' : null
}

/**
 * Plazo mínimo que se le muestra al vecino antes de enviar. Repite la base de TiempoEstimadoService
 * (prioridad y zona rural); el backend suma además la carga de las cuadrillas al crear el reclamo.
 */
export function horasMinimas(tipo: TipoReclamo, zonaRural: boolean) {
  const base = tipo.prioridad === 3 ? 24 : tipo.prioridad === 2 ? 72 : 168
  return base + (zonaRural ? 24 : 0)
}
