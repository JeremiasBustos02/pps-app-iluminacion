import { memo, useEffect, useState } from 'react'
import { latLngBounds, point, type Map, type Point } from 'leaflet'
import { Circle, CircleMarker, useMap, useMapEvents } from 'react-leaflet'
import type { LuminariaMapa } from '../types/api'
import { COLOR_LUZ_VECINO, radioPorZoom } from '../utils/mapa'
import { yaReportada } from '../utils/format'

/** Distancia máxima, en píxeles, entre el toque y la luz: un dedo no acierta a un punto de 9 px. */
const RADIO_TOQUE = 22

export interface Ubicacion {
  punto: [number, number]
  /** Margen de error que informa el dispositivo, en metros. */
  precision: number
}

/** La luz más cercana al toque, o null si no hay ninguna dentro del radio. */
function masCercana(map: Map, luces: LuminariaMapa[], toque: Point): LuminariaMapa | null {
  const margen = point(RADIO_TOQUE, RADIO_TOQUE)
  const zona = latLngBounds(
    map.containerPointToLatLng(toque.subtract(margen)),
    map.containerPointToLatLng(toque.add(margen)),
  )
  let mejor: LuminariaMapa | null = null
  let minima = RADIO_TOQUE
  for (const l of luces) {
    if (!zona.contains([l.latitud, l.longitud])) continue
    const distancia = map.latLngToContainerPoint([l.latitud, l.longitud]).distanceTo(toque)
    if (distancia <= minima) {
      minima = distancia
      mejor = l
    }
  }
  return mejor
}

const ESTILO_SIN_AVISOS = { color: '#ffffff', weight: 1.5, fillColor: COLOR_LUZ_VECINO.sinAvisos, fillOpacity: 1 }
const ESTILO_REPORTADA = { color: '#ffffff', weight: 1.5, fillColor: COLOR_LUZ_VECINO.reportada, fillOpacity: 1 }
// Punto oscuro en el centro: distingue a las reportadas también sin ver el color
const ESTILO_CENTRO = { stroke: false, fillColor: '#1c1207', fillOpacity: 1 }

/** Memorizado: son casi 3000 puntos y no cambian al elegir una luz ni al escribir en el buscador. */
const Luces = memo(function Luces({ luces }: { luces: LuminariaMapa[] }) {
  const map = useMap()
  const [zoom, setZoom] = useState(() => map.getZoom())
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) })
  const radio = radioPorZoom(zoom)
  const reportadas = luces.filter(yaReportada)

  return (
    <>
      {luces.map((l) =>
        yaReportada(l) ? null : (
          <CircleMarker
            key={l.id}
            center={[l.latitud, l.longitud]}
            radius={radio}
            interactive={false}
            pathOptions={ESTILO_SIN_AVISOS}
          />
        ),
      )}
      {reportadas.map((l) => (
        <CircleMarker
          key={l.id}
          center={[l.latitud, l.longitud]}
          radius={radio + 2.5}
          interactive={false}
          pathOptions={ESTILO_REPORTADA}
        />
      ))}
      {reportadas.map((l) => (
        <CircleMarker
          key={`${l.id}-centro`}
          center={[l.latitud, l.longitud]}
          radius={radio / 2.5}
          interactive={false}
          pathOptions={ESTILO_CENTRO}
        />
      ))}
    </>
  )
})

/** Capa del mapa del vecino: dos estados, toque cercano y ubicación propia. */
export function CapaVecino({
  luces,
  elegida,
  ubicacion,
  onElegir,
}: {
  luces: LuminariaMapa[]
  elegida: LuminariaMapa | null
  ubicacion: Ubicacion | null
  onElegir: (l: LuminariaMapa) => void
}) {
  const map = useMapEvents({
    click: (e) => {
      const l = masCercana(map, luces, e.containerPoint)
      if (l) onElegir(l)
    },
    // Con mouse, la mano avisa que ahí hay una luz para elegir
    mousemove: (e) => {
      map.getContainer().style.cursor = masCercana(map, luces, e.containerPoint) ? 'pointer' : ''
    },
  })

  // El panel de la luz elegida achica el mapa: Leaflet solo se entera solo si cambia la ventana
  useEffect(() => {
    const observador = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observador.observe(map.getContainer())
    return () => observador.disconnect()
  }, [map])

  return (
    <>
      {ubicacion && (
        <>
          <Circle
            center={ubicacion.punto}
            radius={ubicacion.precision}
            interactive={false}
            pathOptions={{ color: '#3b6cf6', weight: 1, fillColor: '#3b6cf6', fillOpacity: 0.15 }}
          />
          <CircleMarker
            center={ubicacion.punto}
            radius={8}
            interactive={false}
            pathOptions={{ color: '#ffffff', weight: 3, fillColor: '#2556e8', fillOpacity: 1 }}
          />
        </>
      )}
      <Luces luces={luces} />
      {elegida && (
        <>
          <CircleMarker
            key={`halo-${elegida.id}`}
            center={[elegida.latitud, elegida.longitud]}
            radius={20}
            interactive={false}
            pathOptions={{ color: '#3b6cf6', weight: 3, fillColor: '#3b6cf6', fillOpacity: 0.25 }}
          />
          <CircleMarker
            key={`elegida-${elegida.id}`}
            center={[elegida.latitud, elegida.longitud]}
            radius={10}
            interactive={false}
            pathOptions={{
              color: '#ffffff',
              weight: 2,
              fillColor: yaReportada(elegida) ? COLOR_LUZ_VECINO.reportada : COLOR_LUZ_VECINO.sinAvisos,
              fillOpacity: 1,
            }}
          />
          {yaReportada(elegida) && (
            <CircleMarker
              key={`centro-${elegida.id}`}
              center={[elegida.latitud, elegida.longitud]}
              radius={3.5}
              interactive={false}
              pathOptions={ESTILO_CENTRO}
            />
          )}
        </>
      )}
    </>
  )
}
