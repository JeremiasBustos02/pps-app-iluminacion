import { useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { reclamosApi } from '../../api/endpoints'
import { BadgeEstado } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { NOMBRE_VECINO } from '../../components/Marca'
import { EncabezadoVecino, PaginaVecino, TarjetaVecino } from '../../layouts/VecinoLayout'
import type { Reclamo } from '../../types/api'
import { fecha, fechaHora } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'
import { presentacionDe } from './tiposProblema'

function TarjetaReclamo({ r, resaltado }: { r: Reclamo; resaltado?: boolean }) {
  return (
    <li className={`tarjeta p-4 ${resaltado ? 'border-marca-500 ring-2 ring-marca-100' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-suave">{r.numeroSeguimiento}</span>
        <BadgeEstado estado={r.estado} />
      </div>
      <p className="mt-1.5 text-sm font-semibold">{presentacionDe(r.tipoReclamoNombre).nombre}</p>
      <p className="text-xs text-suave">Luminaria #{r.luminariaId} · {fecha(r.fecha)}</p>
      <p className="mt-2 flex items-center gap-1.5 text-xs">
        <Icono nombre="reloj" width={14} height={14} className="text-suave" />
        {r.slaPausado ? (
          <span className="text-red-700">En espera de conexión EDEA — plazo pausado</span>
        ) : r.estado === 'RESUELTO' || r.estado === 'CERRADO' ? (
          <span className="text-green-700">Resuelto</span>
        ) : r.estado === 'RECHAZADO' ? (
          <span className="text-suave">Reclamo rechazado</span>
        ) : (
          <span>
            Resolución estimada: <strong className="text-marca-700">{fechaHora(r.fechaEstimadaResolucion)}</strong>
          </span>
        )}
      </p>
    </li>
  )
}

export default function MisReclamos() {
  const resaltar = (useLocation().state as { resaltar?: string } | null)?.resaltar
  const { datos, error, cargando, recargar } = useCarga(() => reclamosApi.misReclamos())
  const [numero, setNumero] = useState('')
  const [resultado, setResultado] = useState<Reclamo | null>(null)
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null)
  const [buscando, setBuscando] = useState(false)

  const buscar = async (e: FormEvent) => {
    e.preventDefault()
    const n = numero.trim().replace(/^#/, '').toUpperCase()
    if (!n) return
    setBuscando(true)
    setErrorBusqueda(null)
    setResultado(null)
    try {
      setResultado(await reclamosApi.seguimiento(n))
    } catch (err) {
      setErrorBusqueda(mensajeDeError(err))
    } finally {
      setBuscando(false)
    }
  }

  const lista = [...(datos ?? [])].sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <PaginaVecino ancho="max-w-4xl" conWhatsapp>
      <EncabezadoVecino rotulo={NOMBRE_VECINO} titulo="Mis reclamos" />

      <TarjetaVecino>
      <form onSubmit={buscar} className="border-b border-borde px-4 py-4 md:border-0 md:px-6 md:py-5">
        <label className="etiqueta" htmlFor="numero">Buscar por número de seguimiento</label>
        <div className="flex gap-2 md:max-w-md">
          <input
            id="numero"
            className="campo font-mono"
            placeholder="REC-2026-00001"
            value={numero}
            onChange={(e) => setNumero(e.target.value)}
          />
          <button className="btn-primario px-3" disabled={buscando || !numero.trim()} aria-label="Buscar">
            <Icono nombre="buscar" width={16} height={16} />
          </button>
        </div>
        {errorBusqueda && <p className="mt-2 text-xs text-red-600">{errorBusqueda}</p>}
        {resultado && (
          <ul className="mt-3">
            <TarjetaReclamo r={resultado} resaltado />
          </ul>
        )}
      </form>
      </TarjetaVecino>

      <div className="px-4 py-4 md:px-0 md:py-6">
        <h2 className="sr-only">Tus reclamos</h2>
        {cargando && <Cargando />}
        {error && <MensajeError mensaje={error} onReintentar={recargar} />}
        {!cargando && !error && lista.length === 0 && (
          <Vacio>Todavía no hiciste reclamos. ¿Hay una luz que no anda? Tocala en el mapa.</Vacio>
        )}
        <ul className="space-y-3 md:grid md:grid-cols-2 md:gap-4 md:space-y-0">
          {lista.map((r) => (
            <TarjetaReclamo key={r.id} r={r} resaltado={r.numeroSeguimiento === resaltar} />
          ))}
        </ul>
      </div>
    </PaginaVecino>
  )
}
