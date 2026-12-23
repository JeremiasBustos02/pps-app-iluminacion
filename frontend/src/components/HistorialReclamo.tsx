import type { ReclamoPaquete } from '../types/api'
import { ESTADO_TEXTO, fechaHora } from '../utils/format'

/** Cambios de estado de un reclamo, del más nuevo al más viejo. */
export function HistorialReclamo({ historial }: { historial: ReclamoPaquete['historial'] }) {
  if (historial.length === 0) return null
  return (
    <div className="mt-5">
      <p className="rotulo mb-2">Historial de estados</p>
      <ol className="space-y-1.5 text-xs">
        {historial.map((h, i) => (
          <li key={i} className="flex gap-2">
            <span className="shrink-0 font-mono text-suave">{fechaHora(h.fechaCambio)}</span>
            <span className="min-w-0 break-words">
              {/* Una reasignación queda en el historial sin cambiar el estado */}
              {h.estadoAnterior && h.estadoAnterior !== h.estadoNuevo && `${ESTADO_TEXTO[h.estadoAnterior]} → `}
              <strong>{ESTADO_TEXTO[h.estadoNuevo]}</strong>
              {h.observacion && <span className="text-suave"> · {h.observacion}</span>}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
