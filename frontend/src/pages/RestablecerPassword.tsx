import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, mensajeDeError } from '../api/client'
import { authApi } from '../api/endpoints'
import { useAuth } from '../auth/sesion'
import { CampoPassword } from '../components/CampoPassword'
import { MensajeError } from '../components/Estados'
import { RequisitosPassword } from '../components/RequisitosPassword'
import { LARGO_MINIMO, passwordValida } from '../utils/password'
import { AccesoLayout } from './AccesoLayout'

const LINK_INCOMPLETO = 'El link no está completo. Abrilo de nuevo desde el mail o pedí uno nuevo.'

const tokenDe = (hash: string) => new URLSearchParams(hash.slice(1)).get('token')

export default function RestablecerPassword() {
  const { hash, pathname } = useLocation()
  const navigate = useNavigate()
  const { salir } = useAuth()
  // El token queda solo en memoria: se saca de la URL apenas se lee
  const [token, setToken] = useState(() => tokenDe(hash))
  const [password, setPassword] = useState('')
  const [repetir, setRepetir] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [linkRechazado, setLinkRechazado] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (!hash) return
    // También cubre abrir otro link en la misma pestaña, que no recarga la página
    const nuevo = tokenDe(hash)
    if (nuevo) {
      setToken(nuevo)
      setError(null)
      setLinkRechazado(null)
    }
    navigate(pathname, { replace: true })
  }, [hash, pathname, navigate])

  const passwordOk = passwordValida(password)
  const noCoinciden = repetir.length > 0 && password !== repetir
  const problema = token ? linkRechazado : LINK_INCOMPLETO

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!token) return
    if (password !== repetir) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setError(null)
    setEnviando(true)
    try {
      await authApi.restablecer(token, password)
      // Las sesiones anteriores ya no valen: si había una en este navegador, se cierra
      salir()
      navigate('/login?formulario', { replace: true, state: { restablecida: true } })
    } catch (err) {
      // 410: el link venció, ya se usó o no es válido; reintentar no sirve
      if (err instanceof ApiError && err.status === 410) setLinkRechazado(err.message)
      else setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AccesoLayout titulo="Elegir contraseña nueva" subtitulo="Reemplaza a la anterior y cierra las sesiones abiertas.">
      {problema ? (
        <div className="space-y-4">
          <div role="alert">
            <MensajeError mensaje={problema} />
          </div>
          <Link to="/recuperar" className="btn-primario w-full">
            Pedir un link nuevo
          </Link>
        </div>
      ) : (
        <form onSubmit={enviar} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="password">Contraseña nueva</label>
            <CampoPassword
              id="password"
              autoComplete="new-password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={LARGO_MINIMO}
              aria-invalid={password.length > 0 && !passwordOk}
              aria-describedby="ayuda-password"
              required
            />
            <RequisitosPassword id="ayuda-password" password={password} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="repetir">Repetir contraseña</label>
            <CampoPassword
              id="repetir"
              autoComplete="new-password"
              value={repetir}
              onChange={(e) => setRepetir(e.target.value)}
              aria-invalid={noCoinciden}
              aria-describedby={noCoinciden ? 'error-repetir' : undefined}
              required
            />
            {noCoinciden && (
              <p id="error-repetir" className="mt-1 text-xs text-red-600">
                Las contraseñas no coinciden.
              </p>
            )}
          </div>
          {error && (
            <div role="alert">
              <MensajeError mensaje={error} />
            </div>
          )}
          <button type="submit" className="btn-primario w-full" disabled={enviando || !passwordOk || noCoinciden}>
            {enviando ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-sm">
        <Link to="/login?formulario" className="font-semibold text-marca-700 hover:underline">
          Volver al ingreso
        </Link>
      </p>
    </AccesoLayout>
  )
}
