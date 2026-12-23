import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, mensajeDeError } from '../api/client'
import { authApi } from '../api/endpoints'
import { conservarDestino } from '../auth/sesion'
import { CampoCelular, CasillasAvisos } from '../components/CamposAvisos'
import { CampoPassword } from '../components/CampoPassword'
import { ErrorCampo } from '../components/ErrorCampo'
import { MensajeError } from '../components/Estados'
import { RequisitosPassword } from '../components/RequisitosPassword'
import { avisosParaEnviar } from '../utils/avisos'
import { errorDni, errorEmail } from '../utils/datosPersonales'
import { passwordValida } from '../utils/password'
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

/** El dato que ya tiene otra cuenta, según la respuesta del backend (UsuarioService.saveFromDTO). */
function datoRepetido(e: unknown) {
  return e instanceof ApiError ? (/^El (DNI|email) ya se encuentra registrado/.exec(e.message)?.[1] ?? null) : null
}

export default function Registro() {
  const navigate = useNavigate()
  // Si venía de querer reclamar una luminaria, se conserva para volver ahí después de ingresar
  const destino = conservarDestino(useLocation().state)
  const [f, setF] = useState(INICIAL)
  const [avisos, setAvisos] = useState(SIN_AVISOS)
  const [error, setError] = useState<string | null>(null)
  const [repetido, setRepetido] = useState<string | null>(null)
  // Lo que falta se marca recién al tocar "Crear cuenta"; desde ahí se actualiza a medida que se corrige
  const [revisado, setRevisado] = useState(false)
  const [enviando, setEnviando] = useState(false)

  const set = (campo: keyof typeof INICIAL) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF((prev) => ({ ...prev, [campo]: e.target.value }))

  const datosAvisos = avisosParaEnviar(avisos)
  const passwordOk = passwordValida(f.password)
  const passwordInvalida = f.password.length > 0 && !passwordOk
  const noCoinciden = f.repetir.length > 0 && f.password !== f.repetir

  const errorNombre = revisado && !f.nombre.trim() ? 'Falta el nombre y apellido.' : null
  const errorDelDni = revisado ? errorDni(f.dni) : null
  const errorDelEmail = revisado ? errorEmail(f.email) : null
  // Si ya escribió algo, lo que no cumple se marca en la lista de requisitos
  const faltaPassword = revisado && !f.password ? 'Falta la contraseña.' : null
  const errorRepetir = noCoinciden
    ? 'Las contraseñas no coinciden.'
    : revisado && !f.repetir
      ? 'Falta repetir la contraseña.'
      : null

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setRepetido(null)
    setRevisado(true)
    // En el orden de la pantalla: se lleva a la persona al primer dato que hay que corregir
    const aCorregir = [
      !f.nombre.trim() && 'nombre',
      errorDni(f.dni) && 'dni',
      !datosAvisos && 'celular',
      errorEmail(f.email) && 'email',
      !passwordOk && 'password',
      f.password !== f.repetir && 'repetir',
    ].find(Boolean)
    if (aCorregir || !datosAvisos) {
      document.getElementById(aCorregir || 'celular')?.focus()
      return
    }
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
      const dato = datoRepetido(err)
      if (dato) setRepetido(dato)
      else setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <AccesoLayout titulo="Crear cuenta" subtitulo="Registrate para reportar fallas en el alumbrado.">
      {/* noValidate: los avisos son los propios, todos a la vez y no de a uno como los del navegador */}
      <form onSubmit={enviar} noValidate className="space-y-4">
        <div>
          <label className="etiqueta" htmlFor="nombre">Nombre y apellido</label>
          <input
            id="nombre"
            className="campo"
            autoComplete="name"
            autoFocus
            value={f.nombre}
            onChange={set('nombre')}
            aria-invalid={!!errorNombre}
            aria-describedby={errorNombre ? 'error-nombre' : undefined}
            required
          />
          <ErrorCampo id="error-nombre" mensaje={errorNombre} />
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
              aria-invalid={!!errorDelDni}
              aria-describedby={errorDelDni ? 'error-dni' : undefined}
              required
            />
            <ErrorCampo id="error-dni" mensaje={errorDelDni} />
          </div>
          <CampoCelular valor={avisos.celular} onCambio={(celular) => setAvisos((a) => ({ ...a, celular }))} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            className="campo"
            autoComplete="email"
            value={f.email}
            onChange={set('email')}
            aria-invalid={!!errorDelEmail}
            aria-describedby={errorDelEmail ? 'error-email' : undefined}
            required
          />
          <ErrorCampo id="error-email" mensaje={errorDelEmail} />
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
            aria-invalid={passwordInvalida || !!faltaPassword}
            aria-describedby={faltaPassword ? 'error-password ayuda-password' : 'ayuda-password'}
            required
          />
          <ErrorCampo id="error-password" mensaje={faltaPassword} />
          <RequisitosPassword id="ayuda-password" password={f.password} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="repetir">Repetir contraseña</label>
          <CampoPassword
            id="repetir"
            autoComplete="new-password"
            value={f.repetir}
            onChange={set('repetir')}
            aria-invalid={!!errorRepetir}
            aria-describedby={errorRepetir ? 'error-repetir' : undefined}
            required
          />
          <ErrorCampo id="error-repetir" mensaje={errorRepetir} />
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
        {repetido && (
          <div role="alert">
            <MensajeError mensaje={`Ya hay una cuenta con ese ${repetido}. Si es tuya, no hace falta crear otra.`}>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link to="/login?formulario" state={destino} className="btn-secundario">
                  Ingresar
                </Link>
                <Link to="/recuperar" state={destino} className="btn-secundario">
                  Recuperar contraseña
                </Link>
              </div>
            </MensajeError>
          </div>
        )}
        <button type="submit" className="btn-primario w-full" disabled={enviando}>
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
