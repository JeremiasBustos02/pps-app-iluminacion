import { useMemo, useState, type FormEvent } from 'react'
import { mensajeDeError } from '../../api/client'
import { cuadrillasApi, usuariosApi } from '../../api/endpoints'
import { useAviso } from '../../components/avisoContexto'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { FormularioUsuario } from '../../components/FormularioUsuario'
import { Icono } from '../../components/Icono'
import { Modal } from '../../components/Modal'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { Cuadrilla, UsuarioResponse } from '../../types/api'
import { useCarga } from '../../utils/useCarga'

export default function Cuadrillas() {
  const avisar = useAviso()
  const { datos, setDatos, error, cargando, recargar } = useCarga(async () => {
    const [cuadrillas, usuarios] = await Promise.all([cuadrillasApi.listar(), usuariosApi.listar()])
    return { cuadrillas, usuarios }
  })

  // null: cerrado · 'nueva': alta · Cuadrilla: edición
  const [editando, setEditando] = useState<Cuadrilla | 'nueva' | null>(null)
  const [nombre, setNombre] = useState('')
  const [aEliminar, setAEliminar] = useState<Cuadrilla | null>(null)
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const cuadrillas = useMemo(
    () => [...(datos?.cuadrillas ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [datos],
  )

  const tecnicosDe = useMemo(() => {
    const mapa = new Map<number, UsuarioResponse[]>()
    for (const u of datos?.usuarios ?? []) {
      if (u.rol !== 'TECNICO' || u.cuadrillaId == null) continue
      mapa.set(u.cuadrillaId, [...(mapa.get(u.cuadrillaId) ?? []), u])
    }
    for (const lista of mapa.values()) lista.sort((a, b) => a.nombre.localeCompare(b.nombre))
    return mapa
  }, [datos])

  // Gestión de técnicos de una cuadrilla
  const [asignando, setAsignando] = useState<Cuadrilla | null>(null)
  const [tecnicoElegido, setTecnicoElegido] = useState('')
  const [creandoTecnico, setCreandoTecnico] = useState<Cuadrilla | null>(null)
  const [aQuitar, setAQuitar] = useState<{ cuadrilla: Cuadrilla; tecnico: UsuarioResponse } | null>(null)

  const tecnicosDisponibles = useMemo(
    () =>
      (datos?.usuarios ?? [])
        .filter((u) => u.rol === 'TECNICO' && u.cuadrillaId !== asignando?.id)
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [datos, asignando],
  )
  const elegido = tecnicosDisponibles.find((u) => String(u.id) === tecnicoElegido) ?? null

  const abrirAsignacion = (c: Cuadrilla) => {
    setErrorForm(null)
    setTecnicoElegido('')
    setAsignando(c)
  }

  const asignar = async (e: FormEvent) => {
    e.preventDefault()
    if (!asignando || !elegido) return
    setEnviando(true)
    setErrorForm(null)
    try {
      await cuadrillasApi.asignarTecnico(asignando.id, elegido.id)
      setDatos((prev) =>
        prev
          ? {
              ...prev,
              usuarios: prev.usuarios.map((u) =>
                u.id === elegido.id ? { ...u, cuadrillaId: asignando.id, cuadrillaNombre: asignando.nombre } : u,
              ),
            }
          : prev,
      )
      avisar(`${elegido.nombre} asignado a ${asignando.nombre}.`)
      setAsignando(null)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const quitar = async () => {
    if (!aQuitar) return
    setEnviando(true)
    setErrorForm(null)
    try {
      await cuadrillasApi.quitarTecnico(aQuitar.cuadrilla.id, aQuitar.tecnico.id)
      setDatos((prev) =>
        prev
          ? {
              ...prev,
              usuarios: prev.usuarios.map((u) =>
                u.id === aQuitar.tecnico.id ? { ...u, cuadrillaId: null, cuadrillaNombre: null } : u,
              ),
            }
          : prev,
      )
      avisar(`${aQuitar.tecnico.nombre} fue quitado de ${aQuitar.cuadrilla.nombre}.`)
      setAQuitar(null)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const alCrearTecnico = (u: UsuarioResponse) => {
    setDatos((prev) => (prev ? { ...prev, usuarios: [...prev.usuarios, u] } : prev))
    avisar(`Técnico ${u.nombre} creado y asignado a ${creandoTecnico?.nombre}.`)
    setCreandoTecnico(null)
  }

  const abrirAlta = () => {
    setErrorForm(null)
    setNombre('')
    setEditando('nueva')
  }

  const abrirEdicion = (c: Cuadrilla) => {
    setErrorForm(null)
    setNombre(c.nombre)
    setEditando(c)
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando) return
    setEnviando(true)
    setErrorForm(null)
    try {
      if (editando === 'nueva') {
        const creada = await cuadrillasApi.crear(nombre.trim())
        setDatos((prev) => (prev ? { ...prev, cuadrillas: [...prev.cuadrillas, creada] } : prev))
        avisar(`Cuadrilla ${creada.nombre} creada.`)
      } else {
        const actualizada = await cuadrillasApi.actualizar(editando.id, nombre.trim())
        setDatos((prev) =>
          prev
            ? {
                cuadrillas: prev.cuadrillas.map((c) => (c.id === actualizada.id ? actualizada : c)),
                // El nombre que ven los técnicos en Usuarios cambia con la cuadrilla
                usuarios: prev.usuarios.map((u) =>
                  u.cuadrillaId === actualizada.id ? { ...u, cuadrillaNombre: actualizada.nombre } : u,
                ),
              }
            : prev,
        )
        avisar(`Cuadrilla ${actualizada.nombre} actualizada.`)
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
      await cuadrillasApi.eliminar(aEliminar.id)
      setDatos((prev) =>
        prev
          ? {
              cuadrillas: prev.cuadrillas.filter((c) => c.id !== aEliminar.id),
              usuarios: prev.usuarios.map((u) =>
                u.cuadrillaId === aEliminar.id ? { ...u, cuadrillaId: null, cuadrillaNombre: null } : u,
              ),
            }
          : prev,
      )
      avisar(`Cuadrilla ${aEliminar.nombre} dada de baja.`)
      setAEliminar(null)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const esAlta = editando === 'nueva'
  const tecnicosAEliminar = aEliminar ? (tecnicosDe.get(aEliminar.id) ?? []) : []

  return (
    <>
      <EncabezadoPagina
        titulo="Cuadrillas"
        subtitulo={datos ? `${cuadrillas.length} ${cuadrillas.length === 1 ? 'cuadrilla' : 'cuadrillas'}` : 'Alta, edición y baja de cuadrillas'}
      >
        <button className="btn-primario" onClick={abrirAlta}>
          <Icono nombre="mas" width={16} height={16} />
          Nueva cuadrilla
        </button>
      </EncabezadoPagina>

      <div className="p-4 md:p-6">
        <p className="mb-4 text-xs text-suave">
          Los técnicos se asignan a una cuadrilla desde la pantalla de Usuarios.
        </p>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {cuadrillas.map((c) => {
            const tecnicos = tecnicosDe.get(c.id) ?? []
            return (
              <li key={c.id} className="tarjeta flex flex-col p-4" data-testid="cuadrilla">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.nombre}</p>
                    <p className="text-[11px] text-suave">
                      {tecnicos.length} {tecnicos.length === 1 ? 'técnico' : 'técnicos'}
                    </p>
                  </div>
                  <div className="inline-flex gap-1.5">
                    <button className="btn-editar" onClick={() => abrirEdicion(c)}>
                      Editar
                    </button>
                    <button
                      className="btn-peligro"
                      onClick={() => {
                        setErrorForm(null)
                        setAEliminar(c)
                      }}
                    >
                      Dar de baja
                    </button>
                  </div>
                </div>
                <ul className="mt-3 divide-y divide-borde text-sm">
                  {tecnicos.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 py-1.5" data-testid="tecnico">
                      <span className="min-w-0 truncate">{t.nombre}</span>
                      <button
                        className="btn-peligro"
                        onClick={() => {
                          setErrorForm(null)
                          setAQuitar({ cuadrilla: c, tecnico: t })
                        }}
                      >
                        Quitar
                      </button>
                    </li>
                  ))}
                  {tecnicos.length === 0 && <li className="py-1.5 text-xs text-suave">Sin técnicos asignados</li>}
                </ul>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button className="btn-editar" onClick={() => abrirAsignacion(c)}>
                    Asignar técnico
                  </button>
                  <button
                    className="btn-editar"
                    onClick={() => setCreandoTecnico(c)}
                  >
                    Nuevo técnico
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
        {cargando && <Cargando />}
        {error && <MensajeError mensaje={error} onReintentar={recargar} />}
        {!cargando && !error && cuadrillas.length === 0 && <Vacio>No hay cuadrillas cargadas.</Vacio>}
      </div>

      <Modal
        titulo={esAlta ? 'Nueva cuadrilla' : 'Editar cuadrilla'}
        abierto={!!editando}
        onCerrar={() => setEditando(null)}
      >
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="c-nombre">Nombre</label>
            <input
              id="c-nombre"
              className="campo"
              required
              maxLength={80}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
          {errorForm && <MensajeError mensaje={errorForm} />}
          <button className="btn-primario w-full" disabled={enviando || !nombre.trim()}>
            {enviando ? 'Guardando…' : esAlta ? 'Crear cuadrilla' : 'Guardar cambios'}
          </button>
        </form>
      </Modal>

      <Modal
        titulo={`Asignar técnico · ${asignando?.nombre ?? ''}`}
        abierto={!!asignando}
        onCerrar={() => setAsignando(null)}
      >
        <form onSubmit={asignar} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="c-tecnico">Técnico</label>
            <select
              id="c-tecnico"
              className="campo"
              value={tecnicoElegido}
              onChange={(e) => setTecnicoElegido(e.target.value)}
            >
              <option value="">Elegí un técnico</option>
              {tecnicosDisponibles.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre} · DNI {u.dni}
                  {u.cuadrillaNombre ? ` · en ${u.cuadrillaNombre}` : ' · sin cuadrilla'}
                </option>
              ))}
            </select>
          </div>
          {elegido?.cuadrillaNombre && (
            <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              {elegido.nombre} ya está en la cuadrilla <strong>{elegido.cuadrillaNombre}</strong>. Si lo asignás acá,
              dejará de pertenecer a esa cuadrilla.
            </p>
          )}
          {errorForm && <MensajeError mensaje={errorForm} />}
          <button className="btn-primario w-full" disabled={enviando || !elegido}>
            {enviando ? 'Asignando…' : elegido?.cuadrillaNombre ? 'Confirmar y mover' : 'Asignar'}
          </button>
        </form>
      </Modal>

      <Modal
        titulo={`Nuevo técnico · ${creandoTecnico?.nombre ?? ''}`}
        abierto={!!creandoTecnico}
        onCerrar={() => setCreandoTecnico(null)}
      >
        {creandoTecnico && (
          <FormularioUsuario
            usuario={null}
            cuadrillas={cuadrillas}
            cuadrillaFija={creandoTecnico}
            onGuardado={alCrearTecnico}
          />
        )}
      </Modal>

      <Modal titulo="Quitar técnico" abierto={!!aQuitar} onCerrar={() => setAQuitar(null)}>
        <div className="space-y-4">
          <p className="text-sm">
            ¿Quitar a <strong>{aQuitar?.tecnico.nombre}</strong> de la cuadrilla <strong>{aQuitar?.cuadrilla.nombre}</strong>?
            Solo se lo desasigna: el usuario sigue activo y puede asignarse a otra cuadrilla.
          </p>
          {errorForm && <MensajeError mensaje={errorForm} />}
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-secundario" onClick={() => setAQuitar(null)} disabled={enviando}>
              Cancelar
            </button>
            <button className="btn-primario bg-red-600 hover:bg-red-700" onClick={quitar} disabled={enviando}>
              {enviando ? 'Procesando…' : 'Quitar'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal titulo="Dar de baja cuadrilla" abierto={!!aEliminar} onCerrar={() => setAEliminar(null)}>
        <div className="space-y-4">
          <p className="text-sm">
            ¿Dar de baja la cuadrilla <strong>{aEliminar?.nombre}</strong>?
            {tecnicosAEliminar.length === 1 && ` Su técnico (${tecnicosAEliminar[0].nombre}) quedará sin cuadrilla.`}
            {tecnicosAEliminar.length > 1 &&
              ` Sus ${tecnicosAEliminar.length} técnicos (${tecnicosAEliminar.map((t) => t.nombre).join(', ')}) quedarán sin cuadrilla.`}{' '}
            Su historial se conserva.
          </p>
          {errorForm && <MensajeError mensaje={errorForm} />}
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-secundario" onClick={() => setAEliminar(null)} disabled={enviando}>
              Cancelar
            </button>
            <button className="btn-primario bg-red-600 hover:bg-red-700" onClick={eliminar} disabled={enviando}>
              {enviando ? 'Procesando…' : 'Dar de baja'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  )
}
