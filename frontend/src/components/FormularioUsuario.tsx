import { useState, type FormEvent } from 'react'
import { mensajeDeError } from '../api/client'
import { usuariosApi } from '../api/endpoints'
import { ROL_TEXTO } from '../auth/sesion'
import type { Cuadrilla, Rol, UsuarioRequest, UsuarioResponse } from '../types/api'
import { errorDni, errorEmail } from '../utils/datosPersonales'
import { LARGO_MINIMO, passwordValida } from '../utils/password'
import { CampoPassword } from './CampoPassword'
import { ErrorCampo } from './ErrorCampo'
import { MensajeError } from './Estados'
import { RequisitosPassword } from './RequisitosPassword'

export const ROLES: Rol[] = ['ADMINISTRADOR', 'TECNICO', 'VECINO']

interface Formulario {
  nombre: string
  rol: Rol
  email: string
  password: string
  dni: string
  celular: string
  calle: string
  numeroCalle: string
  referenciaDomicilio: string
  cuadrillaId: string
}

const VACIO: Formulario = {
  nombre: '',
  rol: 'TECNICO',
  email: '',
  password: '',
  dni: '',
  celular: '',
  calle: '',
  numeroCalle: '',
  referenciaDomicilio: '',
  cuadrillaId: '',
}

function desdeUsuario(u: UsuarioResponse): Formulario {
  return {
    nombre: u.nombre,
    rol: u.rol,
    email: u.email,
    password: '',
    dni: String(u.dni),
    celular: u.celular ?? '',
    calle: u.calle ?? '',
    numeroCalle: u.numeroCalle != null ? String(u.numeroCalle) : '',
    referenciaDomicilio: u.referenciaDomicilio ?? '',
    cuadrillaId: u.cuadrillaId != null ? String(u.cuadrillaId) : '',
  }
}

function aRequest(f: Formulario): UsuarioRequest {
  const texto = (v: string) => v.trim() || null
  return {
    nombre: f.nombre.trim(),
    rol: f.rol,
    email: f.email.trim(),
    password: f.password || undefined,
    dni: Number(f.dni),
    celular: texto(f.celular),
    calle: texto(f.calle),
    numeroCalle: f.numeroCalle ? Number(f.numeroCalle) : null,
    referenciaDomicilio: texto(f.referenciaDomicilio),
    cuadrillaId: f.rol === 'TECNICO' && f.cuadrillaId ? Number(f.cuadrillaId) : null,
  }
}

interface Props {
  /** Usuario a editar; null para dar de alta uno nuevo. */
  usuario: UsuarioResponse | null
  cuadrillas: Cuadrilla[]
  /** El usuario editado es quien tiene la sesión: no puede cambiarse el rol. */
  esUnoMismo?: boolean
  /** Alta de un técnico para una cuadrilla concreta: rol y cuadrilla quedan fijos. */
  cuadrillaFija?: Cuadrilla
  onGuardado: (usuario: UsuarioResponse, esAlta: boolean) => void
}

/** Formulario de alta/edición de usuarios (RF-04), compartido por Usuarios y Cuadrillas. */
export function FormularioUsuario({ usuario, cuadrillas, esUnoMismo = false, cuadrillaFija, onGuardado }: Props) {
  const esAlta = usuario === null
  const [form, setForm] = useState<Formulario>(() =>
    usuario
      ? desdeUsuario(usuario)
      : { ...VACIO, rol: cuadrillaFija ? 'TECNICO' : VACIO.rol, cuadrillaId: cuadrillaFija ? String(cuadrillaFija.id) : '' },
  )
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const campo = <K extends keyof Formulario>(k: K) => ({
    value: form[k],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })),
  })

  // En la edición, el campo vacío deja la contraseña como está
  const passwordOk = (!esAlta && form.password === '') || passwordValida(form.password)

  // Como el backend, no se revisa lo que no cambió: una cuenta vieja se tiene que poder editar igual
  const errorDelDni = form.dni === String(usuario?.dni) ? null : errorDni(form.dni)
  const errorDelEmail = form.email.trim() === usuario?.email ? null : errorEmail(form.email)
  // El error se muestra al salir del campo, no mientras se escribe
  const [visitados, setVisitados] = useState({ dni: false, email: false })
  const avisoDni = visitados.dni && form.dni ? errorDelDni : null
  const avisoEmail = visitados.email && form.email ? errorDelEmail : null

  const formValido = form.nombre.trim() && !errorDelDni && !errorDelEmail && passwordOk

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setErrorForm(null)
    try {
      const datos = aRequest(form)
      const resultado = usuario ? await usuariosApi.actualizar(usuario.id, datos) : await usuariosApi.crear(datos)
      onGuardado(resultado, esAlta)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <div>
        <label className="etiqueta" htmlFor="u-nombre">Nombre y apellido</label>
        <input id="u-nombre" className="campo" required {...campo('nombre')} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="etiqueta" htmlFor="u-dni">DNI</label>
          <input
            id="u-dni"
            className="campo"
            inputMode="numeric"
            required
            value={form.dni}
            onChange={(e) => setForm((f) => ({ ...f, dni: e.target.value.replace(/\D/g, '') }))}
            onBlur={() => setVisitados((v) => ({ ...v, dni: true }))}
            aria-invalid={!!avisoDni}
            aria-describedby={avisoDni ? 'u-error-dni' : undefined}
          />
          <ErrorCampo id="u-error-dni" mensaje={avisoDni} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="u-rol">Rol</label>
          <select
            id="u-rol"
            className="campo"
            disabled={esUnoMismo || !!cuadrillaFija}
            value={form.rol}
            onChange={(e) => setForm((f) => ({ ...f, rol: e.target.value as Rol }))}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROL_TEXTO[r]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {esUnoMismo && <p className="-mt-2 text-xs text-suave">No podés cambiar tu propio rol.</p>}

      {form.rol === 'TECNICO' && (
        <div>
          <label className="etiqueta" htmlFor="u-cuadrilla">Cuadrilla</label>
          <select id="u-cuadrilla" className="campo" disabled={!!cuadrillaFija} {...campo('cuadrillaId')}>
            <option value="">{esAlta ? 'Sin asignar' : 'Sin cambios'}</option>
            {cuadrillas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="etiqueta" htmlFor="u-email">Email</label>
          <input
            id="u-email"
            type="email"
            className="campo"
            required
            {...campo('email')}
            onBlur={() => setVisitados((v) => ({ ...v, email: true }))}
            aria-invalid={!!avisoEmail}
            aria-describedby={avisoEmail ? 'u-error-email' : undefined}
          />
          <ErrorCampo id="u-error-email" mensaje={avisoEmail} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="u-celular">Celular</label>
          <input id="u-celular" type="tel" className="campo" {...campo('celular')} />
        </div>
      </div>

      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <div>
          <label className="etiqueta" htmlFor="u-calle">Calle</label>
          <input id="u-calle" className="campo" {...campo('calle')} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="u-numero">Número</label>
          <input id="u-numero" type="number" min={0} className="campo" {...campo('numeroCalle')} />
        </div>
      </div>
      <div>
        <label className="etiqueta" htmlFor="u-ref">Referencia del domicilio</label>
        <input id="u-ref" className="campo" {...campo('referenciaDomicilio')} />
      </div>

      <div>
        <label className="etiqueta" htmlFor="u-pass">{esAlta ? 'Contraseña' : 'Nueva contraseña'}</label>
        <CampoPassword
          id="u-pass"
          autoComplete="new-password"
          required={esAlta}
          minLength={LARGO_MINIMO}
          placeholder={esAlta ? undefined : 'Dejar vacío para no cambiarla'}
          aria-invalid={form.password !== '' && !passwordOk}
          aria-describedby="u-ayuda-pass"
          {...campo('password')}
        />
        <RequisitosPassword id="u-ayuda-pass" password={form.password} />
      </div>

      {errorForm && <MensajeError mensaje={errorForm} />}
      <button className="btn-primario w-full" disabled={enviando || !formValido}>
        {enviando ? 'Guardando…' : esAlta ? (cuadrillaFija ? 'Crear técnico' : 'Crear usuario') : 'Guardar cambios'}
      </button>
    </form>
  )
}
