import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { mensajeDeError } from '../api/client'
import { authApi } from '../api/endpoints'
import { MensajeError } from '../components/Estados'
import { AccesoLayout } from './AccesoLayout'

const INICIAL = {
  nombre: '',
  dni: '',
  email: '',
  celular: '',
  calle: '',
  numeroCalle: '',
  password: '',
  repetir: '',
}

export default function Registro() {
  const navigate = useNavigate()
  const [f, setF] = useState(INICIAL)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const set = (campo: keyof typeof INICIAL) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((prev) => ({ ...prev, [campo]: e.target.value }))

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (f.password !== f.repetir) {
      setError('Las contraseñas no coinciden.')
      return
    }
    setError(null)
    setEnviando(true)
    try {
      await authApi.registro({
        nombre: f.nombre.trim(),
        dni: Number(f.dni),
        email: f.email.trim(),
        password: f.password,
        celular: f.celular.trim() || undefined,
        calle: f.calle.trim() || undefined,
        numeroCalle: f.numeroCalle ? Number(f.numeroCalle) : undefined,
      })
      navigate('/login', { replace: true, state: { registrado: true } })
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AccesoLayout titulo="Crear cuenta" subtitulo="Registrate para reportar fallas en el alumbrado.">
      <form onSubmit={enviar} className="space-y-4">
        <div>
          <label className="etiqueta" htmlFor="nombre">Nombre y apellido</label>
          <input id="nombre" className="campo" value={f.nombre} onChange={set('nombre')} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="etiqueta" htmlFor="dni">DNI</label>
            <input
              id="dni"
              className="campo"
              inputMode="numeric"
              value={f.dni}
              onChange={(e) => setF((p) => ({ ...p, dni: e.target.value.replace(/\D/g, '') }))}
              required
            />
          </div>
          <div>
            <label className="etiqueta" htmlFor="celular">Celular</label>
            <input id="celular" className="campo" inputMode="tel" value={f.celular} onChange={set('celular')} />
          </div>
        </div>
        <div>
          <label className="etiqueta" htmlFor="email">Email</label>
          <input id="email" type="email" className="campo" value={f.email} onChange={set('email')} required />
        </div>
        <div className="grid grid-cols-[1fr_90px] gap-3">
          <div>
            <label className="etiqueta" htmlFor="calle">Calle</label>
            <input id="calle" className="campo" value={f.calle} onChange={set('calle')} />
          </div>
          <div>
            <label className="etiqueta" htmlFor="numeroCalle">Número</label>
            <input
              id="numeroCalle"
              className="campo"
              inputMode="numeric"
              value={f.numeroCalle}
              onChange={(e) => setF((p) => ({ ...p, numeroCalle: e.target.value.replace(/\D/g, '') }))}
            />
          </div>
        </div>
        <div>
          <label className="etiqueta" htmlFor="password">Contraseña</label>
          <input
            id="password"
            type="password"
            className="campo"
            autoComplete="new-password"
            value={f.password}
            onChange={set('password')}
            minLength={6}
            required
          />
        </div>
        <div>
          <label className="etiqueta" htmlFor="repetir">Repetir contraseña</label>
          <input
            id="repetir"
            type="password"
            className="campo"
            autoComplete="new-password"
            value={f.repetir}
            onChange={set('repetir')}
            required
          />
        </div>
        {error && <MensajeError mensaje={error} />}
        <button type="submit" className="btn-primario w-full" disabled={enviando}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-suave">
        ¿Ya tenés cuenta?{' '}
        <Link to="/login" className="font-semibold text-marca-700 hover:underline">
          Ingresá
        </Link>
      </p>
    </AccesoLayout>
  )
}
