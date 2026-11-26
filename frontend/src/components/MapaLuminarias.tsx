import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { LuminariaMapa } from '../types/api'
import { COLOR_HEX, colorVisible } from '../utils/format'

const CENTRO_LOBERIA: [number, number] = [-38.164, -58.781]

interface Props {
  luminarias: LuminariaMapa[]
  seleccionadaId?: number | null
  onSeleccionar?: (l: LuminariaMapa) => void
  enfocar?: [number, number] | null
}

const ZOOM_INICIAL = 16

function radioPorZoom(zoom: number) {
  if (zoom >= 18) return 8
  if (zoom >= 17) return 6
  if (zoom >= 16) return 4.5
  if (zoom >= 15) return 3
  return 2
}

function Puntos({ luminarias, seleccionadaId, onSeleccionar }: Omit<Props, 'enfocar'>) {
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
              color: seleccionada ? '#1e3a8a' : '#ffffff',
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

function Enfocar({ punto }: { punto: [number, number] | null | undefined }) {
  const map = useMap()
  useEffect(() => {
    if (punto) map.flyTo(punto, Math.max(map.getZoom(), 17), { duration: 0.6 })
  }, [punto, map])
  return null
}

export function MapaLuminarias({ luminarias, seleccionadaId, onSeleccionar, enfocar }: Props) {
  return (
    <MapContainer center={CENTRO_LOBERIA} zoom={ZOOM_INICIAL} preferCanvas className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Enfocar punto={enfocar} />
      <Puntos luminarias={luminarias} seleccionadaId={seleccionadaId} onSeleccionar={onSeleccionar} />
    </MapContainer>
  )
}
