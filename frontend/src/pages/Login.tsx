import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { mensajeDeError } from '../api/client'
import { INICIO_POR_ROL, useAuth } from '../auth/sesion'
import { MensajeError } from '../components/Estados'
import { AccesoLayout } from './AccesoLayout'

export default function Login() {
  const { usuario, ingresar } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const estado = location.state as { desde?: string; registrado?: boolean } | null

  const [dni, setDni] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  if (usuario) return <Navigate to={INICIO_POR_ROL[usuario.rol]} replace />

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      const u = await ingresar(Number(dni), password)
      const inicio = INICIO_POR_ROL[u.rol]
      const desde = estado?.desde
      navigate(desde && desde.startsWith(inicio.split('/').slice(0, 2).join('/')) ? desde : inicio, {
        replace: true,
      })
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AccesoLayout titulo="Ingresar" subtitulo="Accedé con tu DNI y contraseña.">
      {estado?.registrado && (
        <p className="mb-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Cuenta creada. Ya podés ingresar.
        </p>
      )}
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label className="etiqueta" htmlFor="dni">DNI</label>
          <input
            id="dni"
            className="campo"
            inputMode="numeric"
            autoComplete="username"
            value={dni}
            onChange={(e) => setDni(e.target.value.replace(/\D/g, ''))}
            required
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="password">Contraseña</label>
          <input
            id="password"
            type="password"
            className="campo"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && <MensajeError mensaje={error} />}
        <button type="submit" className="btn-primario w-full" disabled={enviando || !dni || !password}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-suave">
        ¿Sos vecino y no tenés cuenta?{' '}
        <Link to="/registro" className="font-semibold text-marca-700 hover:underline">
          Registrate
        </Link>
      </p>
    </AccesoLayout>
  )
}
