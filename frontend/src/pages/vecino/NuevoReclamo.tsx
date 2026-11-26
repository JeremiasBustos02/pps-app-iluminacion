import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { mensajeDeError } from '../../api/client'
import { luminariasApi, reclamosApi, tiposReclamoApi } from '../../api/endpoints'
import { Cargando, MensajeError } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { EncabezadoVecino, PaginaVecino, TarjetaVecino } from '../../layouts/VecinoLayout'
import { useCarga } from '../../utils/useCarga'

export default function NuevoReclamo() {
  const { luminariaId } = useParams()
  const id = Number(luminariaId)
  const navigate = useNavigate()

  const { datos, error, cargando, recargar } = useCarga(
    () => Promise.all([luminariasApi.obtener(id), tiposReclamoApi.listar()]),
    [id],
  )
  const [tipoId, setTipoId] = useState<number | null>(null)
  const [observacion, setObservacion] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null)

  const [luminaria, tipos] = datos ?? [null, []]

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
              <p className="font-mono text-[10px] text-suave">
                {[luminaria.zonaNombre, luminaria.tipo, luminaria.potencia].filter(Boolean).join(' · ') ||
                  'Sin datos de zona'}
              </p>
            </div>
          </div>

          <div className="px-4 py-4 md:px-6 md:py-6">
            <p className="text-sm font-semibold">¿Cuál es el problema?</p>
            <p className="mt-0.5 text-xs text-suave">Seleccione el tipo de inconveniente observado</p>

            <div className="mt-3 space-y-2 md:grid md:grid-cols-2 md:gap-2 md:space-y-0" role="radiogroup">
              {tipos.map((t) => {
                const activo = t.id === tipoId
                return (
                  <label
                    key={t.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-3 text-sm transition ${
                      activo ? 'border-marca-700 bg-marca-50 font-medium text-marca-800' : 'border-borde hover:bg-fondo'
                    }`}
                  >
                    <input
                      type="radio"
                      name="tipo"
                      className="size-4 accent-marca-700"
                      checked={activo}
                      onChange={() => setTipoId(t.id)}
                    />
                    {t.nombre}
                  </label>
                )
              })}
            </div>

            <label className="etiqueta mt-5" htmlFor="obs">
              Observación <span className="font-normal text-suave">(opcional)</span>
            </label>
            <textarea
              id="obs"
              className="campo min-h-20 resize-y"
              maxLength={500}
              placeholder="Detalle que ayude a la cuadrilla a ubicar el problema…"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />

            {errorEnvio && (
              <div className="mt-4">
                <MensajeError mensaje={errorEnvio} />
              </div>
            )}

            <button className="btn-primario mt-5 w-full py-3 md:ml-auto md:flex md:w-auto md:px-8" disabled={!tipoId || enviando} onClick={enviar}>
              {enviando ? 'Enviando…' : 'Enviar reclamo'}
            </button>
            <p className="mt-2 text-center text-[10px] text-suave md:text-right">
              Al enviar acepta los términos de uso del sistema municipal.
            </p>
          </div>
        </>
      )}
      </TarjetaVecino>
    </PaginaVecino>
  )
}
