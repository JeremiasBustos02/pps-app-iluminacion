import { useEffect, useRef, useState } from 'react'
import { latLngBounds } from 'leaflet'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { LuminariaMapa } from '../types/api'
import { COLOR_HEX, colorVisible } from '../utils/format'

const CENTRO_LOBERIA: [number, number] = [-38.164, -58.781]

interface Props {
  luminarias: LuminariaMapa[]
  seleccionadaId?: number | null
  onSeleccionar?: (l: LuminariaMapa) => void
  enfocar?: [number, number] | null
  /** Cada vez que cambia, el mapa se encuadra en las luminarias visibles (p. ej. al aplicar un filtro). */
  encuadrarClave?: string | null
  /** Si se informa, el mapa pasa a modo alta: un clic en cualquier lugar elige una posición (RF-06). */
  onElegirPunto?: (punto: [number, number]) => void
  /** Posición elegida para una luminaria nueva, aún sin guardar. */
  puntoNuevo?: [number, number] | null
}

const ZOOM_INICIAL = 16

function radioPorZoom(zoom: number) {
  if (zoom >= 18) return 8
  if (zoom >= 17) return 6
  if (zoom >= 16) return 4.5
  if (zoom >= 15) return 3
  return 2
}

function Puntos({ luminarias, seleccionadaId, onSeleccionar }: Omit<Props, 'enfocar' | 'encuadrarClave'>) {
  const [zoom, setZoom] = useState(ZOOM_INICIAL)
  useMapEvents({ zoomend: (e) => setZoom(e.target.getZoom()) })
  const radio = radioPorZoom(zoom)
  return (
    <>
      {luminarias.map((l) => {
        const seleccionada = l.id === seleccionadaId
        return (
          <CircleMarker
            key={l.id}
            center={[l.latitud, l.longitud]}
            radius={seleccionada ? Math.max(radio + 4, 9) : radio}
            pathOptions={{
              color: seleccionada ? '#1d44c7' : '#ffffff',
              weight: seleccionada ? 3 : radio > 3 ? 1.5 : 0.5,
              fillColor: COLOR_HEX[colorVisible(l)],
              fillOpacity: 1,
            }}
            eventHandlers={onSeleccionar ? { click: () => onSeleccionar(l) } : undefined}
          />
        )
      })}
    </>
  )
}

function ClicEnMapa({ onElegir }: { onElegir: (punto: [number, number]) => void }) {
  useMapEvents({ click: (e) => onElegir([e.latlng.lat, e.latlng.lng]) })
  return null
}

function Enfocar({ punto }: { punto: [number, number] | null | undefined }) {
  const map = useMap()
  useEffect(() => {
    if (punto) map.flyTo(punto, Math.max(map.getZoom(), 17), { duration: 0.6 })
  }, [punto, map])
  return null
}

function Encuadrar({ clave, luminarias }: { clave: string | null | undefined; luminarias: LuminariaMapa[] }) {
  const map = useMap()
  const ultima = useRef<string | null>(null)
  useEffect(() => {
    if (!clave || clave === ultima.current || luminarias.length === 0) return
    ultima.current = clave
    const limites = latLngBounds(luminarias.map((l) => [l.latitud, l.longitud] as [number, number]))
    map.flyToBounds(limites, { padding: [40, 40], maxZoom: 17, duration: 0.6 })
  }, [clave, luminarias, map])
  return null
}

export function MapaLuminarias({
  luminarias,
  seleccionadaId,
  onSeleccionar,
  enfocar,
  encuadrarClave,
  onElegirPunto,
  puntoNuevo,
}: Props) {
  return (
    <MapContainer
      center={CENTRO_LOBERIA}
      zoom={ZOOM_INICIAL}
      preferCanvas
      className={`h-full w-full ${onElegirPunto ? 'cursor-crosshair' : ''}`}
      // MapContainer no reenvía atributos data-* al div: se agrega sobre el contenedor de Leaflet
      ref={(map) => map?.getContainer().setAttribute('data-testid', 'mapa')}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Enfocar punto={enfocar} />
      <Encuadrar clave={encuadrarClave} luminarias={luminarias} />
      <Puntos luminarias={luminarias} seleccionadaId={seleccionadaId} onSeleccionar={onElegirPunto ? undefined : onSeleccionar} />
      {onElegirPunto && <ClicEnMapa onElegir={onElegirPunto} />}
      {puntoNuevo && (
        <CircleMarker
          center={puntoNuevo}
          radius={10}
          interactive={false}
          pathOptions={{ color: '#1d44c7', weight: 3, dashArray: '4 3', fillColor: '#2556e8', fillOpacity: 0.35 }}
        />
      )}
    </MapContainer>
  )
}
