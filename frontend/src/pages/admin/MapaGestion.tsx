import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { luminariasApi, zonasApi } from '../../api/endpoints'
import { AltaLuminaria } from '../../components/AltaLuminaria'
import { useAviso } from '../../components/avisoContexto'
import { BadgeEstado } from '../../components/Badges'
import { Cargando, MensajeError } from '../../components/Estados'
import { Leyenda, Punto } from '../../components/Leyenda'
import { MapaLuminarias } from '../../components/MapaLuminarias'
import { RespuestaEdea } from '../../components/RespuestaEdea'
import type { ColorLuminaria, Luminaria, LuminariaMapa } from '../../types/api'
import { COLOR_TEXTO, colorVisible, fecha } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

type FiltroColor = 'TODOS' | ColorLuminaria | 'GRIS'

function PanelDetalle({ luminaria, onCambio }: { luminaria: LuminariaMapa; onCambio: () => void }) {
  const navigate = useNavigate()
  const { datos, error, cargando, recargar } = useCarga(
    () => Promise.all([luminariasApi.detalle(luminaria.id), luminariasApi.historial(luminaria.id)]),
    [luminaria.id],
  )

  if (cargando) return <Cargando />
  if (error || !datos) return <div className="p-4"><MensajeError mensaje={error ?? 'Sin datos'} onReintentar={recargar} /></div>

  const [detalle, historial] = datos
  const color = colorVisible(detalle)
  const activo = detalle.observacionesVecino[0]
  const reparaciones = historial.reclamos
    .flatMap((r) => r.observacionesCuadrilla.map((o) => ({ ...o, reclamo: r.numeroSeguimiento })))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-borde p-4">
        <p className="rotulo">Luminaria #{detalle.id}</p>
        <p className="mt-1 text-[15px] font-semibold">{detalle.zonaNombre ?? 'Sin zona'}</p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-suave">
          <Punto color={color} />
          {COLOR_TEXTO[color]}
        </p>
        <dl className="mt-4 space-y-2 text-xs">
          {[
            ['Tecnología', [detalle.tecnologia, detalle.potencia].filter(Boolean).join(' ')],
            ['Zona', detalle.zonaNombre],
            ['Instalación', detalle.columna],
            ['Estado', detalle.estado],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-suave">{k}</dt>
              <dd className="font-medium">{v || '—'}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3">
            <dt className="text-suave">Reclamo activo</dt>
            <dd className="font-mono text-marca-700">{activo?.numeroSeguimiento ?? '—'}</dd>
          </div>
        </dl>
        {detalle.observacionesVecino.length > 0 && (
          <ul className="mt-3 space-y-2">
            {detalle.observacionesVecino.map((o) => (
              <li key={o.reclamoId} className="rounded-lg bg-fondo px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{o.tipoReclamo}</span>
                  <BadgeEstado estado={o.estado} />
                </div>
                {o.observacion && <p className="mt-1 text-suave">“{o.observacion}”</p>}
                {o.estado === 'ESPERA_EDEA' && (
                  <div className="mt-2">
                    <RespuestaEdea
                      reclamoId={o.reclamoId}
                      numeroSeguimiento={o.numeroSeguimiento}
                      onRegistrada={() => {
                        recargar()
                        onCambio()
                      }}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <p className="rotulo mb-3">Historial de reparaciones</p>
        {reparaciones.length === 0 && <p className="text-xs text-suave">Sin reparaciones registradas.</p>}
        <ul className="space-y-2">
          {reparaciones.map((r) => (
            <li key={r.id} className="rounded-lg border border-borde px-3 py-2.5">
              <div className="flex justify-between gap-2">
                <p className="text-xs font-medium">{r.componentesAveriados.join(', ') || r.observacion}</p>
                <span className="shrink-0 text-[11px] text-suave tabular-nums">{fecha(r.fecha)}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-suave">
                {r.tecnicos.length > 0 ? `Op.: ${r.tecnicos.join(', ')}` : r.reclamo}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 border-t border-borde p-4">
        <button
          className="btn-primario w-full"
          disabled={!activo || activo.estado !== 'PENDIENTE'}
          onClick={() => activo && navigate(`/admin/hojas-de-ruta/nueva?reclamo=${activo.reclamoId}`)}
        >
          Asignar reclamo a cuadrilla
        </button>
        {activo && activo.estado !== 'PENDIENTE' && (
          <p className="text-center text-[11px] text-suave">
            {activo.estado === 'ESPERA_EDEA' ? 'El reclamo activo está esperando a EDEA.' : 'El reclamo activo ya fue asignado.'}
          </p>
        )}
      </div>
    </div>
  )
}

export default function MapaGestion() {
  const [zonaId, setZonaId] = useState('')
  const [color, setColor] = useState<FiltroColor>('TODOS')
  const [seleccionada, setSeleccionada] = useState<LuminariaMapa | null>(null)
  const [modoAlta, setModoAlta] = useState(false)
  const [puntoNuevo, setPuntoNuevo] = useState<[number, number] | null>(null)
  const avisar = useAviso()

  const zonas = useCarga(() => zonasApi.listar())
  const mapa = useCarga(() => luminariasApi.mapa(zonaId ? Number(zonaId) : undefined), [zonaId])

  const visibles = useMemo(
    () => (mapa.datos ?? []).filter((l) => color === 'TODOS' || colorVisible(l) === color),
    [mapa.datos, color],
  )

  function cancelarAlta() {
    setModoAlta(false)
    setPuntoNuevo(null)
  }

  function altaCreada(l: Luminaria) {
    cancelarAlta()
    mapa.recargar()
    avisar(`Luminaria #${l.id} dada de alta.`)
  }

  return (
    <div className="flex flex-col md:h-screen">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-borde bg-superficie px-4 py-3.5 md:px-6">
        <h1 className="text-[15px] font-semibold">Mapa de gestión</h1>
        <div className="flex flex-wrap gap-2">
          <button
            className={modoAlta ? 'btn-secundario py-1.5 text-xs' : 'btn-primario py-1.5 text-xs'}
            onClick={() => (modoAlta ? cancelarAlta() : setModoAlta(true))}
          >
            {modoAlta ? 'Cancelar alta' : 'Agregar luminaria'}
          </button>
          <select
            className="campo w-auto py-1.5 text-xs"
            aria-label="Filtrar por zona"
            value={zonaId}
            onChange={(e) => setZonaId(e.target.value)}
          >
            <option value="">Todas las zonas</option>
            {(zonas.datos ?? []).map((z) => (
              <option key={z.id} value={z.id}>{z.nombre}</option>
            ))}
          </select>
          <select
            className="campo w-auto py-1.5 text-xs"
            aria-label="Filtrar por estado"
            value={color}
            onChange={(e) => setColor(e.target.value as FiltroColor)}
          >
            <option value="TODOS">Todos los estados</option>
            {(['VERDE', 'AMARILLO', 'ROJO', 'GRIS'] as const).map((c) => (
              <option key={c} value={c}>{COLOR_TEXTO[c]}</option>
            ))}
          </select>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 md:grid-cols-[1fr_320px]">
        <div className="relative h-[60vh] md:h-auto">
          {mapa.error ? (
            <div className="p-4 md:p-6"><MensajeError mensaje={mapa.error} onReintentar={mapa.recargar} /></div>
          ) : (
            <MapaLuminarias
              luminarias={visibles}
              seleccionadaId={seleccionada?.id}
              onSeleccionar={setSeleccionada}
              encuadrarClave={mapa.cargando || (!zonaId && color === 'TODOS') ? null : `${zonaId}|${color}`}
              onElegirPunto={modoAlta ? setPuntoNuevo : undefined}
              puntoNuevo={puntoNuevo}
            />
          )}
          {!mapa.cargando && !mapa.error && visibles.length === 0 && (
            <div className="absolute inset-x-0 top-3 z-[400] mx-auto w-fit rounded-full bg-superficie px-3 py-1 text-xs text-suave shadow">
              Ninguna luminaria coincide con el filtro.
            </div>
          )}
          {modoAlta && !puntoNuevo && (
            <div
              role="status"
              className="absolute inset-x-0 top-3 z-[400] mx-auto w-fit rounded-full bg-marca-600 px-3 py-1 text-xs font-medium text-white shadow"
            >
              Hacé clic en el mapa donde va la nueva luminaria.
            </div>
          )}
          {mapa.cargando && (
            <div className="absolute inset-x-0 top-3 z-[400] mx-auto w-fit rounded-full bg-superficie px-3 py-1 text-xs text-suave shadow">
              Cargando luminarias…
            </div>
          )}
        </div>
        <aside className="min-h-0 border-t border-borde bg-superficie md:border-l md:border-t-0">
          {seleccionada ? (
            <PanelDetalle key={seleccionada.id} luminaria={seleccionada} onCambio={mapa.recargar} />
          ) : (
            <p className="p-6 text-center text-sm text-suave">
              Seleccioná una luminaria en el mapa para ver su detalle e historial.
            </p>
          )}
        </aside>
      </div>

      <AltaLuminaria
        punto={puntoNuevo}
        zonas={zonas.datos ?? []}
        onCerrar={() => setPuntoNuevo(null)}
        onCreada={altaCreada}
      />

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-borde bg-superficie px-4 py-2.5 md:px-6">
        <Leyenda compacta />
        <span className="text-xs font-medium text-suave tabular-nums">
          {mapa.cargando
            ? 'Cargando luminarias…'
            : visibles.length === (mapa.datos?.length ?? 0)
            ? `${visibles.length.toLocaleString('es-AR')} luminarias en el sistema`
            : `${visibles.length.toLocaleString('es-AR')} de ${(mapa.datos?.length ?? 0).toLocaleString('es-AR')} luminarias`}
        </span>
      </footer>
    </div>
  )
}
