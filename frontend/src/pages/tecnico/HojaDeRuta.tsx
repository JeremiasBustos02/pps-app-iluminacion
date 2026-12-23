import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { hojasRutaApi } from '../../api/endpoints'
import { BadgeEstado, BadgePrioridad, BadgeVencimiento } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { ReclamoEnHoja } from '../../types/api'
import { SIN_CUADRILLA } from '../../utils/cuadrilla'
import { fechaLarga, nivelPrioridad, type NivelPrioridad } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

const FILTROS: ('TODAS' | NivelPrioridad)[] = ['TODAS', 'ALTA', 'MEDIA', 'BAJA']

type Grupo = 'pendientes' | 'escalados' | 'completados'

const GRUPOS: { grupo: Grupo; titulo: string }[] = [
  { grupo: 'pendientes', titulo: 'Pendientes' },
  { grupo: 'escalados', titulo: 'Escalados' },
  { grupo: 'completados', titulo: 'Completados' },
]

/**
 * Lo que la cuadrilla tiene para hacer está ASIGNADO; uno en espera ya se escaló. Los devueltos a PENDIENTE salen de la
 * hoja: si aparece uno, se reagendó antes de que el backend los quitara.
 */
function grupoDe(r: ReclamoEnHoja): Grupo {
  if (!r.pendienteDeAtencion) return 'completados'
  return r.estado === 'ASIGNADO' ? 'pendientes' : 'escalados'
}

function Contador({ valor, texto, tenue }: { valor: number; texto: string; tenue?: boolean }) {
  return (
    <div className="text-center">
      <p className={`text-xl font-semibold ${tenue ? 'text-slate-400' : 'text-marca-700'}`}>{valor}</p>
      <p className="text-[11px] text-suave">{texto}</p>
    </div>
  )
}

function TarjetaReclamo({ reclamo: r, grupo, orden }: { reclamo: ReclamoEnHoja; grupo: Grupo; orden: number }) {
  const hecho = grupo === 'completados'
  return (
    <article
      className={`tarjeta flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:flex-nowrap md:px-5 ${hecho ? 'bg-slate-50/70 opacity-60' : ''}`}
    >
      <span
        className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-xs ${
          hecho ? 'border-slate-300 text-slate-400' : 'border-borde text-suave'
        }`}
      >
        {grupo === 'pendientes' ? orden : <Icono nombre={hecho ? 'check' : 'reloj'} width={14} height={14} />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-suave">{r.numeroSeguimiento}</span>
          <BadgePrioridad prioridad={r.prioridad} />
          {grupo === 'escalados' && (
            <BadgeEstado estado={r.estado} texto={r.estado === 'PENDIENTE' ? 'Reagendado' : undefined} />
          )}
          {/* En espera de EDEA el plazo está en pausa: la fecha límite se corre recién cuando vuelve */}
          {!hecho && r.estado !== 'ESPERA_EDEA' && <BadgeVencimiento fechaLimite={r.fechaLimite} />}
          {hecho && (
            <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700 ring-1 ring-inset ring-green-600/20">
              Completado
            </span>
          )}
        </div>
        <p className={`mt-1 text-sm font-semibold ${hecho ? 'text-slate-400 line-through' : ''}`}>{r.tipoReclamo}</p>
        <p className="truncate text-xs text-suave">
          Luminaria #{r.luminariaId}
          {r.zona && ` · ${r.zona}`}
          {r.observacionVecino && ` · “${r.observacionVecino}”`}
        </p>
      </div>
      {!hecho && (
        <Link
          to={`/tecnico/reclamo/${r.id}`}
          className={`${grupo === 'pendientes' ? 'btn-primario' : 'btn-secundario'} w-full shrink-0 px-3.5 py-2 text-xs sm:w-auto`}
        >
          Ver detalle
          <Icono nombre="flechaDer" width={14} height={14} />
        </Link>
      )}
    </article>
  )
}

export default function HojaDeRuta() {
  const { datos, error, cargando, recargar } = useCarga(() => hojasRutaApi.miHojaDelDia())
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>('TODAS')

  const reclamos = useMemo(() => {
    const vistos = new Set<number>()
    const lista: ReclamoEnHoja[] = []
    for (const h of datos ?? []) {
      for (const r of h.reclamos) {
        if (!vistos.has(r.id)) {
          vistos.add(r.id)
          lista.push(r)
        }
      }
    }
    return lista
  }, [datos])

  const cuadrillas = [...new Set((datos ?? []).map((h) => h.cuadrilla))].join(', ')
  const porGrupo = (grupo: Grupo) => reclamos.filter((r) => grupoDe(r) === grupo)
  const pendientes = porGrupo('pendientes')
  const visibles = filtro === 'TODAS' ? reclamos : reclamos.filter((r) => nivelPrioridad(r.prioridad) === filtro)

  return (
    <>
      <EncabezadoPagina
        titulo="Hoja de ruta del día"
        subtitulo={
          <span className="capitalize">
            {fechaLarga(new Date())}
            {cuadrillas && ` · ${cuadrillas}`}
          </span>
        }
      >
        <div className="flex w-full justify-around gap-4 sm:w-auto sm:gap-6">
          <Contador valor={reclamos.length} texto="Total" />
          <Contador valor={porGrupo('completados').length} texto="Completados" />
          <Contador valor={porGrupo('escalados').length} texto="Escalados" />
          <Contador valor={pendientes.length} texto="Pendientes" tenue />
        </div>
      </EncabezadoPagina>

      <div className="flex gap-2 border-b border-borde bg-superficie px-4 pb-4 md:px-6">
        {FILTROS.map((f) => (
          <button
            key={f}
            onClick={() => setFiltro(f)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              filtro === f ? 'bg-marca-700 text-white' : 'bg-fondo text-suave hover:text-tinta'
            }`}
          >
            {f === 'TODAS' ? 'Todas' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="space-y-6 p-4 md:p-6">
        {cargando && <Cargando />}
        {error && <MensajeError mensaje={error} onReintentar={recargar} />}
        {!cargando && !error && reclamos.length === 0 && (
          <Vacio>{datos ? 'Tu cuadrilla no tiene una hoja de ruta asignada para hoy.' : SIN_CUADRILLA}</Vacio>
        )}
        {!cargando && reclamos.length > 0 && visibles.length === 0 && (
          <Vacio>No hay reclamos con esa prioridad.</Vacio>
        )}
        {GRUPOS.map(({ grupo, titulo }) => {
          const delGrupo = visibles.filter((r) => grupoDe(r) === grupo)
          if (delGrupo.length === 0) return null
          return (
            <section key={grupo} aria-labelledby={`titulo-${grupo}`} className="space-y-3">
              <h2 id={`titulo-${grupo}`} className="rotulo">{titulo}</h2>
              {delGrupo.map((r) => (
                <TarjetaReclamo key={r.id} reclamo={r} grupo={grupo} orden={pendientes.indexOf(r) + 1} />
              ))}
            </section>
          )
        })}
      </div>
    </>
  )
}
