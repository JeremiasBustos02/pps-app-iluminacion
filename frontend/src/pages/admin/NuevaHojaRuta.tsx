import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { cuadrillasApi, hojasRutaApi, reclamosApi, zonasApi } from '../../api/endpoints'
import { useAviso } from '../../components/avisoContexto'
import { BadgePrioridad, BadgeSinAtender } from '../../components/Badges'
import { Buscador } from '../../components/Buscador'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Paginacion } from '../../components/Paginacion'
import { RespuestaEdea } from '../../components/RespuestaEdea'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import { fecha, hoyISO, type NivelPrioridad } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

/** Lo que hace falta recordar de un reclamo elegido: puede no estar en la página que se ve. */
interface Elegido {
  id: number
  numeroSeguimiento: string
  tipoReclamoNombre: string
}

/** Los que esperan a EDEA, primero los que esperan hace más tiempo. No se pueden asignar hasta registrar la respuesta. */
function EsperandoEdea({ onRespuesta }: { onRespuesta: () => void }) {
  const [pagina, setPagina] = useState(1)
  const { datos, error, recargar } = useCarga(
    () => reclamosApi.listar({ estados: ['ESPERA_EDEA'], orden: 'ESPERA_EDEA' }, pagina),
    [pagina],
  )
  useEffect(() => {
    if (datos && datos.items.length === 0 && pagina > 1) setPagina(Math.max(1, datos.totalPaginas))
  }, [datos, pagina])

  if (error)
    return <div className="mx-4 mt-4 md:mx-6 md:mt-6"><MensajeError mensaje={error} onReintentar={recargar} /></div>
  if (!datos?.total) return null
  return (
    <section aria-labelledby="titulo-edea" className="tarjeta mx-4 mt-4 overflow-hidden md:mx-6 md:mt-6">
      <div className="border-b border-borde px-5 py-3.5">
        <h2 id="titulo-edea" className="text-sm font-semibold">
          En espera de EDEA <span className="font-normal text-suave">({datos.total})</span>
        </h2>
        <p className="text-xs text-suave">Tienen el plazo en pausa hasta que se registre qué respondió EDEA.</p>
      </div>
      <ul className="max-h-80 divide-y divide-borde overflow-y-auto">
        {datos.items.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-suave">{r.numeroSeguimiento}</span>
                <BadgePrioridad prioridad={r.prioridad} />
                {r.zona && <span className="text-[11px] text-suave">· {r.zona}</span>}
              </div>
              <p className="mt-0.5 text-sm font-medium">{r.tipoReclamoNombre}</p>
              <p className="text-xs text-suave">
                Luminaria #{r.luminariaId} · Espera desde el {fecha(r.slaPausadoDesde)}
              </p>
            </div>
            <RespuestaEdea
              reclamoId={r.id}
              numeroSeguimiento={r.numeroSeguimiento}
              onRegistrada={() => {
                recargar()
                onRespuesta()
              }}
            />
          </li>
        ))}
      </ul>
      {datos.totalPaginas > 1 && (
        <div className="px-5 pb-4">
          <Paginacion etiqueta="Páginas en espera de EDEA" pagina={datos.pagina} totalPaginas={datos.totalPaginas} onCambiar={setPagina} />
        </div>
      )}
    </section>
  )
}

export default function NuevaHojaRuta() {
  const [params] = useSearchParams()
  const preseleccion = Number(params.get('reclamo')) || null
  const avisar = useAviso()
  const navegar = useNavigate()

  const [texto, setTexto] = useState('')
  const [zonaId, setZonaId] = useState('')
  const [prioridad, setPrioridad] = useState<'' | NivelPrioridad>('')
  const [pagina, setPagina] = useState(1)
  const [seleccion, setSeleccion] = useState<Map<number, Elegido>>(new Map())
  const [cuadrillaId, setCuadrillaId] = useState('')
  const [fechaProgramada, setFechaProgramada] = useState(hoyISO())
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  const cuadrillas = useCarga(() => cuadrillasApi.listar())
  const zonas = useCarga(() => zonasApi.listar())
  const { datos, error, cargando, recargar } = useCarga(
    () =>
      reclamosApi.listar(
        {
          porAsignar: true,
          orden: 'PRIORIDAD',
          texto,
          zonaId: Number(zonaId) || undefined,
          prioridad: prioridad || undefined,
        },
        pagina,
      ),
    [texto, zonaId, prioridad, pagina],
  )

  // El que viene elegido desde otra pantalla puede estar en cualquier página: se busca aparte
  useEffect(() => {
    if (!preseleccion) return
    let activo = true
    reclamosApi
      .paquete(preseleccion)
      .then((p) => {
        if (!activo) return
        if (p.estado !== 'PENDIENTE' && !p.sinAtender) {
          avisar(`${p.numeroSeguimiento} no se puede asignar: ya está en una hoja vigente o cambió de estado.`)
          return
        }
        const elegido = { id: p.id, numeroSeguimiento: p.numeroSeguimiento, tipoReclamoNombre: p.tipoReclamo?.nombre ?? 'Reclamo' }
        setSeleccion((previa) => new Map(previa).set(p.id, elegido))
      })
      .catch((e) => activo && avisar(mensajeDeError(e)))
    return () => {
      activo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preseleccion])

  // La última página pudo quedar vacía si alguien asignó esos reclamos
  useEffect(() => {
    if (datos && datos.items.length === 0 && pagina > 1) setPagina(Math.max(1, datos.totalPaginas))
  }, [datos, pagina])

  const items = datos?.items ?? []
  const seleccionados = [...seleccion.values()]
  const hayFiltros = !!texto || !!zonaId || !!prioridad
  const paginaMarcada = items.length > 0 && items.every((r) => seleccion.has(r.id))
  const enOtrasPaginas = seleccionados.filter((s) => !items.some((r) => r.id === s.id)).length

  const marcar = (reclamos: Elegido[], marcados: boolean) =>
    setSeleccion((previa) => {
      const s = new Map(previa)
      for (const { id, numeroSeguimiento, tipoReclamoNombre } of reclamos) {
        if (marcados) s.set(id, { id, numeroSeguimiento, tipoReclamoNombre })
        else s.delete(id)
      }
      return s
    })

  const filtrar = (aplicar: () => void) => {
    aplicar()
    setPagina(1)
  }

  const confirmar = async () => {
    setEnviando(true)
    setErrorEnvio(null)
    try {
      const hoja = await hojasRutaApi.crearConReclamos(Number(cuadrillaId), fechaProgramada, seleccionados.map((r) => r.id))
      avisar(`Hoja de ruta #${hoja.id} creada para ${hoja.cuadrilla} con ${hoja.reclamos} ${hoja.reclamos === 1 ? 'reclamo' : 'reclamos'}.`)
      navegar(`/admin/hojas-de-ruta/${hoja.id}`)
    } catch (e) {
      setErrorEnvio(mensajeDeError(e))
      setEnviando(false)
      recargar() // puede haber cambiado lo que se puede asignar
    }
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Nueva hoja de ruta"
        subtitulo="Seleccioná reclamos y asignalos a una cuadrilla para una fecha"
      />

      <EsperandoEdea onRespuesta={recargar} />

      <div className="grid gap-5 p-4 md:p-6 lg:grid-cols-[1fr_300px]">
        <section aria-labelledby="titulo-asignar" className="tarjeta self-start overflow-hidden">
          <div className="space-y-3 border-b border-borde px-5 py-3.5">
            <h2 id="titulo-asignar" ref={titulo} tabIndex={-1} className="text-sm font-semibold outline-none">
              Reclamos para asignar{' '}
              {datos && <span className="font-normal text-suave">({datos.total.toLocaleString('es-AR')})</span>}
            </h2>
            <Buscador
              valor={texto}
              etiqueta="Buscar reclamos"
              placeholder="Número, vecino, problema o luminaria"
              onBuscar={(t) => filtrar(() => setTexto(t))}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                className="campo min-h-11"
                aria-label="Filtrar por zona"
                value={zonaId}
                onChange={(e) => filtrar(() => setZonaId(e.target.value))}
              >
                <option value="">Todas las zonas</option>
                {(zonas.datos ?? []).map((z) => (
                  <option key={z.id} value={z.id}>{z.nombre}</option>
                ))}
              </select>
              <select
                className="campo min-h-11"
                aria-label="Filtrar por prioridad"
                value={prioridad}
                onChange={(e) => filtrar(() => setPrioridad(e.target.value as '' | NivelPrioridad))}
              >
                <option value="">Todas las prioridades</option>
                <option value="ALTA">Alta</option>
                <option value="MEDIA">Media</option>
                <option value="BAJA">Baja</option>
              </select>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-4 text-sm sm:min-h-0">
              <input
                type="checkbox"
                className="size-4 accent-marca-700"
                checked={paginaMarcada}
                disabled={items.length === 0}
                onChange={() => marcar(items, !paginaMarcada)}
              />
              Seleccionar todos los de esta página
            </label>
          </div>

          {error ? (
            <div className="p-5"><MensajeError mensaje={error} onReintentar={recargar} /></div>
          ) : !datos ? (
            <Cargando />
          ) : items.length === 0 ? (
            <Vacio>
              {hayFiltros
                ? 'Ningún reclamo coincide con los filtros.'
                : 'No hay reclamos para asignar: todos están en una hoja de ruta vigente.'}
            </Vacio>
          ) : (
            <div aria-busy={cargando} className={cargando ? 'opacity-60 transition-opacity' : undefined}>
              <ul className="divide-y divide-borde">
                {items.map((r) => {
                  const marcado = seleccion.has(r.id)
                  return (
                    <li key={r.id}>
                      <label
                        className={`flex cursor-pointer items-center gap-4 px-5 py-3.5 transition ${
                          marcado ? 'bg-marca-50/70' : 'hover:bg-fondo/60'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-marca-700"
                          checked={marcado}
                          onChange={() => marcar([r], !marcado)}
                          aria-label={`Seleccionar ${r.numeroSeguimiento} ${r.tipoReclamoNombre}`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-suave">{r.numeroSeguimiento}</span>
                            <BadgePrioridad prioridad={r.prioridad} />
                            {r.sinAtender && <BadgeSinAtender />}
                            {r.zona && <span className="text-[11px] text-suave">· {r.zona}</span>}
                          </div>
                          <p className="mt-0.5 text-sm font-medium">{r.tipoReclamoNombre}</p>
                          <p className="text-xs text-suave">Luminaria #{r.luminariaId}</p>
                        </div>
                      </label>
                    </li>
                  )
                })}
              </ul>
              {datos.totalPaginas > 1 && (
                <div className="border-t border-borde px-5 pb-4">
                  <Paginacion
                    pagina={datos.pagina}
                    totalPaginas={datos.totalPaginas}
                    onCambiar={(n) => {
                      setPagina(n)
                      titulo.current?.focus()
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-4 self-start lg:sticky lg:top-6">
          <section className="tarjeta space-y-4 p-5">
            <p className="text-sm font-semibold">Configuración</p>
            <div>
              <label className="etiqueta" htmlFor="cuadrilla">Cuadrilla asignada</label>
              <select id="cuadrilla" className="campo min-h-11" value={cuadrillaId} onChange={(e) => setCuadrillaId(e.target.value)}>
                <option value="">— Seleccionar —</option>
                {(cuadrillas.datos ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
              {cuadrillas.error && <MensajeError mensaje={cuadrillas.error} onReintentar={cuadrillas.recargar} />}
            </div>
            <div>
              <label className="etiqueta" htmlFor="fecha">Fecha programada</label>
              <input
                id="fecha"
                type="date"
                className="campo min-h-11"
                min={hoyISO()}
                value={fechaProgramada}
                onChange={(e) => setFechaProgramada(e.target.value)}
              />
            </div>
          </section>

          <section aria-labelledby="titulo-seleccionados" className="tarjeta p-5">
            <h2 id="titulo-seleccionados" className="rotulo mb-3">Reclamos seleccionados ({seleccionados.length})</h2>
            {seleccionados.length === 0 && <p className="text-xs text-suave">Marcá reclamos de la lista.</p>}
            <ul className="max-h-72 overflow-y-auto">
              {seleccionados.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate">
                    <span className="font-mono text-marca-700">{r.numeroSeguimiento}</span> {r.tipoReclamoNombre}
                  </span>
                  <button
                    type="button"
                    onClick={() => marcar([r], false)}
                    className="flex size-11 shrink-0 items-center justify-center text-suave hover:text-tinta lg:size-8"
                    aria-label={`Quitar ${r.numeroSeguimiento}`}
                  >
                    <Icono nombre="cerrar" width={12} height={12} />
                  </button>
                </li>
              ))}
            </ul>
            {datos && enOtrasPaginas > 0 && (
              <p className="mt-2 text-xs text-suave">
                {enOtrasPaginas === 1 ? '1 no está' : `${enOtrasPaginas} no están`} en la página que ves.
              </p>
            )}
          </section>

          {errorEnvio && <MensajeError mensaje={errorEnvio} />}

          <button
            type="button"
            className="btn-primario min-h-11 w-full py-3"
            disabled={enviando || !cuadrillaId || !fechaProgramada || seleccionados.length === 0}
            onClick={confirmar}
          >
            {enviando ? 'Guardando…' : 'Confirmar hoja de ruta'}
          </button>
        </div>
      </div>
    </>
  )
}
