import { useEffect, useRef, useState } from 'react'
import { latLngBounds } from 'leaflet'
import { CircleMarker, MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet'
import type { LuminariaMapa } from '../types/api'
import { COLOR_HEX, colorVisible } from '../utils/format'
import { radioPorZoom } from '../utils/mapa'
import { useMenosMovimiento } from '../utils/useEsDesktop'
import { CapaVecino, type Ubicacion } from './CapaVecino'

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
  /** Mapa del vecino: dos colores, toque cercano y ubicación propia, en lugar de los puntos de gestión. */
  vecino?: {
    elegida: LuminariaMapa | null
    ubicacion: Ubicacion | null
    onElegir: (l: LuminariaMapa) => void
  }
}

const ZOOM_INICIAL = 16

function Puntos({ luminarias, seleccionadaId, onSeleccionar }: Pick<Props, 'luminarias' | 'seleccionadaId' | 'onSeleccionar'>) {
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

const ZOOM_CERCA = 18

function Enfocar({ punto, sinAnimar }: { punto: [number, number] | null | undefined; sinAnimar: boolean }) {
  const map = useMap()
  const quieto = useRef(sinAnimar)
  useEffect(() => {
    quieto.current = sinAnimar
  }, [sinAnimar])
  useEffect(() => {
    if (!punto) return
    // El panel de la luz elegida ya achicó el mapa: se centra en la parte que queda a la vista
    map.invalidateSize({ pan: false })
    const zoom = Math.max(map.getZoom(), ZOOM_CERCA)
    if (quieto.current) map.setView(punto, zoom, { animate: false })
    else map.flyTo(punto, zoom, { duration: 0.3 })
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
  vecino,
}: Props) {
  const menosMovimiento = useMenosMovimiento()
  return (
    <MapContainer
      center={CENTRO_LOBERIA}
      zoom={ZOOM_INICIAL}
      preferCanvas
      zoomAnimation={!menosMovimiento}
      fadeAnimation={!menosMovimiento}
      className={`h-full w-full ${onElegirPunto ? 'cursor-crosshair' : ''}`}
      // MapContainer no reenvía atributos data-* al div: se agrega sobre el contenedor de Leaflet
      ref={(map) => map?.getContainer().setAttribute('data-testid', 'mapa')}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Enfocar punto={enfocar} sinAnimar={menosMovimiento} />
      <Encuadrar clave={encuadrarClave} luminarias={luminarias} />
      {vecino ? (
        <CapaVecino luces={luminarias} {...vecino} />
      ) : (
        <Puntos luminarias={luminarias} seleccionadaId={seleccionadaId} onSeleccionar={onElegirPunto ? undefined : onSeleccionar} />
      )}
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
