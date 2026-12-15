import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { luminariasApi, reclamosApi, tiposReclamoApi } from '../../api/endpoints'
import { BadgeEstado } from '../../components/Badges'
import { Cargando, MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { EncabezadoVecino, PaginaVecino, TarjetaVecino } from '../../layouts/VecinoLayout'
import type { ReclamoActivo, TipoReclamo } from '../../types/api'
import { TELEFONOS_EMERGENCIA } from '../../utils/emergencias'
import { fecha } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'
import { avisoDe, presentacionDe } from './tiposProblema'

export default function NuevoReclamo() {
  const { luminariaId } = useParams()
  const id = Number(luminariaId)
  const navigate = useNavigate()

  const { datos, error, cargando, recargar } = useCarga(
    () => Promise.all([luminariasApi.obtener(id), tiposReclamoApi.listar()]),
    [id],
  )
  // Carga aparte: si falla, el vecino igual puede reclamar
  const { datos: activos } = useCarga(() => luminariasApi.reclamosActivos(id), [id])
  const [tipoId, setTipoId] = useState<number | null>(null)
  const [observacion, setObservacion] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const [luminaria, tipos] = datos ?? [null, []]
  const elegido = tipos.find((t) => t.id === tipoId)

  const enviar = async () => {
    if (!tipoId) return
    setEnviando(true)
    setErrorEnvio(null)
    try {
      const reclamo = await reclamosApi.crear({
        luminariaId: id,
        tipoReclamoId: tipoId,
        observacion: observacion.trim() || undefined,
      })
      navigate('/vecino/reclamo/confirmacion', {
        replace: true,
        state: { reclamo, zona: luminaria?.zonaNombre ?? null },
      })
    } catch (e) {
      setErrorEnvio(mensajeDeError(e))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <PaginaVecino>
      <EncabezadoVecino rotulo="Nuevo reclamo" titulo={`Luminaria #${id}`} onVolver={() => navigate(-1)} />
      <TarjetaVecino>

      {cargando && <Cargando />}
      {error && (
        <div className="p-4">
          <MensajeError mensaje={error} onReintentar={recargar} />
        </div>
      )}

      {luminaria && (
        <>
          <div className="flex items-start gap-3 border-b border-borde bg-fondo/60 px-4 py-3">
            <Icono nombre="pin" className="mt-0.5 text-marca-700" width={16} height={16} />
            <div>
              <p className="text-sm font-semibold">Luminaria #{luminaria.id}</p>
              <p className="text-xs text-suave">
                {[luminaria.zonaNombre, luminaria.tipo, luminaria.potencia].filter(Boolean).join(' · ') ||
                  'Sin datos de zona'}
              </p>
            </div>
          </div>

          <div className="px-4 pt-4 md:px-6 md:py-6">
            {activos && activos.length > 0 && <AvisoReclamoActivo reclamos={activos} />}

            <p className="text-sm font-semibold" id="titulo-problema">¿Cuál es el problema?</p>
            <p className="mt-0.5 text-xs text-suave">Elegí el tipo de inconveniente que observaste</p>

            <div className="mt-3 grid gap-2.5 md:grid-cols-2" role="radiogroup" aria-labelledby="titulo-problema">
              {tipos.map((t) => (
                <OpcionProblema key={t.id} tipo={t} activa={t.id === tipoId} onElegir={() => setTipoId(t.id)} />
              ))}
            </div>

            <label className="etiqueta mt-5" htmlFor="obs">
              Observación <span className="font-normal text-suave">(opcional)</span>
            </label>
            <p className="mb-1.5 text-xs text-suave" id="obs-ayuda">
              Contanos, por ejemplo: {presentacionDe(elegido).ejemplo}
            </p>
            <textarea
              id="obs"
              aria-describedby="obs-ayuda"
              className="campo min-h-20 resize-y"
              maxLength={500}
              placeholder="Ej.: frente al número 450, desde el lunes…"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />

            {/* En el celular queda fijo abajo mientras se recorren las opciones */}
            <div className="sticky bottom-0 -mx-4 mt-4 border-t border-borde bg-superficie px-4 py-3 md:static md:mx-0 md:mt-5 md:border-0 md:p-0">
              {errorEnvio && (
                <div className="mb-3">
                  <MensajeError mensaje={errorEnvio} />
                </div>
              )}
              <button className="btn-primario w-full py-3 md:ml-auto md:flex md:w-auto md:px-8" disabled={!tipoId || enviando} onClick={enviar}>
                {enviando ? 'Enviando…' : 'Enviar reclamo'}
              </button>
              <p className="mt-2 text-center text-[11px] text-suave md:text-right">
                Al enviar aceptás los términos de uso del sistema municipal.
              </p>
            </div>
          </div>
        </>
      )}
      </TarjetaVecino>
    </PaginaVecino>
  )
}

function OpcionProblema({ tipo, activa, onElegir }: { tipo: TipoReclamo; activa: boolean; onElegir: () => void }) {
  const aviso = activa ? avisoDe(tipo) : null
  const nombre = `tipo-${tipo.id}-nombre`
  const descripcion = `tipo-${tipo.id}-descripcion`

  return (
    <>
      <label
        className={`relative flex cursor-pointer items-center gap-3.5 rounded-xl border-2 p-3.5 transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-marca-200 ${
          activa ? 'border-marca-600 bg-marca-50' : 'border-borde hover:bg-fondo'
        }`}
      >
        {/* El radio cubre la tarjeta: se puede tocar en cualquier parte y sigue siendo accesible */}
        <input
          type="radio"
          name="tipo"
          className="absolute inset-0 cursor-pointer appearance-none opacity-0"
          checked={activa}
          onChange={onElegir}
          aria-labelledby={nombre}
          aria-describedby={tipo.descripcion ? descripcion : undefined}
        />
        <span
          className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${
            activa ? 'bg-marca-600 text-white' : 'bg-fondo text-marca-700'
          }`}
        >
          <Icono nombre={presentacionDe(tipo).icono} width={24} height={24} />
        </span>
        <span className="min-w-0">
          <span id={nombre} className="block text-[15px] font-semibold">{tipo.nombre}</span>
          {tipo.descripcion && (
            <span id={descripcion} className="mt-0.5 block text-xs text-suave">{tipo.descripcion}</span>
          )}
        </span>
      </label>
      {aviso && <AvisoTipo variante={aviso} />}
    </>
  )
}

/** Si aparece fuera de la pantalla (o detrás del botón fijo), se desplaza hasta que se vea. */
const mostrar = (el: HTMLDivElement | null) => el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })

function AvisoTipo({ variante }: { variante: 'peligro' | 'red' }) {
  if (variante === 'red') {
    return (
      <div
        ref={mostrar}
        role="status"
        className="scroll-mb-32 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-800 md:col-span-2"
      >
        Si afecta a toda la zona puede ser un problema de la red eléctrica. Tu reclamo se registra igual.
      </div>
    )
  }
  return (
    <div
      ref={mostrar}
      role="alert"
      className="scroll-mb-32 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-700 md:col-span-2"
    >
      <p className="flex items-center gap-2 font-semibold">
        <Icono nombre="alerta" />
        No te acerques
      </p>
      <p className="mt-1">Mantené distancia y avisá a quienes estén cerca. Si hay peligro, llamá ya:</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {TELEFONOS_EMERGENCIA.map((t) => (
          <a
            key={t.numero}
            href={`tel:${t.numero}`}
            className="rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            {t.nombre} {t.numero}
          </a>
        ))}
      </div>
    </div>
  )
}

function AvisoReclamoActivo({ reclamos }: { reclamos: ReclamoActivo[] }) {
  return (
    <section aria-label="Reclamo activo" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5">
      <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
        <Icono nombre="reloj" />
        {reclamos.length === 1
          ? 'Esta luminaria ya tiene un reclamo activo'
          : `Esta luminaria ya tiene ${reclamos.length} reclamos activos`}
      </p>
      <ul className="mt-2 space-y-2">
        {reclamos.map((r) => (
          <li key={r.numeroSeguimiento} className="rounded-lg border border-borde bg-superficie p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold">{r.numeroSeguimiento}</span>
              <BadgeEstado estado={r.estado} />
            </div>
            <p className="mt-1 text-xs text-suave">{r.tipoReclamoNombre} · {fecha(r.fecha)}</p>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-800">
        Si es el mismo problema, no hace falta cargarlo de nuevo. Si es otro, podés enviarlo.
      </p>
    </section>
  )
}
