import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { mensajeDeError } from '../api/client'
import { authApi } from '../api/endpoints'
import { conservarDestino } from '../auth/sesion'
import { CampoCelular, CasillasAvisos } from '../components/CamposAvisos'
import { CampoPassword } from '../components/CampoPassword'
import { MensajeError } from '../components/Estados'
import { RequisitosPassword } from '../components/RequisitosPassword'
import { avisosParaEnviar } from '../utils/avisos'
import { LARGO_MINIMO, passwordValida } from '../utils/password'
import { AccesoLayout } from './AccesoLayout'

const SIN_AVISOS = { celular: '', avisosEmail: false, avisosWhatsapp: false }

const INICIAL = {
  nombre: '',
  dni: '',
  email: '',
  calle: '',
  numeroCalle: '',
  password: '',
  repetir: '',
}

export default function Registro() {
  const navigate = useNavigate()
  // Si venía de querer reclamar una luminaria, se conserva para volver ahí después de ingresar
  const destino = conservarDestino(useLocation().state)
  const [f, setF] = useState(INICIAL)
  const [avisos, setAvisos] = useState(SIN_AVISOS)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const set = (campo: keyof typeof INICIAL) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((prev) => ({ ...prev, [campo]: e.target.value }))

  const datosAvisos = avisosParaEnviar(avisos)
  const passwordOk = passwordValida(f.password)
  const passwordInvalida = f.password.length > 0 && !passwordOk
  const noCoinciden = f.repetir.length > 0 && f.password !== f.repetir

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (f.password !== f.repetir) {
      setError('Las contraseñas no coinciden.')
      return
    }
    if (!datosAvisos) return
    setError(null)
    setEnviando(true)
    try {
      await authApi.registro({
        nombre: f.nombre.trim(),
        dni: Number(f.dni),
        email: f.email.trim(),
        password: f.password,
        ...datosAvisos,
        calle: f.calle.trim() || undefined,
        numeroCalle: f.numeroCalle ? Number(f.numeroCalle) : undefined,
      })
      navigate('/login', { replace: true, state: { registrado: true, ...destino } })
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
          <input id="nombre" className="campo" autoComplete="name" autoFocus value={f.nombre} onChange={set('nombre')} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="etiqueta" htmlFor="dni">DNI</label>
            <input
              id="dni"
              className="campo"
              inputMode="numeric"
              placeholder="Sin puntos"
              value={f.dni}
              onChange={(e) => setF((p) => ({ ...p, dni: e.target.value.replace(/\D/g, '') }))}
              required
            />
          </div>
          <CampoCelular valor={avisos.celular} onCambio={(celular) => setAvisos((a) => ({ ...a, celular }))} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="email">Email</label>
          <input id="email" type="email" className="campo" autoComplete="email" value={f.email} onChange={set('email')} required />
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
          <CampoPassword
            id="password"
            autoComplete="new-password"
            value={f.password}
            onChange={set('password')}
            minLength={LARGO_MINIMO}
            aria-invalid={passwordInvalida}
            aria-describedby="ayuda-password"
            required
          />
          <RequisitosPassword id="ayuda-password" password={f.password} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="repetir">Repetir contraseña</label>
          <CampoPassword
            id="repetir"
            autoComplete="new-password"
            value={f.repetir}
            onChange={set('repetir')}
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
        <CasillasAvisos avisos={avisos} onCambio={(cambio) => setAvisos((a) => ({ ...a, ...cambio }))} />
        {/* Texto provisorio: lo tiene que validar la municipalidad (ver docs/ROADMAP.md) */}
        <section aria-labelledby="titulo-privacidad" className="rounded-xl bg-fondo p-3.5 text-sm">
          <h2 id="titulo-privacidad" className="font-semibold">Qué hacemos con tus datos</h2>
          <p className="mt-1">
            Guardamos tu nombre, DNI y email, y también tu celular y dirección si los cargás. Los usamos para tu cuenta,
            para atender tus reclamos y para avisarte, si lo elegís.
          </p>
        </section>
        {error && (
          <div role="alert">
            <MensajeError mensaje={error} />
          </div>
        )}
        <button type="submit" className="btn-primario w-full" disabled={enviando || !passwordOk || noCoinciden || !datosAvisos}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-suave">
        ¿Ya tenés cuenta?{' '}
        <Link to="/login?formulario" state={destino} className="font-semibold text-marca-700 hover:underline">
          Ingresá
        </Link>
      </p>
    </AccesoLayout>
  )
}
