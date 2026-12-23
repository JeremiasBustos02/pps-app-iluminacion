import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { reclamosApi, zonasApi } from '../../api/endpoints'
import { BadgeEstado, BadgePrioridad, BadgeSinAtender, BadgeVencimiento } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Paginacion } from '../../components/Paginacion'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { EstadoReclamo, OrdenReclamos, ReclamoListado } from '../../types/api'
import { ESTADO_TEXTO, ESTADOS_ABIERTOS, fecha } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

const TODOS_LOS_ESTADOS = Object.keys(ESTADO_TEXTO) as EstadoReclamo[]

/** Los filtros viven en la dirección: se conservan al volver del detalle y al recargar. */
type Filtro = 'estado' | 'zona' | 'desde' | 'hasta' | 'vencidos' | 'sinAtender' | 'texto' | 'orden' | 'pagina'

/** Acceso directo con su cantidad. Queda a la vista aunque la lista esté filtrada por otra cosa. */
function Atajo({ texto, ayuda, cantidad, activo, urgente, onClick }: {
  texto: string
  ayuda: string
  cantidad: number | undefined
  activo: boolean
  urgente?: boolean
  onClick: () => void
}) {
  const alerta = urgente && !!cantidad
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`flex min-h-11 flex-col items-start gap-x-3 rounded-2xl border px-3 py-2.5 text-left transition sm:flex-row sm:items-center sm:px-4 sm:py-3 ${
        activo ? 'border-marca-600 ring-2 ring-marca-600' : alerta ? 'border-red-600' : 'border-borde hover:border-slate-300'
      } ${alerta ? 'bg-red-50' : 'bg-superficie'}`}
    >
      <span className={`text-2xl font-bold tabular-nums ${alerta ? 'text-red-700' : ''}`}>{cantidad ?? '—'}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{texto}</span>
        <span className="hidden text-xs text-suave sm:block">{ayuda}</span>
      </span>
    </button>
  )
}

function Marcas({ r }: { r: ReclamoListado }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <BadgeEstado estado={r.estado} />
      {r.sinAtender && <BadgeSinAtender />}
    </span>
  )
}

function Plazo({ r }: { r: ReclamoListado }) {
  if (r.estado === 'ESPERA_EDEA') return <>En pausa desde el {fecha(r.slaPausadoDesde)}</>
  if (!ESTADOS_ABIERTOS.includes(r.estado)) return <>—</>
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {fecha(r.fechaEstimadaResolucion)}
      <BadgeVencimiento fechaLimite={r.fechaEstimadaResolucion} />
    </span>
  )
}

const hojaTexto = (r: ReclamoListado) => (r.hoja ? `${r.hoja.cuadrilla} · ${fecha(r.hoja.fecha)}` : 'Sin hoja')

export default function Reclamos() {
  const [params, setParams] = useSearchParams()
  const { search } = useLocation()
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false)
  const titulo = useRef<HTMLParagraphElement>(null)

  const valor = (f: Filtro) => params.get(f) ?? ''
  const estado = valor('estado') || 'ABIERTOS'
  const pagina = Math.max(1, Number(valor('pagina')) || 1)
  const orden: OrdenReclamos = valor('orden') === 'VENCIMIENTO' ? 'VENCIMIENTO' : 'ANTIGUEDAD'
  const sinAtender = valor('sinAtender') === 'si'
  const vencidos = valor('vencidos') === 'si'
  const enEdea = estado === 'ESPERA_EDEA'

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

  // La búsqueda se dispara un rato después de tipear: tiene que partir de los filtros de ese momento, no de los que
  // había al escribir (si no, pisaría el filtro que se cambió en el medio)
  const cambiarActual = useRef(cambiar)
  useEffect(() => {
    cambiarActual.current = cambiar
  })

  const textoAplicado = valor('texto')
  const [texto, setTexto] = useState(textoAplicado)
  useEffect(() => {
    if (texto.trim() === textoAplicado) return
    const espera = setTimeout(() => cambiarActual.current({ texto: texto.trim() }), 350)
    return () => clearTimeout(espera)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texto])

  const zonas = useCarga(() => zonasApi.listar())
  const resumen = useCarga(() => reclamosApi.resumen())
  const { datos, error, cargando, recargar } = useCarga(
    () =>
      reclamosApi.listar(
        {
          estados:
            estado === 'TODOS'
              ? undefined
              : TODOS_LOS_ESTADOS.includes(estado as EstadoReclamo)
                ? [estado as EstadoReclamo]
                : ESTADOS_ABIERTOS,
          zonaId: Number(valor('zona')) || undefined,
          desde: valor('desde'),
          hasta: valor('hasta'),
          vencidos,
          sinAtender,
          texto: textoAplicado,
          orden,
        },
        pagina,
      ),
    [search],
  )

  // La última página pudo quedar vacía después de cerrar o rechazar
  useEffect(() => {
    if (datos && datos.total > 0 && datos.items.length === 0) cambiar({ pagina: String(datos.totalPaginas) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos])

  const limpiar = () => {
    setTexto('')
    setParams(orden === 'VENCIMIENTO' ? { orden } : {}, { replace: true })
  }
  const irAPagina = (n: number) => {
    cambiar({ pagina: n > 1 ? String(n) : '' })
    titulo.current?.focus()
  }

  const enPanel = (['estado', 'zona', 'desde', 'hasta'] as const).filter((f) => valor(f)).length
  const hayFiltros = enPanel > 0 || sinAtender || vencidos || !!textoAplicado
  const items = datos?.items ?? []
  const detalle = (r: ReclamoListado) => ({ to: `/admin/reclamos/${r.id}`, state: { volverA: search } })

  return (
    <>
      <EncabezadoPagina titulo="Reclamos" subtitulo="Todos los reclamos, qué les falta y quién los tiene" />

      <div className="p-4 md:p-6">
        <div role="group" aria-label="Accesos directos" className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
          <Atajo
            texto="Sin atender"
            ayuda="Asignados fuera de una hoja vigente"
            cantidad={resumen.datos?.sinAtender}
            activo={sinAtender}
            urgente
            onClick={() => cambiar({ sinAtender: sinAtender ? '' : 'si', vencidos: '', estado: '' })}
          />
          <Atajo
            texto="Vencidos"
            ayuda="Pasaron la fecha estimada"
            cantidad={resumen.datos?.vencidos}
            activo={vencidos}
            onClick={() => cambiar({ vencidos: vencidos ? '' : 'si', sinAtender: '', estado: '' })}
          />
          <Atajo
            texto="Esperan a EDEA"
            ayuda="Con el plazo en pausa"
            cantidad={resumen.datos?.esperaEdea}
            activo={enEdea}
            onClick={() => cambiar({ estado: enEdea ? '' : 'ESPERA_EDEA', sinAtender: '', vencidos: '' })}
          />
        </div>

        <div className="tarjeta mb-4 p-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Icono
                nombre="buscar"
                width={16}
                height={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave"
              />
              <input
                type="search"
                className="campo min-h-11 pl-9"
                placeholder="Número, vecino, problema o luminaria"
                aria-label="Buscar reclamos"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
              />
            </div>
            <select
              className="campo min-h-11 sm:w-52"
              aria-label="Ordenar por"
              value={orden}
              onChange={(e) => cambiar({ orden: e.target.value === 'VENCIMIENTO' ? 'VENCIMIENTO' : '' })}
            >
              <option value="ANTIGUEDAD">Más antiguos primero</option>
              <option value="VENCIMIENTO">Vencen antes primero</option>
            </select>
            <button
              type="button"
              className="btn-secundario min-h-11 lg:hidden"
              aria-expanded={filtrosAbiertos}
              aria-controls="filtros-reclamos"
              onClick={() => setFiltrosAbiertos((v) => !v)}
            >
              {filtrosAbiertos ? 'Ocultar filtros' : 'Más filtros'}
              {enPanel > 0 && ` (${enPanel})`}
            </button>
          </div>
          <div
            id="filtros-reclamos"
            className={`mt-3 gap-3 sm:grid-cols-2 lg:grid lg:grid-cols-4 ${filtrosAbiertos ? 'grid' : 'hidden'}`}
          >
            <div>
              <label className="etiqueta" htmlFor="filtro-estado">Estado</label>
              <select id="filtro-estado" className="campo min-h-11" value={estado}
                onChange={(e) => cambiar({ estado: e.target.value === 'ABIERTOS' ? '' : e.target.value })}>
                <option value="ABIERTOS">Abiertos</option>
                <option value="TODOS">Todos</option>
                {TODOS_LOS_ESTADOS.map((e) => (
                  <option key={e} value={e}>{ESTADO_TEXTO[e]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="etiqueta" htmlFor="filtro-zona">Zona</label>
              <select id="filtro-zona" className="campo min-h-11" value={valor('zona')} onChange={(e) => cambiar({ zona: e.target.value })}>
                <option value="">Todas las zonas</option>
                {(zonas.datos ?? []).map((z) => (
                  <option key={z.id} value={z.id}>{z.nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="etiqueta" htmlFor="filtro-desde">Cargados desde</label>
              <input id="filtro-desde" type="date" className="campo min-h-11" max={valor('hasta') || undefined}
                value={valor('desde')} onChange={(e) => cambiar({ desde: e.target.value })} />
            </div>
            <div>
              <label className="etiqueta" htmlFor="filtro-hasta">Hasta</label>
              <input id="filtro-hasta" type="date" className="campo min-h-11" min={valor('desde') || undefined}
                value={valor('hasta')} onChange={(e) => cambiar({ hasta: e.target.value })} />
            </div>
          </div>
        </div>

        <div className="mb-3 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p ref={titulo} tabIndex={-1} role="status" className="text-sm text-suave outline-none">
            {cargando
              ? 'Buscando…'
              : datos && !error && `${datos.total.toLocaleString('es-AR')} ${datos.total === 1 ? 'reclamo' : 'reclamos'}`}
          </p>
          {hayFiltros && (
            <button type="button" className="btn-secundario min-h-11" onClick={limpiar}>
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
            <Vacio>{hayFiltros ? 'Ningún reclamo coincide con los filtros.' : 'No hay reclamos abiertos.'}</Vacio>
          </div>
        ) : (
          <div aria-busy={cargando} className={cargando ? 'opacity-60 transition-opacity' : undefined}>
            <ul className="space-y-3 lg:hidden">
              {items.map((r) => (
                <li key={r.id} className="tarjeta relative p-4">
                  <Marcas r={r} />
                  {/* El enlace cubre toda la tarjeta */}
                  <Link {...detalle(r)} className="mt-2 block text-sm font-semibold after:absolute after:inset-0">
                    {r.tipoReclamoNombre}
                    <span className="block font-mono text-xs font-normal text-marca-700">{r.numeroSeguimiento}</span>
                  </Link>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    <dt className="text-suave">Luminaria</dt>
                    <dd>#{r.luminariaId}{r.zona && ` · ${r.zona}`}</dd>
                    <dt className="text-suave">Vecino</dt>
                    <dd className="break-words">{r.usuarioNombre ?? '—'}</dd>
                    <dt className="text-suave">Cargado</dt>
                    <dd>{fecha(r.fecha)}</dd>
                    <dt className="text-suave">Plazo</dt>
                    <dd><Plazo r={r} /></dd>
                    <dt className="text-suave">Hoja</dt>
                    <dd className="break-words">{hojaTexto(r)}</dd>
                  </dl>
                </li>
              ))}
            </ul>

            <div className="tarjeta hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[860px] text-sm">
                <caption className="sr-only">Reclamos</caption>
                <thead>
                  <tr className="border-b border-borde bg-marca-50/70 text-left">
                    {['Reclamo', 'Estado', 'Ubicación', 'Vecino', 'Cargado', 'Plazo', 'Hoja de ruta'].map((t) => (
                      <th key={t} scope="col" className="rotulo px-4 py-3">{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/70">
                  {items.map((r) => (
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
                      <td className="px-4 py-3"><Marcas r={r} /></td>
                      <td className="px-4 py-3 text-xs">
                        #{r.luminariaId}
                        {r.zona && <span className="block text-suave">{r.zona}</span>}
                      </td>
                      <td className="px-4 py-3 text-xs">{r.usuarioNombre ?? '—'}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">{fecha(r.fecha)}</td>
                      <td className="px-4 py-3 text-xs tabular-nums"><Plazo r={r} /></td>
                      <td className="px-4 py-3 text-xs">{hojaTexto(r)}</td>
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
