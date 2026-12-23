import { useId, useState, type FormEvent } from 'react'
import { ApiError, mensajeDeError } from '../api/client'
import { reclamosApi } from '../api/endpoints'
import type { EstadoReclamo } from '../types/api'
import { AreaConLimite } from './AreaConLimite'
import { useAviso } from './avisoContexto'
import { MensajeError } from './Estados'
import { Modal } from './Modal'

/** El mismo tope que valida el backend (ReclamoService.MAX_DETALLE_EDEA). */
const MAX_DETALLE = 200

const AVISO: Partial<Record<EstadoReclamo, string>> = {
  RESUELTO: 'El reclamo quedó resuelto.',
  ASIGNADO: 'El reclamo volvió a la hoja de ruta de la cuadrilla.',
  PENDIENTE: 'El reclamo volvió a pendientes: hay que sumarlo a una hoja de ruta.',
}

/** Los dos caminos para sacar un reclamo de la espera de EDEA. Lo usan el técnico y el administrador. */
export function RespuestaEdea({ reclamoId, numeroSeguimiento, onRegistrada }: {
  reclamoId: number
  numeroSeguimiento: string
  onRegistrada: () => void
}) {
  const avisar = useAviso()
  const idDetalle = useId()
  // null: ventana cerrada
  const [resuelto, setResuelto] = useState<boolean | null>(null)
  const [detalle, setDetalle] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const abrir = (valor: boolean) => {
    setDetalle('')
    setError(null)
    setResuelto(valor)
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (resuelto === null) return
    setEnviando(true)
    setError(null)
    try {
      const { estado } = await reclamosApi.responderEdea(reclamoId, resuelto, detalle.trim())
      setResuelto(null)
      avisar(AVISO[estado] ?? 'Respuesta registrada.')
      onRegistrada()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Otra persona la registró primero: se muestra cómo quedó
        setResuelto(null)
        avisar(err.message)
        onRegistrada()
      } else {
        setError(mensajeDeError(err))
      }
    } finally {
      setEnviando(false)
    }
  }

  const numero = <span className="sr-only"> ({numeroSeguimiento})</span>
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primario min-h-11 flex-1 whitespace-nowrap" onClick={() => abrir(true)}>
          EDEA ya lo resolvió{numero}
        </button>
        <button type="button" className="btn-secundario min-h-11 flex-1 whitespace-nowrap" onClick={() => abrir(false)}>
          EDEA no lo resolvió{numero}
        </button>
      </div>

      <Modal
        titulo={resuelto ? 'EDEA ya lo resolvió' : 'EDEA no lo resolvió'}
        abierto={resuelto !== null}
        onCerrar={() => setResuelto(null)}
      >
        <form onSubmit={enviar} className="space-y-4">
          <p className="text-sm text-suave">
            <span className="font-mono">{numeroSeguimiento}</span>.{' '}
            {resuelto
              ? 'El reclamo queda resuelto, sin reparación ni materiales. Se le avisa al vecino si aceptó recibir avisos.'
              : 'El reclamo vuelve a la cuadrilla si está en una hoja de ruta de hoy o futura. Si no, queda pendiente para sumarlo a otra.'}
          </p>
          <div>
            <label className="etiqueta" htmlFor={idDetalle}>
              {resuelto ? 'Detalle (opcional)' : '¿Qué respondió EDEA?'}
            </label>
            <AreaConLimite
              id={idDetalle}
              className="campo min-h-20"
              maxLength={MAX_DETALLE}
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              required={!resuelto}
            />
          </div>
          {error && <MensajeError mensaje={error} />}
          <button className="btn-primario w-full" disabled={enviando || (!resuelto && !detalle.trim())}>
            {enviando ? 'Guardando…' : 'Confirmar'}
          </button>
        </form>
      </Modal>
    </>
  )
}
