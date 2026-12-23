import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { mensajeDeError } from '../api/client'
import { conservarDestino, INICIO_POR_ROL, useAuth, type EstadoAcceso } from '../auth/sesion'
import { CampoPassword } from '../components/CampoPassword'
import { MensajeError } from '../components/Estados'
import { AccesoLayout } from './AccesoLayout'

export default function Login() {
  const { usuario, ingresar } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const estado = location.state as EstadoAcceso | null

  const [dni, setDni] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  // Con sesión iniciada se vuelve a la pantalla que se quería abrir (si corresponde a su rol).
  // Este redirect también se dispara al ingresar, así que tiene que respetar "desde".
  const destino = (rol: keyof typeof INICIO_POR_ROL) => {
    const inicio = INICIO_POR_ROL[rol]
    const desde = estado?.desde
    return desde && desde.startsWith(inicio.split('/').slice(0, 2).join('/')) ? desde : inicio
  }

  const luz = estado?.luz != null ? { luz: estado.luz } : undefined

  if (usuario) return <Navigate to={destino(usuario.rol)} replace state={luz} />

  const enviar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Se leen los valores del formulario y no solo del estado: el autocompletado del navegador
    // puede llenar los campos sin disparar onChange.
    const form = new FormData(e.currentTarget)
    const dniForm = String(form.get('dni') ?? dni).replace(/\D/g, '')
    const passwordForm = String(form.get('password') ?? password)
    if (!dniForm || !passwordForm) {
      setError('Ingresá tu DNI y tu contraseña.')
      return
    }
    setError(null)
    setEnviando(true)
    try {
      const u = await ingresar(Number(dniForm), passwordForm)
      navigate(destino(u.rol), { replace: true, state: luz })
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const explicacion = estado?.vencida
    ? 'Tu sesión venció. Ingresá de nuevo.'
    : estado?.registrado || !estado?.desde
      ? null
      : estado.luz != null
        ? 'Para reportar la luz, primero ingresá. Después seguís con tu reclamo.'
        : 'Para ver esa pantalla, primero ingresá.'

  return (
    <AccesoLayout titulo="Ingresar" subtitulo="Accedé con tu DNI y contraseña.">
      {estado?.registrado && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Cuenta creada. Ya podés ingresar.
        </p>
      )}
      {estado?.restablecida && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Cambiaste tu contraseña. Ingresá con la nueva.
        </p>
      )}
      {explicacion && (
        <p role="status" className="mb-4 rounded-lg bg-marca-50 px-3 py-2 text-sm font-medium text-marca-700">
          {explicacion}
        </p>
      )}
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
            aria-describedby={error ? 'error-login' : undefined}
            value={dni}
            onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
            required
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="password">Contraseña</label>
          <CampoPassword
            id="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <p className="mt-2 text-right text-sm">
            <Link to="/recuperar" state={conservarDestino(estado)} className="font-semibold text-marca-700 hover:underline">
              ¿Olvidaste tu contraseña?
            </Link>
          </p>
        </div>
        {error && (
          <div id="error-login" role="alert">
            <MensajeError mensaje={error} />
          </div>
        )}
        <button type="submit" className="btn-primario w-full" disabled={enviando}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-suave">
        ¿Sos vecino y no tenés cuenta?{' '}
        <Link to="/registro" state={conservarDestino(estado)} className="font-semibold text-marca-700 hover:underline">
          Registrate
        </Link>
      </p>
    </AccesoLayout>
  )
}
