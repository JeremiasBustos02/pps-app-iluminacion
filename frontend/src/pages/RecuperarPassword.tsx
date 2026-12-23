import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { mensajeDeError } from '../api/client'
import { authApi } from '../api/endpoints'
import { conservarDestino } from '../auth/sesion'
import { MensajeError } from '../components/Estados'
import { AccesoLayout } from './AccesoLayout'

export default function RecuperarPassword() {
  const destino = conservarDestino(useLocation().state)
  const [dni, setDni] = useState('')
  const [respuesta, setRespuesta] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      setRespuesta((await authApi.recuperar(Number(dni))).message)
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AccesoLayout titulo="Recuperar contraseña" subtitulo="Te mandamos un link al mail de tu cuenta.">
      {respuesta ? (
        <div role="status" className="space-y-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          <p>{respuesta}</p>
          <p>El link vence a los 30 minutos. Si no lo ves, revisá el correo no deseado.</p>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="dni">DNI</label>
            <input
              id="dni"
              name="dni"
              className="campo"
              inputMode="numeric"
              autoComplete="username"
              autoFocus
              placeholder="Sin puntos ni espacios"
              value={dni}
              onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
              required
            />
          </div>
          {error && (
            <div role="alert">
              <MensajeError mensaje={error} />
            </div>
          )}
          <button type="submit" className="btn-primario w-full" disabled={enviando}>
            {enviando ? 'Enviando…' : 'Enviar link'}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-suave">
        ¿No tenés acceso a ese mail? Comunicate con la Municipalidad para que te asignen una contraseña nueva.
      </p>
      <p className="mt-3 text-center text-sm">
        <Link to="/login?formulario" state={destino} className="font-semibold text-marca-700 hover:underline">
          Volver al ingreso
        </Link>
      </p>
    </AccesoLayout>
  )
}
