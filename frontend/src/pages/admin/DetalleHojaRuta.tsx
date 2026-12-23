import { Link, useLocation, useParams } from 'react-router-dom'
import { hojasRutaApi } from '../../api/endpoints'
import { BadgePrioridad, Chip } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { MarcasReclamo, PlazoReclamo } from '../../components/ResumenReclamo'
import type { ReclamoDeHoja } from '../../types/api'
import { fecha, fechaLarga } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

/** A qué hoja se lo reasignó después de esta. */
function PasoA({ r }: { r: ReclamoDeHoja }) {
  if (!r.pasoA) return null
  return (
    <span className="mt-1.5 block text-xs text-suave">
      Pasó a la{' '}
      {/* Por encima del enlace que cubre la tarjeta */}
      <Link to={`/admin/hojas-de-ruta/${r.pasoA.id}`} className="relative z-10 text-marca-700 underline underline-offset-2">
        hoja #{r.pasoA.id}
      </Link>{' '}
      ({fecha(r.pasoA.fecha)} · {r.pasoA.cuadrilla})
    </span>
  )
}

export default function DetalleHojaRuta() {
  const id = Number(useParams().id)
  const { state } = useLocation() as { state: { volverA?: string } | null }
  const { datos, error, cargando, recargar } = useCarga(() => hojasRutaApi.detalle(id), [id])

  const volver = (
    <Link
      to={`/admin/hojas-de-ruta${state?.volverA ?? ''}`}
      className="inline-flex min-h-11 items-center gap-1.5 text-sm text-marca-700 hover:underline"
    >
      <Icono nombre="flechaIzq" width={16} height={16} />
      Volver a hojas de ruta
    </Link>
  )

  // Al pasar de una hoja a otra no se muestra la anterior mientras carga
  if (error || !datos || datos.hoja.id !== id)
    return (
      <div className="space-y-3 p-4 md:p-6">
        {volver}
        {cargando ? <Cargando /> : <MensajeError mensaje={error ?? 'No se pudo cargar la hoja de ruta.'} onReintentar={recargar} />}
      </div>
    )

  const { hoja, reclamos } = datos
  const detalle = (r: ReclamoDeHoja) => ({ to: `/admin/reclamos/${r.id}`, state: { hojaId: id } })

  return (
    <>
      <header className="border-b border-borde bg-superficie px-4 py-3 md:px-6">
        {volver}
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold">Hoja de ruta #{hoja.id}</h1>
          {hoja.vigente && <Chip tono="ok">Vigente</Chip>}
        </div>
        <p className="mt-0.5 break-words text-sm text-suave">{fechaLarga(hoja.fecha)} · {hoja.cuadrilla}</p>
      </header>

      <div className="p-4 md:p-6">
        <p className="mb-3 text-sm text-suave">
          {hoja.reclamos} {hoja.reclamos === 1 ? 'reclamo' : 'reclamos'}
          {hoja.reclamos > 0 && (hoja.pendientes > 0 ? ` · ${hoja.pendientes} sin terminar` : ' · No queda nada pendiente')}
        </p>

        {reclamos.length === 0 ? (
          <div className="tarjeta"><Vacio>Esta hoja no tiene reclamos.</Vacio></div>
        ) : (
          <>
            <ul className="space-y-3 lg:hidden">
              {reclamos.map((r) => (
                <li key={r.id} className="tarjeta relative p-4">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <MarcasReclamo r={r} />
                    <BadgePrioridad prioridad={r.prioridad} />
                  </span>
                  <Link {...detalle(r)} className="mt-2 block text-sm font-semibold after:absolute after:inset-0">
                    {r.tipoReclamoNombre}
                    <span className="block font-mono text-xs font-normal text-marca-700">{r.numeroSeguimiento}</span>
                  </Link>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-suave">Luminaria</dt>
                    <dd>#{r.luminariaId}{r.zona && ` · ${r.zona}`}</dd>
                    <dt className="text-suave">Vecino</dt>
                    <dd className="break-words">{r.usuarioNombre ?? '—'}</dd>
                    <dt className="text-suave">Plazo</dt>
                    <dd><PlazoReclamo r={r} /></dd>
                  </dl>
                  <PasoA r={r} />
                </li>
              ))}
            </ul>

            <div className="tarjeta hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[760px] text-sm">
                <caption className="sr-only">Reclamos de la hoja de ruta</caption>
                <thead>
                  <tr className="border-b border-borde bg-marca-50/70 text-left">
                    {['Reclamo', 'Estado', 'Ubicación', 'Vecino', 'Plazo'].map((t) => (
                      <th key={t} scope="col" className="rotulo px-4 py-3">{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/70">
                  {reclamos.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3">
                        <Link {...detalle(r)} className="font-mono text-xs text-marca-700 underline underline-offset-2">
                          {r.numeroSeguimiento}
                        </Link>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 font-medium">
                          {r.tipoReclamoNombre}
                          <BadgePrioridad prioridad={r.prioridad} />
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <MarcasReclamo r={r} />
                        <PasoA r={r} />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        #{r.luminariaId}
                        {r.zona && <span className="block text-suave">{r.zona}</span>}
                      </td>
                      <td className="px-4 py-3 text-xs">{r.usuarioNombre ?? '—'}</td>
                      <td className="px-4 py-3 text-xs tabular-nums"><PlazoReclamo r={r} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  )
}
