import { useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { componentesApi, hojasRutaApi, luminariasApi, materialesApi, reclamosApi } from '../../api/endpoints'
import { useAviso } from '../../components/avisoContexto'
import { BadgeEstado, BadgePrioridad } from '../../components/Badges'
import { AreaConLimite } from '../../components/AreaConLimite'
import { Cargando, MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Modal } from '../../components/Modal'
import { RespuestaEdea } from '../../components/RespuestaEdea'
import type { EstadoReclamo, ReparacionResponse } from '../../types/api'
import { SIN_CUADRILLA } from '../../utils/cuadrilla'
import { fecha, fechaHora } from '../../utils/format'
import { enlaceComoLlegar } from '../../utils/mapa'
import { useCarga } from '../../utils/useCarga'
import { FotosReclamo } from './FotosReclamo'

function Fila({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <dt className="text-suave">{etiqueta}</dt>
      <dd className="text-right text-sm font-medium">{valor || '—'}</dd>
    </div>
  )
}

/** El mismo tope que valida el backend (Reparacion y ReclamoHistorial, MAX_OBSERVACION). */
const MAX_OBSERVACION = 255

const OPCIONES_ESCALAR: { estado: EstadoReclamo; texto: string }[] = [
  { estado: 'ESPERA_EDEA', texto: 'Espera de conexión / alta EDEA' },
  { estado: 'PENDIENTE', texto: 'Reagendar (devolver a pendientes)' },
]

export default function DetalleReclamo() {
  const id = Number(useParams().id)
  const avisar = useAviso()

  const { datos, error, cargando, recargar } = useCarga(async () => {
    const [paquete, componentes, materiales, hojas] = await Promise.all([
      reclamosApi.paquete(id),
      componentesApi.listar(),
      materialesApi.listar(),
      hojasRutaApi.miHojaDelDia(),
    ])
    const [detalle, historial] = await Promise.all([
      luminariasApi.detalle(paquete.luminaria.id),
      luminariasApi.historial(paquete.luminaria.id).catch(() => null),
    ])
    const enHoja = hojas?.flatMap((h) => h.reclamos).find((r) => r.id === id) ?? null
    return { paquete, componentes, materiales, detalle, historial, enHoja, sinCuadrilla: !hojas }
  }, [id])

  const [componenteId, setComponenteId] = useState('')
  const [materialId, setMaterialId] = useState('')
  const [cantidad, setCantidad] = useState(1)
  const [observacion, setObservacion] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ReparacionResponse | null>(null)

  const [escalarAbierto, setEscalarAbierto] = useState(false)
  const [estadoEscalar, setEstadoEscalar] = useState<EstadoReclamo>('ESPERA_EDEA')
  const [motivo, setMotivo] = useState('')
  const [errorEscalar, setErrorEscalar] = useState<string | null>(null)
  const [escalando, setEscalando] = useState(false)

  const ultimoMantenimiento = useMemo(() => {
    const fechas = (datos?.historial?.reclamos ?? [])
      .flatMap((r) => r.observacionesCuadrilla.map((o) => o.fecha))
      .sort()
    return fechas[fechas.length - 1] ?? null
  }, [datos])

  if (cargando) return <Cargando />
  if (error || !datos)
    return (
      <div className="p-4 md:p-6">
        <MensajeError mensaje={error ?? 'No se pudo cargar el reclamo.'} onReintentar={recargar} />
      </div>
    )

  const { paquete, componentes, materiales, detalle, enHoja, sinCuadrilla } = datos
  const puedeAtender = !!enHoja?.pendienteDeAtencion && !resultado
  // El historial llega del más nuevo al más viejo
  const esperaDesde = paquete.historial.find((h) => h.estadoNuevo === 'ESPERA_EDEA')?.fechaCambio

  const seleccionarComponente = (valor: string) => {
    setComponenteId(valor)
    const c = componentes.find((x) => String(x.id) === valor)
    if (c?.repuesto) setMaterialId(String(c.repuesto.id))
  }

  const cerrarReparacion = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setErrorEnvio(null)
    try {
      const r = await hojasRutaApi.atender(id, {
        observacion: observacion.trim(),
        componentesDanadosIds: componenteId ? [Number(componenteId)] : [],
        materialesUsados: materialId ? [{ materialId: Number(materialId), cantidad }] : [],
      })
      setResultado(r)
    } catch (err) {
      setErrorEnvio(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const escalar = async (e: FormEvent) => {
    e.preventDefault()
    setErrorEscalar(null)
    setEscalando(true)
    try {
      await reclamosApi.cambiarEstado(id, estadoEscalar, motivo.trim())
      setEscalarAbierto(false)
      setMotivo('')
      avisar(estadoEscalar === 'ESPERA_EDEA' ? 'Reclamo escalado a espera de EDEA.' : 'Reclamo devuelto a pendientes.')
      recargar()
    } catch (err) {
      setErrorEscalar(mensajeDeError(err))
    } finally {
      setEscalando(false)
    }
  }

  return (
    <>
      <header className="border-b border-borde bg-superficie px-4 py-4 md:px-6">
        <Link to="/tecnico/hoja-de-ruta" className="mb-3 inline-flex items-center gap-1.5 text-xs text-marca-700 hover:underline">
          <Icono nombre="flechaIzq" width={14} height={14} />
          Volver a hoja de ruta
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-suave">{paquete.numeroSeguimiento}</span>
          <BadgePrioridad prioridad={paquete.tipoReclamo.prioridad} />
          <BadgeEstado estado={resultado?.estadoReclamo ?? paquete.estado} />
        </div>
        <h1 className="mt-1 text-lg font-semibold">{paquete.tipoReclamo.nombre}</h1>
        <p className="text-sm text-suave">
          Luminaria #{paquete.luminaria.id}
          {paquete.luminaria.zona && ` · ${paquete.luminaria.zona}`}
        </p>
        <a
          href={enlaceComoLlegar(detalle.latitud, detalle.longitud)}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-secundario mt-3 min-h-12 w-full sm:w-auto"
        >
          <Icono nombre="pin" />
          Cómo llegar
          <span className="sr-only"> (abre el mapa)</span>
        </a>
      </header>

      <div className="grid gap-5 p-4 md:p-6 lg:grid-cols-2">
        <section className="tarjeta p-5">
          <p className="rotulo mb-2">Datos de la luminaria</p>
          <dl className="divide-y divide-borde/60">
            <Fila etiqueta="Luminaria" valor={`#${detalle.id}`} />
            <Fila etiqueta="Tecnología" valor={[detalle.tecnologia, detalle.potencia].filter(Boolean).join(' ')} />
            <Fila etiqueta="Tipo de instalación" valor={detalle.columna} />
            <Fila etiqueta="Zona" valor={detalle.zonaNombre} />
            <Fila etiqueta="Estado" valor={detalle.estado} />
            <Fila etiqueta="Último mantenimiento" valor={fecha(ultimoMantenimiento)} />
            <Fila etiqueta="Reportado por" valor={paquete.vecino?.nombre ?? 'Vecino (app)'} />
            <Fila etiqueta="Fecha de reclamo" valor={fechaHora(paquete.fecha)} />
          </dl>
          {enHoja?.observacionVecino && (
            <div className="mt-4 rounded-lg bg-fondo px-3 py-2.5 text-sm">
              <p className="rotulo mb-1">Observación del vecino</p>
              {enHoja.observacionVecino}
            </div>
          )}
          <FotosReclamo reclamoId={id} />
          {paquete.historial.length > 0 && (
            <div className="mt-5">
              <p className="rotulo mb-2">Historial de estados</p>
              <ol className="space-y-1.5 text-xs">
                {paquete.historial.map((h, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-suave">{fechaHora(h.fechaCambio)}</span>
                    <span>
                      {h.estadoAnterior ? `${h.estadoAnterior} → ` : ''}
                      <strong>{h.estadoNuevo}</strong>
                      {h.observacion && <span className="text-suave"> · {h.observacion}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        <section className="tarjeta p-5">
          <p className="rotulo mb-4">
            {puedeAtender && paquete.estado === 'ESPERA_EDEA' ? 'Respuesta de EDEA' : 'Registro de diagnóstico'}
          </p>

          {resultado ? (
            <div
              className={`rounded-lg px-4 py-4 text-sm ${
                resultado.estadoReclamo === 'RESUELTO' ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800'
              }`}
            >
              <p className="font-semibold">
                {resultado.estadoReclamo === 'RESUELTO'
                  ? 'Reparación cerrada. El reclamo quedó resuelto.'
                  : 'Reparación registrada. El reclamo quedó en espera de material.'}
              </p>
              {resultado.disponibilidadMateriales?.repuestos.some((r) => !r.disponible) && (
                <ul className="mt-2 list-inside list-disc text-xs">
                  {resultado.disponibilidadMateriales.repuestos
                    .filter((r) => !r.disponible)
                    .map((r) => (
                      <li key={r.componenteId}>
                        Sin stock: {r.material ?? 'repuesto'} ({r.componente})
                      </li>
                    ))}
                </ul>
              )}
              <Link to="/tecnico/hoja-de-ruta" className="btn-primario mt-4 w-full">
                Volver a hoja de ruta
              </Link>
            </div>
          ) : !puedeAtender ? (
            <p className="rounded-lg bg-fondo px-4 py-3 text-sm text-suave">
              {enHoja
                ? 'Este reclamo ya fue atendido.'
                : sinCuadrilla
                  ? SIN_CUADRILLA
                  : 'Este reclamo no está en la hoja de ruta de hoy de tu cuadrilla.'}
            </p>
          ) : paquete.estado === 'ESPERA_EDEA' ? (
            <div className="space-y-4">
              <div className="rounded-lg bg-fondo px-4 py-3 text-sm">
                <p className="font-semibold">Esperando a EDEA desde {fechaHora(esperaDesde)}</p>
                <p className="mt-1 text-suave">El plazo está en pausa. Cuando EDEA responda, registralo acá para poder seguir.</p>
              </div>
              <RespuestaEdea reclamoId={id} numeroSeguimiento={paquete.numeroSeguimiento} onRegistrada={recargar} />
            </div>
          ) : (
            <form onSubmit={cerrarReparacion} className="space-y-4">
              <div>
                <label className="etiqueta" htmlFor="componente">Componente defectuoso</label>
                <select
                  id="componente"
                  className="campo"
                  value={componenteId}
                  onChange={(e) => seleccionarComponente(e.target.value)}
                >
                  <option value="">— Seleccionar —</option>
                  {componentes.map((c) => (
                    <option key={c.id} value={c.id}>{c.nombre}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-[1fr_90px] gap-3">
                <div>
                  <label className="etiqueta" htmlFor="material">Repuesto utilizado</label>
                  <select id="material" className="campo" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
                    <option value="">— Seleccionar del stock —</option>
                    {materiales.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre} ({m.cantidad} disp.)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="etiqueta" htmlFor="cantidad">Cantidad</label>
                  <input
                    id="cantidad"
                    type="number"
                    min={1}
                    className="campo"
                    disabled={!materialId}
                    value={cantidad}
                    onChange={(e) => setCantidad(Math.max(1, Number(e.target.value)))}
                  />
                </div>
              </div>
              <div>
                <label className="etiqueta" htmlFor="observaciones">Observaciones</label>
                <AreaConLimite
                  id="observaciones"
                  className="campo min-h-24 resize-y"
                  maxLength={MAX_OBSERVACION}
                  placeholder="Descripción del trabajo realizado, materiales adicionales, condiciones especiales…"
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value)}
                  required
                />
              </div>
              {errorEnvio && <MensajeError mensaje={errorEnvio} />}
              <button className="btn-primario w-full py-3" disabled={enviando || !observacion.trim()}>
                {enviando ? 'Guardando…' : 'Cerrar reparación'}
              </button>
              {/* El backend solo deja escalar o reagendar lo que está asignado */}
              {paquete.estado === 'ASIGNADO' && (
                <button
                  type="button"
                  onClick={() => setEscalarAbierto(true)}
                  className="block w-full text-center text-sm text-suave underline underline-offset-2 hover:text-tinta"
                >
                  Escalar / Reagendar
                </button>
              )}
            </form>
          )}
        </section>
      </div>

      <Modal titulo="Escalar / Reagendar" abierto={escalarAbierto} onCerrar={() => setEscalarAbierto(false)}>
        <form onSubmit={escalar} className="space-y-4">
          <div className="space-y-2">
            {OPCIONES_ESCALAR.map((o) => (
              <label key={o.estado} className="flex items-center gap-3 text-sm">
                <input
                  type="radio"
                  name="escalar"
                  className="accent-marca-700"
                  checked={estadoEscalar === o.estado}
                  onChange={() => setEstadoEscalar(o.estado)}
                />
                {o.texto}
              </label>
            ))}
          </div>
          <div>
            <label className="etiqueta" htmlFor="motivo">Motivo</label>
            <AreaConLimite
              id="motivo"
              className="campo min-h-20"
              maxLength={MAX_OBSERVACION}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              required
            />
          </div>
          {errorEscalar && <MensajeError mensaje={errorEscalar} />}
          <button className="btn-primario w-full" disabled={escalando || !motivo.trim()}>
            {escalando ? 'Guardando…' : 'Confirmar'}
          </button>
        </form>
      </Modal>
    </>
  )
}
