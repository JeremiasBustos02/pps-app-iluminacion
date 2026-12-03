import { useMemo, useState, type FormEvent } from 'react'
import { mensajeDeError } from '../../api/client'
import { cuadrillasApi, usuariosApi } from '../../api/endpoints'
import { ROL_TEXTO, useAuth } from '../../auth/sesion'
import { useAviso } from '../../components/avisoContexto'
import { CampoPassword } from '../../components/CampoPassword'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Modal } from '../../components/Modal'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { Rol, UsuarioRequest, UsuarioResponse } from '../../types/api'
import { useCarga } from '../../utils/useCarga'

const ROLES: Rol[] = ['ADMINISTRADOR', 'TECNICO', 'VECINO']

const ROL_CLASES: Record<Rol, string> = {
  ADMINISTRADOR: 'bg-violet-50 text-violet-700 ring-violet-600/20',
  TECNICO: 'bg-marca-50 text-marca-700 ring-marca-600/20',
  VECINO: 'bg-slate-100 text-slate-600 ring-slate-500/15',
}

function BadgeRol({ rol }: { rol: Rol }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${ROL_CLASES[rol]}`}
    >
      {ROL_TEXTO[rol]}
    </span>
  )
}

const cantidad = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`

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

export default function Usuarios() {
  const { usuario: sesion } = useAuth()
  const avisar = useAviso()
  const { datos, setDatos, error, cargando, recargar } = useCarga(async () => {
    const [usuarios, cuadrillas] = await Promise.all([usuariosApi.listar(), cuadrillasApi.listar()])
    return { usuarios, cuadrillas }
  })

  const [filtroRol, setFiltroRol] = useState<Rol | 'TODOS'>('TODOS')
  const [busqueda, setBusqueda] = useState('')

  // null: cerrado · 'nuevo': alta · UsuarioResponse: edición
  const [editando, setEditando] = useState<UsuarioResponse | 'nuevo' | null>(null)
  const [form, setForm] = useState<Formulario>(VACIO)
  const [aEliminar, setAEliminar] = useState<UsuarioResponse | null>(null)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const cuadrillas = datos?.cuadrillas ?? []

  const usuarios = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return [...(datos?.usuarios ?? [])]
      .filter((u) => filtroRol === 'TODOS' || u.rol === filtroRol)
      .filter(
        (u) =>
          !q ||
          u.nombre.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          String(u.dni).includes(q),
      )
      .sort((a, b) => a.nombre.localeCompare(b.nombre))
  }, [datos, filtroRol, busqueda])

  const conteo = useMemo(() => {
    const c: Record<Rol, number> = { ADMINISTRADOR: 0, TECNICO: 0, VECINO: 0 }
    for (const u of datos?.usuarios ?? []) c[u.rol]++
    return c
  }, [datos])

  const abrirAlta = () => {
    setErrorForm(null)
    setForm(VACIO)
    setEditando('nuevo')
  }

  const abrirEdicion = (u: UsuarioResponse) => {
    setErrorForm(null)
    setForm(desdeUsuario(u))
    setEditando(u)
  }

  const campo = <K extends keyof Formulario>(k: K) => ({
    value: form[k],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value })),
  })

  const esAlta = editando === 'nuevo'
  const usuarioEditado = editando && editando !== 'nuevo' ? editando : null
  const esUnoMismo = !!usuarioEditado && usuarioEditado.id === sesion?.id
  const formValido =
    form.nombre.trim() &&
    form.email.trim() &&
    Number(form.dni) > 0 &&
    (!esAlta || form.password.length >= 6) &&
    (form.password === '' || form.password.length >= 6)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando) return
    setEnviando(true)
    setErrorForm(null)
    try {
      const datosReq = aRequest(form)
      if (editando === 'nuevo') {
        const creado = await usuariosApi.crear(datosReq)
        setDatos((prev) => (prev ? { ...prev, usuarios: [...prev.usuarios, creado] } : prev))
        avisar(`Usuario ${creado.nombre} creado.`)
      } else {
        const actualizado = await usuariosApi.actualizar(editando.id, datosReq)
        setDatos((prev) =>
          prev ? { ...prev, usuarios: prev.usuarios.map((x) => (x.id === actualizado.id ? actualizado : x)) } : prev,
        )
        avisar(`Cambios de ${actualizado.nombre} guardados.`)
      }
      setEditando(null)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const eliminar = async () => {
    if (!aEliminar) return
    setEnviando(true)
    setErrorForm(null)
    try {
      await usuariosApi.eliminar(aEliminar.id)
      setDatos((prev) => (prev ? { ...prev, usuarios: prev.usuarios.filter((x) => x.id !== aEliminar.id) } : prev))
      avisar(`${aEliminar.nombre} fue dado de baja.`)
      setAEliminar(null)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const acciones = (u: UsuarioResponse) => (
    <div className="inline-flex gap-1.5">
      <button className="btn-editar" onClick={() => abrirEdicion(u)}>
        Editar
      </button>
      <button
        className="btn-peligro"
        disabled={u.id === sesion?.id}
        title={u.id === sesion?.id ? 'No podés darte de baja a vos mismo' : undefined}
        onClick={() => {
          setErrorForm(null)
          setAEliminar(u)
        }}
      >
        Dar de baja
      </button>
    </div>
  )

  return (
    <>
      <EncabezadoPagina
        titulo="Usuarios"
        subtitulo={
          datos
            ? [
                cantidad(conteo.ADMINISTRADOR, 'administrador', 'administradores'),
                cantidad(conteo.TECNICO, 'técnico', 'técnicos'),
                cantidad(conteo.VECINO, 'vecino', 'vecinos'),
              ].join(' · ')
            : 'Alta, edición y baja de usuarios'
        }
      >
        <button className="btn-primario" onClick={abrirAlta}>
          <Icono nombre="mas" width={16} height={16} />
          Nuevo usuario
        </button>
      </EncabezadoPagina>

      <div className="p-4 md:p-6">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Icono
              nombre="buscar"
              width={16}
              height={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave"
            />
            <input
              className="campo pl-9"
              placeholder="Buscar por nombre, email o DNI"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              aria-label="Buscar usuarios"
            />
          </div>
          <select
            className="campo sm:w-52"
            value={filtroRol}
            onChange={(e) => setFiltroRol(e.target.value as Rol | 'TODOS')}
            aria-label="Filtrar por rol"
          >
            <option value="TODOS">Todos los roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROL_TEXTO[r]}
              </option>
            ))}
          </select>
        </div>

        <ul className="space-y-3 md:hidden">
          {usuarios.map((u) => (
            <li key={u.id} className="tarjeta p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{u.nombre}</p>
                  <p className="truncate font-mono text-[11px] text-suave">DNI {u.dni} · {u.email}</p>
                </div>
                <BadgeRol rol={u.rol} />
              </div>
              {u.rol === 'TECNICO' && (
                <p className="mt-2 text-xs text-suave">
                  Cuadrilla: <span className="text-tinta">{u.cuadrillaNombre ?? 'Sin asignar'}</span>
                </p>
              )}
              <div className="mt-3 flex justify-end">{acciones(u)}</div>
            </li>
          ))}
        </ul>

        <div className="tarjeta overflow-x-auto max-md:mt-3 max-md:border-0 max-md:bg-transparent">
          <table className="hidden w-full min-w-[760px] text-sm md:table">
            <thead>
              <tr className="border-b border-borde bg-marca-50/70 text-left">
                <th className="rotulo px-5 py-3">Nombre</th>
                <th className="rotulo px-5 py-3">DNI</th>
                <th className="rotulo px-5 py-3">Contacto</th>
                <th className="rotulo px-5 py-3">Rol</th>
                <th className="rotulo px-5 py-3">Cuadrilla</th>
                <th className="rotulo px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/70">
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <td className="px-5 py-3.5 font-medium">
                    {u.nombre}
                    {u.id === sesion?.id && <span className="ml-2 text-xs font-normal text-suave">(vos)</span>}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs">{u.dni}</td>
                  <td className="px-5 py-3.5 text-xs">
                    <p>{u.email}</p>
                    {u.celular && <p className="text-suave tabular-nums">{u.celular}</p>}
                  </td>
                  <td className="px-5 py-3.5">
                    <BadgeRol rol={u.rol} />
                  </td>
                  <td className="px-5 py-3.5 text-xs">
                    {u.rol === 'TECNICO' ? (
                      u.cuadrillaNombre ?? <span className="text-amber-600">Sin asignar</span>
                    ) : (
                      <span className="text-suave">—</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5 text-right">{acciones(u)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {cargando && <Cargando />}
          {error && (
            <div className="p-5">
              <MensajeError mensaje={error} onReintentar={recargar} />
            </div>
          )}
          {!cargando && !error && usuarios.length === 0 && (
            <Vacio>{datos?.usuarios.length ? 'Ningún usuario coincide con el filtro.' : 'No hay usuarios cargados.'}</Vacio>
          )}
        </div>
      </div>

      <Modal
        titulo={esAlta ? 'Nuevo usuario' : `Editar · ${usuarioEditado?.nombre ?? ''}`}
        abierto={!!editando}
        onCerrar={() => setEditando(null)}
      >
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="u-nombre">Nombre y apellido</label>
            <input id="u-nombre" className="campo" required {...campo('nombre')} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="etiqueta" htmlFor="u-dni">DNI</label>
              <input id="u-dni" type="number" min={1} className="campo" required {...campo('dni')} />
            </div>
            <div>
              <label className="etiqueta" htmlFor="u-rol">Rol</label>
              <select
                id="u-rol"
                className="campo"
                disabled={esUnoMismo}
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
              <select id="u-cuadrilla" className="campo" {...campo('cuadrillaId')}>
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
              <input id="u-email" type="email" className="campo" required {...campo('email')} />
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
              minLength={6}
              placeholder={esAlta ? 'Mínimo 6 caracteres' : 'Dejar vacío para no cambiarla'}
              {...campo('password')}
            />
          </div>

          {errorForm && <MensajeError mensaje={errorForm} />}
          <button className="btn-primario w-full" disabled={enviando || !formValido}>
            {enviando ? 'Guardando…' : esAlta ? 'Crear usuario' : 'Guardar cambios'}
          </button>
        </form>
      </Modal>

      <Modal titulo="Dar de baja usuario" abierto={!!aEliminar} onCerrar={() => setAEliminar(null)}>
        <div className="space-y-4">
          <p className="text-sm">
            ¿Dar de baja a <strong>{aEliminar?.nombre}</strong> (DNI {aEliminar?.dni})? No podrá volver a ingresar
            {aEliminar?.rol === 'TECNICO' ? ' y se lo quitará de su cuadrilla' : ''}. Su historial se conserva.
          </p>
          {errorForm && <MensajeError mensaje={errorForm} />}
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-secundario" onClick={() => setAEliminar(null)} disabled={enviando}>
              Cancelar
            </button>
            <button
              className="btn-primario bg-red-600 hover:bg-red-700"
              onClick={eliminar}
              disabled={enviando}
            >
              {enviando ? 'Procesando…' : 'Dar de baja'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
