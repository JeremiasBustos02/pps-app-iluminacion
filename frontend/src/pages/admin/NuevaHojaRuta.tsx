import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { cuadrillasApi, hojasRutaApi, luminariasApi, reclamosApi, tiposReclamoApi } from '../../api/endpoints'
import { useAviso } from '../../components/avisoContexto'
import { BadgePrioridad } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { RespuestaEdea } from '../../components/RespuestaEdea'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { Reclamo } from '../../types/api'
import { fecha, hoyISO, nivelPrioridad, type NivelPrioridad } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

export default function NuevaHojaRuta() {
  const [params] = useSearchParams()
  const preseleccion = Number(params.get('reclamo')) || null
  const avisar = useAviso()

  const { datos, error, cargando, recargar } = useCarga(async () => {
    const [reclamos, enEdea, tipos, mapa, cuadrillas] = await Promise.all([
      reclamosApi.listar({ estado: 'PENDIENTE' }),
      reclamosApi.listar({ estado: 'ESPERA_EDEA' }),
      tiposReclamoApi.listar(),
      luminariasApi.mapa(),
      cuadrillasApi.listar(),
    ])
    const prioridadPorTipo = new Map(tipos.map((t) => [t.id, t.prioridad]))
    const zonaPorLuminaria = new Map(mapa.map((l) => [l.id, l.zonaNombre]))
    const conDatos = (r: Reclamo) => ({
      ...r,
      prioridad: prioridadPorTipo.get(r.tipoReclamoId) ?? 1,
      zona: zonaPorLuminaria.get(r.luminariaId) ?? null,
    })
    const pendientes = reclamos
      .map(conDatos)
      .sort((a, b) => b.prioridad - a.prioridad || a.fecha.localeCompare(b.fecha))
    // Primero los que esperan hace más tiempo
    const esperandoEdea = enEdea
      .map(conDatos)
      .sort((a, b) => (a.slaPausadoDesde ?? '').localeCompare(b.slaPausadoDesde ?? ''))
    return { pendientes, esperandoEdea, cuadrillas }
  })

  const [seleccion, setSeleccion] = useState<Set<number>>(() => new Set(preseleccion ? [preseleccion] : []))
  const [filtroZona, setFiltroZona] = useState('')
  const [filtroPrioridad, setFiltroPrioridad] = useState<'' | NivelPrioridad>('')
  const [cuadrillaId, setCuadrillaId] = useState('')
  const [fechaProgramada, setFechaProgramada] = useState(hoyISO())
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const pendientes = useMemo(() => datos?.pendientes ?? [], [datos])
  const zonas = useMemo(
    () => [...new Set(pendientes.map((r) => r.zona).filter((z): z is string => !!z))].sort(),
    [pendientes],
  )
  const visibles = pendientes.filter(
    (r) =>
      (!filtroZona || r.zona === filtroZona) &&
      (!filtroPrioridad || nivelPrioridad(r.prioridad) === filtroPrioridad),
  )
  const seleccionados = pendientes.filter((r) => seleccion.has(r.id))

  const todosVisiblesMarcados = visibles.length > 0 && visibles.every((r) => seleccion.has(r.id))
  const alternarVisibles = () =>
    setSeleccion((prev) => {
      const s = new Set(prev)
      for (const r of visibles) {
        if (todosVisiblesMarcados) s.delete(r.id)
        else s.add(r.id)
      }
      return s
    })

  const alternar = (id: number) =>
    setSeleccion((prev) => {
      const s = new Set(prev)
      if (s.has(id)) s.delete(id)
      else s.add(id)
      return s
    })

  const confirmar = async () => {
    setEnviando(true)
    setErrorEnvio(null)
    try {
      const hoja = await hojasRutaApi.crear(Number(cuadrillaId), `${fechaProgramada}T08:00:00`)
      const ids = seleccionados.map((r) => r.id)
      // El backend pasa los reclamos a ASIGNADO al agregarlos a la hoja
      await hojasRutaApi.agregarReclamos(hoja.id, ids)
      const cuadrilla = datos?.cuadrillas.find((c) => c.id === Number(cuadrillaId))?.nombre
      const texto = `Hoja de ruta #${hoja.id} creada para ${cuadrilla} con ${ids.length} ${ids.length === 1 ? 'reclamo' : 'reclamos'}.`
      avisar(texto)
      setSeleccion(new Set())
      recargar()
    } catch (e) {
      setErrorEnvio(mensajeDeError(e))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Nueva hoja de ruta"
        subtitulo="Seleccioná reclamos y asignalos a una cuadrilla para una fecha"
      />

      {!!datos?.esperandoEdea.length && (
        <section aria-labelledby="titulo-edea" className="tarjeta mx-4 mt-4 overflow-hidden md:mx-6 md:mt-6">
          <div className="border-b border-borde px-5 py-3.5">
            <h2 id="titulo-edea" className="text-sm font-semibold">
              En espera de EDEA <span className="font-normal text-suave">({datos.esperandoEdea.length})</span>
            </h2>
            <p className="text-xs text-suave">Tienen el plazo en pausa hasta que se registre qué respondió EDEA.</p>
          </div>
          <ul className="max-h-80 divide-y divide-borde overflow-y-auto">
            {datos.esperandoEdea.map((r) => (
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
                <RespuestaEdea reclamoId={r.id} numeroSeguimiento={r.numeroSeguimiento} onRegistrada={recargar} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-5 p-4 md:p-6 lg:grid-cols-[1fr_300px]">
        <section className="tarjeta overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borde px-5 py-3.5">
            <label className="flex items-center gap-3 text-sm font-semibold">
              <input
                type="checkbox"
                className="size-4 accent-marca-700"
                checked={todosVisiblesMarcados}
                disabled={visibles.length === 0}
                onChange={alternarVisibles}
                aria-label="Seleccionar todos los reclamos visibles"
              />
              <span>
                Reclamos pendientes <span className="font-normal text-suave">({pendientes.length})</span>
              </span>
            </label>
            <div className="flex gap-2">
              <select
                className="campo w-auto py-1.5 text-xs"
                aria-label="Filtrar por zona"
                value={filtroZona}
                onChange={(e) => setFiltroZona(e.target.value)}
              >
                <option value="">Todas las zonas</option>
                {zonas.map((z) => (
                  <option key={z} value={z}>{z}</option>
                ))}
              </select>
              <select
                className="campo w-auto py-1.5 text-xs"
                aria-label="Filtrar por prioridad"
                value={filtroPrioridad}
                onChange={(e) => setFiltroPrioridad(e.target.value as '' | NivelPrioridad)}
              >
                <option value="">Todas las prioridades</option>
                <option value="ALTA">Alta</option>
                <option value="MEDIA">Media</option>
                <option value="BAJA">Baja</option>
              </select>
            </div>
          </div>

          {cargando && <Cargando />}
          {error && <div className="p-5"><MensajeError mensaje={error} onReintentar={recargar} /></div>}
          {!cargando && !error && visibles.length === 0 && (
            <Vacio>
              {pendientes.length === 0
                ? 'No hay reclamos pendientes: todos están asignados.'
                : 'Ningún reclamo coincide con los filtros.'}
            </Vacio>
          )}

          <ul className="divide-y divide-borde">
            {visibles.map((r) => {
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
                      onChange={() => alternar(r.id)}
                      aria-label={`Seleccionar ${r.numeroSeguimiento} ${r.tipoReclamoNombre}`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-suave">{r.numeroSeguimiento}</span>
                        <BadgePrioridad prioridad={r.prioridad} />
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
        </section>

        <div className="flex flex-col gap-4">
          <section className="tarjeta space-y-4 p-5">
            <p className="text-sm font-semibold">Configuración</p>
            <div>
              <label className="etiqueta" htmlFor="cuadrilla">Cuadrilla asignada</label>
              <select id="cuadrilla" className="campo" value={cuadrillaId} onChange={(e) => setCuadrillaId(e.target.value)}>
                <option value="">— Seleccionar —</option>
                {(datos?.cuadrillas ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="etiqueta" htmlFor="fecha">Fecha programada</label>
              <input
                id="fecha"
                type="date"
                className="campo"
                min={hoyISO()}
                value={fechaProgramada}
                onChange={(e) => setFechaProgramada(e.target.value)}
              />
            </div>
          </section>

          <section className="tarjeta min-h-40 flex-1 p-5">
            <p className="rotulo mb-3">Reclamos seleccionados ({seleccionados.length})</p>
            {seleccionados.length === 0 && <p className="text-xs text-suave">Marcá reclamos de la lista.</p>}
            <ul className="space-y-1.5">
              {seleccionados.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate">
                    <span className="font-mono text-marca-700">{r.numeroSeguimiento}</span> {r.tipoReclamoNombre}
                  </span>
                  <button onClick={() => alternar(r.id)} className="text-suave hover:text-tinta" aria-label={`Quitar ${r.numeroSeguimiento}`}>
                    <Icono nombre="cerrar" width={12} height={12} />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {errorEnvio && <MensajeError mensaje={errorEnvio} />}

          <button
            className="btn-primario w-full py-3"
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
