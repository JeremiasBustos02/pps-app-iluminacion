import { useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { reclamosApi } from '../../api/endpoints'
import { AreaConLimite } from '../../components/AreaConLimite'
import { useAviso } from '../../components/avisoContexto'
import { BadgeEstado, BadgePrioridad, BadgeSinAtender, BadgeVencimiento } from '../../components/Badges'
import { Cargando, MensajeError } from '../../components/Estados'
import { FotosReclamo } from '../../components/FotosReclamo'
import { HistorialReclamo } from '../../components/HistorialReclamo'
import { Icono } from '../../components/Icono'
import { Modal } from '../../components/Modal'
import { RespuestaEdea } from '../../components/RespuestaEdea'
import type { EstadoReclamo, ReclamoPaquete } from '../../types/api'
import { ESTADOS_ABIERTOS, fecha, fechaHora } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

/** El mismo tope que valida el backend (ReclamoHistorial.MAX_OBSERVACION). */
const MAX_MOTIVO = 255

interface Accion {
  destino: EstadoReclamo
  titulo: string
  explicacion: string
  etiqueta: string
  obligatorio: boolean
  confirmar: string
  hecho: string
}

const RECHAZAR: Accion = {
  destino: 'RECHAZADO',
  titulo: 'Rechazar reclamo',
  explicacion: 'El reclamo se da por terminado sin reparar nada. El motivo queda en el historial; el vecino ve el estado, no el motivo.',
  etiqueta: 'Motivo',
  obligatorio: true,
  confirmar: 'Rechazar reclamo',
  hecho: 'El reclamo quedó rechazado.',
}
const DEVOLVER: Accion = {
  destino: 'PENDIENTE',
  titulo: 'Devolver a pendientes',
  explicacion: 'Deja de estar a cargo de la cuadrilla. Después se puede asignar a otra o rechazar.',
  etiqueta: 'Motivo',
  obligatorio: true,
  confirmar: 'Devolver a pendientes',
  hecho: 'El reclamo volvió a pendientes.',
}
const CERRAR: Accion = {
  destino: 'CERRADO',
  titulo: 'Cerrar reclamo',
  explicacion: 'Confirma que el trabajo quedó bien. Un reclamo cerrado no se puede volver a abrir.',
  etiqueta: 'Observación (opcional)',
  obligatorio: false,
  confirmar: 'Cerrar reclamo',
  hecho: 'El reclamo quedó cerrado.',
}

function Fila({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-suave">{etiqueta}</dt>
      <dd className="min-w-0 break-words text-right font-medium">{children || '—'}</dd>
    </div>
  )
}

function Acciones({ paquete: p, onCambio }: { paquete: ReclamoPaquete; onCambio: () => void }) {
  const avisar = useAviso()
  const [accion, setAccion] = useState<Accion | null>(null)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const abrir = (a: Accion) => {
    setMotivo('')
    setError(null)
    setAccion(a)
  }
  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!accion) return
    setEnviando(true)
    setError(null)
    try {
      await reclamosApi.cambiarEstado(p.id, accion.destino, motivo.trim() || 'Cerrado por el administrador')
      setAccion(null)
      avisar(accion.hecho)
      onCambio()
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const boton = (a: Accion) => (
    <button type="button" className="btn-secundario min-h-11 w-full" onClick={() => abrir(a)}>
      {a.titulo}
    </button>
  )
  const asignar = (texto: string) => (
    <Link to={`/admin/hojas-de-ruta/nueva?reclamo=${p.id}`} className="btn-primario min-h-11 w-full">
      {texto}
    </Link>
  )

  return (
    <section aria-labelledby="titulo-acciones" className="tarjeta p-5">
      <h2 id="titulo-acciones" className="rotulo mb-3">Qué se puede hacer</h2>

      {p.sinAtender && (
        <div className="mb-4 flex gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <Icono nombre="alerta" className="mt-px shrink-0" />
          <p>
            <strong>Sin atender.</strong>{' '}
            {p.hojas[0]
              ? `La última hoja fue la del ${fecha(p.hojas[0].fecha)} (${p.hojas[0].cuadrilla}) y ningún técnico lo ve ahora.`
              : 'No está en ninguna hoja de ruta y ningún técnico lo ve.'}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {p.estado === 'PENDIENTE' && (
          <>
            {asignar('Asignar a una hoja de ruta')}
            {boton(RECHAZAR)}
          </>
        )}
        {p.sinAtender && asignar('Reasignar a otra hoja de ruta')}
        {p.estado === 'ASIGNADO' && (
          <>
            {boton(DEVOLVER)}
            <p className="text-xs text-suave">Para rechazarlo, primero devolvelo a pendientes.</p>
          </>
        )}
        {p.estado === 'ESPERA_EDEA' && (
          <>
            <p className="text-sm text-suave">El plazo está en pausa hasta que se registre qué respondió EDEA.</p>
            <RespuestaEdea reclamoId={p.id} numeroSeguimiento={p.numeroSeguimiento} onRegistrada={onCambio} />
          </>
        )}
        {p.estado === 'ESPERA_MATERIAL' && !p.sinAtender && (
          <p className="text-sm text-suave">La cuadrilla lo tiene en una hoja vigente y espera el repuesto.</p>
        )}
        {p.estado === 'RESUELTO' && boton(CERRAR)}
        {(p.estado === 'CERRADO' || p.estado === 'RECHAZADO') && (
          <p className="text-sm text-suave">El reclamo está terminado: no queda nada por hacer.</p>
        )}
      </div>

      <Modal titulo={accion?.titulo ?? ''} abierto={!!accion} onCerrar={() => setAccion(null)}>
        {accion && (
          <form onSubmit={enviar} className="space-y-4">
            <p className="text-sm text-suave">
              <span className="font-mono">{p.numeroSeguimiento}</span>. {accion.explicacion}
            </p>
            <div>
              <label className="etiqueta" htmlFor="motivo">{accion.etiqueta}</label>
              <AreaConLimite
                id="motivo"
                className="campo min-h-20"
                maxLength={MAX_MOTIVO}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                required={accion.obligatorio}
              />
            </div>
            {error && <MensajeError mensaje={error} />}
            <button className="btn-primario min-h-11 w-full" disabled={enviando || (accion.obligatorio && !motivo.trim())}>
              {enviando ? 'Guardando…' : accion.confirmar}
            </button>
          </form>
        )}
      </Modal>
    </section>
  )
}

export default function DetalleReclamoAdmin() {
  const id = Number(useParams().id)
  const { state } = useLocation() as { state: { volverA?: string; hojaId?: number } | null }
  const { datos: p, error, cargando, recargar } = useCarga(() => reclamosApi.paquete(id), [id])

  const volver = (
    <Link
      to={state?.hojaId ? `/admin/hojas-de-ruta/${state.hojaId}` : `/admin/reclamos${state?.volverA ?? ''}`}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm text-marca-700 hover:underline"
    >
      <Icono nombre="flechaIzq" width={16} height={16} />
      {state?.hojaId ? `Volver a la hoja #${state.hojaId}` : 'Volver a reclamos'}
    </Link>
  )

  if (error || !p)
    return (
      <div className="space-y-3 p-4 md:p-6">
        {volver}
        {cargando ? <Cargando /> : <MensajeError mensaje={error ?? 'No se pudo cargar el reclamo.'} onReintentar={recargar} />}
      </div>
    )

  return (
    <>
      <header className="border-b border-borde bg-superficie px-4 py-3 md:px-6">
        {volver}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-suave">{p.numeroSeguimiento}</span>
          <BadgeEstado estado={p.estado} />
          {p.sinAtender && <BadgeSinAtender />}
          <BadgePrioridad prioridad={p.tipoReclamo?.prioridad} />
        </div>
        <h1 className="mt-1 text-lg font-semibold">{p.tipoReclamo?.nombre ?? 'Reclamo'}</h1>
      </header>

      {/* En el celular las acciones van primero */}
      <div className="grid items-start gap-5 p-4 md:p-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5 lg:order-last">
          <Acciones paquete={p} onCambio={recargar} />
          <section aria-labelledby="titulo-hojas" className="tarjeta p-5">
            <h2 id="titulo-hojas" className="rotulo mb-3">Hojas de ruta</h2>
            {p.hojas.length === 0 && <p className="text-sm text-suave">Todavía no estuvo en ninguna.</p>}
            <ul className="space-y-2">
              {p.hojas.map((h) => (
                <li key={h.id} className="rounded-lg border border-borde px-3 py-2.5 text-sm">
                  <Link to={`/admin/hojas-de-ruta/${h.id}`} className="font-medium text-marca-700 underline underline-offset-2">
                    Hoja #{h.id} · {fecha(h.fecha)}
                  </Link>
                  <span className="block break-words text-xs text-suave">
                    {h.cuadrilla} · {h.vigente ? 'Vigente' : 'Ya pasó o la cuadrilla no está activa'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="titulo-datos" className="tarjeta p-5">
          <h2 id="titulo-datos" className="rotulo mb-2">Datos del reclamo</h2>
          <dl className="divide-y divide-borde/60">
            <Fila etiqueta="Luminaria">
              {p.luminaria && `#${p.luminaria.id}${p.luminaria.zona ? ` · ${p.luminaria.zona}` : ''}`}
            </Fila>
            <Fila etiqueta="Tecnología">{p.luminaria?.tipo}</Fila>
            <Fila etiqueta="Reportado por">{p.vecino?.nombre}</Fila>
            <Fila etiqueta="Email">{p.vecino?.email}</Fila>
            <Fila etiqueta="Cargado">{fechaHora(p.fecha)}</Fila>
            <Fila etiqueta="Plazo">
              {p.slaPausado ? (
                'En pausa'
              ) : (
                <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  {fecha(p.fechaEstimadaResolucion)}
                  {ESTADOS_ABIERTOS.includes(p.estado) && <BadgeVencimiento fechaLimite={p.fechaEstimadaResolucion} />}
                </span>
              )}
            </Fila>
          </dl>
          {p.observacionVecino && (
            <div className="mt-4 rounded-lg bg-fondo px-3 py-2.5 text-sm">
              <p className="rotulo mb-1">Observación del vecino</p>
              <p className="break-words">{p.observacionVecino}</p>
            </div>
          )}
          <FotosReclamo reclamoId={id} />
          {p.observacionesCuadrilla.length > 0 && (
            <div className="mt-5">
              <p className="rotulo mb-2">Trabajo de la cuadrilla</p>
              <ul className="space-y-2">
                {p.observacionesCuadrilla.map((o) => (
                  <li key={o.id} className="rounded-lg border border-borde px-3 py-2.5 text-sm">
                    <p className="break-words">{o.observacion}</p>
                    <p className="mt-1 text-xs text-suave">
                      {[fechaHora(o.fecha), o.tecnicos.join(', '), o.componentesAveriados.join(', ')].filter(Boolean).join(' · ')}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <HistorialReclamo historial={p.historial} />
        </section>
      </div>
    </>
  )
}
