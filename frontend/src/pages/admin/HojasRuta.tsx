import { useEffect, useRef } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { cuadrillasApi, hojasRutaApi } from '../../api/endpoints'
import { Chip } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Paginacion } from '../../components/Paginacion'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { HojaListado } from '../../types/api'
import { fecha, hoyISO } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

type Filtro = 'desde' | 'hasta' | 'cuadrilla' | 'pagina'

function Pendientes({ h }: { h: HojaListado }) {
  if (h.reclamos === 0) return <>—</>
  if (h.pendientes === 0) return <Chip tono="ok">Completa</Chip>
  // En una hoja que ya pasó, lo pendiente quedó sin hacer
  return <Chip tono={h.vigente ? 'bajo' : 'sin'}>{`${h.pendientes} sin terminar`}</Chip>
}

const cuantos = (n: number) => `${n} ${n === 1 ? 'reclamo' : 'reclamos'}`

/** Los filtros viven en la dirección, como en Reclamos. */
export default function HojasRuta() {
  const [params, setParams] = useSearchParams()
  const { search } = useLocation()
  const contador = useRef<HTMLParagraphElement>(null)

  const valor = (f: Filtro) => params.get(f) ?? ''
  const pagina = Math.max(1, Number(valor('pagina')) || 1)
  const hoy = hoyISO()
  const deHoyEnAdelante = valor('desde') === hoy && !valor('hasta')

  /** Cambia filtros y, salvo que se pida una página, vuelve a la primera. */
  const cambiar = (cambios: Partial<Record<Filtro, string>>) =>
    setParams(
      (previos) => {
        const p = new URLSearchParams(previos)
        p.delete('pagina')
        for (const [k, v] of Object.entries(cambios)) {
          if (v) p.set(k, v)
          else p.delete(k)
        }
        return p
      },
      { replace: true },
    )

  const cuadrillas = useCarga(() => cuadrillasApi.listar())
  const { datos, error, cargando, recargar } = useCarga(
    () =>
      hojasRutaApi.listar(
        { desde: valor('desde'), hasta: valor('hasta'), cuadrillaId: Number(valor('cuadrilla')) || undefined },
        pagina,
      ),
    [search],
  )

  // Una página que ya no existe (dirección guardada, hojas borradas)
  useEffect(() => {
    if (datos && datos.total > 0 && datos.items.length === 0) cambiar({ pagina: String(datos.totalPaginas) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos])

  const irAPagina = (n: number) => {
    cambiar({ pagina: n > 1 ? String(n) : '' })
    contador.current?.focus()
  }
  const hayFiltros = (['desde', 'hasta', 'cuadrilla'] as const).some((f) => valor(f))
  const items = datos?.items ?? []
  const detalle = (h: HojaListado) => ({ to: `/admin/hojas-de-ruta/${h.id}`, state: { volverA: search } })

  return (
    <>
      <EncabezadoPagina titulo="Hojas de ruta" subtitulo="Qué se le asignó a cada cuadrilla y qué falta terminar">
        <Link to="/admin/hojas-de-ruta/nueva" className="btn-primario min-h-11">
          <Icono nombre="mas" width={16} height={16} />
          Nueva hoja
        </Link>
      </EncabezadoPagina>

      <div className="p-4 md:p-6">
        <div className="tarjeta mb-4 grid grid-cols-2 items-end gap-3 p-4 lg:grid-cols-[2fr_1fr_1fr_auto]">
          <div className="col-span-2 lg:col-span-1">
            <label className="etiqueta" htmlFor="filtro-cuadrilla">Cuadrilla</label>
            <select id="filtro-cuadrilla" className="campo min-h-11" value={valor('cuadrilla')}
              onChange={(e) => cambiar({ cuadrilla: e.target.value })}>
              <option value="">Todas las cuadrillas</option>
              {(cuadrillas.datos ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="etiqueta" htmlFor="filtro-desde">Desde</label>
            <input id="filtro-desde" type="date" className="campo min-h-11" max={valor('hasta') || undefined}
              value={valor('desde')} onChange={(e) => cambiar({ desde: e.target.value })} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="filtro-hasta">Hasta</label>
            <input id="filtro-hasta" type="date" className="campo min-h-11" min={valor('desde') || undefined}
              value={valor('hasta')} onChange={(e) => cambiar({ hasta: e.target.value })} />
          </div>
          <button
            type="button"
            aria-pressed={deHoyEnAdelante}
            className={`btn-secundario col-span-2 min-h-11 lg:col-span-1 ${deHoyEnAdelante ? 'ring-2 ring-marca-600' : ''}`}
            onClick={() => cambiar({ desde: deHoyEnAdelante ? '' : hoy, hasta: '' })}
          >
            De hoy en adelante
          </button>
        </div>

        <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p ref={contador} tabIndex={-1} role="status" className="text-sm text-suave outline-none">
            {cargando
              ? 'Buscando…'
              : datos && !error && `${datos.total.toLocaleString('es-AR')} ${datos.total === 1 ? 'hoja de ruta' : 'hojas de ruta'}`}
          </p>
          {hayFiltros && (
            <button type="button" className="btn-secundario min-h-11" onClick={() => setParams({}, { replace: true })}>
              Limpiar filtros
            </button>
          )}
        </div>

        {error ? (
          <MensajeError mensaje={error} onReintentar={recargar} />
        ) : !datos ? (
          <Cargando />
        ) : items.length === 0 ? (
          <div className="tarjeta">
            <Vacio>{hayFiltros ? 'Ninguna hoja de ruta coincide con los filtros.' : 'Todavía no hay hojas de ruta.'}</Vacio>
          </div>
        ) : (
          <div aria-busy={cargando} className={cargando ? 'opacity-60 transition-opacity' : undefined}>
            <ul className="space-y-3 lg:hidden">
              {items.map((h) => (
                <li key={h.id} className="tarjeta relative p-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {h.vigente && <Chip tono="ok">Vigente</Chip>}
                    <Pendientes h={h} />
                  </div>
                  {/* El enlace cubre toda la tarjeta */}
                  <Link {...detalle(h)} className="mt-2 block break-words text-sm font-semibold after:absolute after:inset-0">
                    Hoja #{h.id} · {fecha(h.fecha)}
                    <span className="block text-xs font-normal text-suave">{h.cuadrilla} · {cuantos(h.reclamos)}</span>
                  </Link>
                </li>
              ))}
            </ul>

            <div className="tarjeta hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <caption className="sr-only">Hojas de ruta</caption>
                <thead>
                  <tr className="border-b border-borde bg-marca-50/70 text-left">
                    {['Hoja', 'Fecha', 'Cuadrilla', 'Reclamos', 'Pendientes'].map((t) => (
                      <th key={t} scope="col" className="rotulo px-4 py-3">{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/70">
                  {items.map((h) => (
                    <tr key={h.id}>
                      <td className="px-4 py-3">
                        <Link {...detalle(h)} className="font-medium text-marca-700 underline underline-offset-2">
                          Hoja #{h.id}
                        </Link>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          {fecha(h.fecha)}
                          {h.vigente && <Chip tono="ok">Vigente</Chip>}
                        </span>
                      </td>
                      <td className="px-4 py-3">{h.cuadrilla}</td>
                      <td className="px-4 py-3 tabular-nums">{h.reclamos}</td>
                      <td className="px-4 py-3"><Pendientes h={h} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Paginacion pagina={datos.pagina} totalPaginas={datos.totalPaginas} onCambiar={irAPagina} />
          </div>
        )}
      </div>
    </>
  )
}
