import { useState, type FormEvent } from 'react'
import { mensajeDeError } from '../../api/client'
import { materialesApi } from '../../api/endpoints'
import { useAviso } from '../../components/avisoContexto'
import { Chip } from '../../components/Badges'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { Icono } from '../../components/Icono'
import { Modal } from '../../components/Modal'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import type { Material, TipoMovimiento } from '../../types/api'
import { moneda } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

const STOCK_BAJO = 5

function estadoStock(cantidad: number) {
  if (cantidad <= 0) return { tono: 'sin' as const, texto: 'Sin stock', clase: 'text-red-600' }
  if (cantidad <= STOCK_BAJO) return { tono: 'bajo' as const, texto: 'Bajo', clase: 'text-amber-600' }
  return { tono: 'ok' as const, texto: 'OK', clase: '' }
}

export default function Stock() {
  const { datos, setDatos, error, cargando, recargar } = useCarga(() => materialesApi.listar())
  const avisar = useAviso()

  const [altaAbierta, setAltaAbierta] = useState(false)
  const [alta, setAlta] = useState({ nombre: '', cantidad: '0', precio: '' })
  const [movimiento, setMovimiento] = useState<{ material: Material; tipo: TipoMovimiento } | null>(null)
  const [cantidadMov, setCantidadMov] = useState('1')
  const [errorForm, setErrorForm] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const materiales = [...(datos ?? [])].sort((a, b) => a.nombre.localeCompare(b.nombre))

  const reemplazar = (m: Material) =>
    setDatos((prev) => (prev ? prev.map((x) => (x.id === m.id ? m : x)) : prev))

  const crear = async (e: FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setErrorForm(null)
    try {
      const m = await materialesApi.crear({
        nombre: alta.nombre.trim(),
        cantidad: Number(alta.cantidad) || 0,
        precioUnitario: alta.precio ? Number(alta.precio) : null,
      })
      setDatos((prev) => [...(prev ?? []), m])
      avisar(`Material ${m.nombre} dado de alta.`)
      setAltaAbierta(false)
      setAlta({ nombre: '', cantidad: '0', precio: '' })
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const mover = async (e: FormEvent) => {
    e.preventDefault()
    if (!movimiento) return
    setEnviando(true)
    setErrorForm(null)
    try {
      const m = await materialesApi.movimiento(movimiento.material.id, Number(cantidadMov), movimiento.tipo)
      reemplazar(m)
      avisar(
        `${movimiento.tipo === 'INGRESO' ? 'Ingreso' : 'Egreso'} de ${cantidadMov} u. de ${m.nombre} registrado. Stock actual: ${m.cantidad}.`,
      )
      setMovimiento(null)
    } catch (err) {
      setErrorForm(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  const abrirMovimiento = (material: Material, tipo: TipoMovimiento) => {
    setErrorForm(null)
    setCantidadMov('1')
    setMovimiento({ material, tipo })
  }

  return (
    <>
      <EncabezadoPagina titulo="Gestión de stock" subtitulo="Materiales y repuestos disponibles">
        <button
          className="btn-primario"
          onClick={() => {
            setErrorForm(null)
            setAltaAbierta(true)
          }}
        >
          <Icono nombre="mas" width={16} height={16} />
          Alta de material
        </button>
      </EncabezadoPagina>

      <div className="p-4 md:p-6">
        <ul className="space-y-3 md:hidden">
          {materiales.map((m) => {
            const est = estadoStock(m.cantidad)
            return (
              <li key={m.id} className="tarjeta p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium">{m.nombre}</p>
                  <Chip tono={est.tono}>{est.texto}</Chip>
                </div>
                <div className="mt-2 flex items-end justify-between gap-3">
                  <div>
                    <p className="rotulo">Stock actual</p>
                    <p className={`font-mono text-xl font-semibold ${est.clase}`}>{m.cantidad}</p>
                    <p className="font-mono text-[11px] text-suave">{moneda(m.precioUnitario)} c/u</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      className="btn-chico px-3"
                      onClick={() => abrirMovimiento(m, 'INGRESO')}
                    >
                      Ingreso
                    </button>
                    <button
                      className="btn-chico px-3"
                      disabled={m.cantidad <= 0}
                      onClick={() => abrirMovimiento(m, 'EGRESO')}
                    >
                      Egreso
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        <div className="tarjeta overflow-x-auto max-md:mt-3 max-md:border-0 max-md:bg-transparent">
          <table className="hidden w-full min-w-[640px] text-sm md:table">
            <thead>
              <tr className="border-b border-borde bg-marca-50/70 text-left">
                <th className="rotulo px-5 py-3">Material</th>
                <th className="rotulo px-5 py-3 text-right">Stock actual</th>
                <th className="rotulo px-5 py-3 text-right">Precio unitario</th>
                <th className="rotulo px-5 py-3 text-center">Estado</th>
                <th className="rotulo px-5 py-3 text-right">Movimientos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borde [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/70">
              {materiales.map((m) => {
                const est = estadoStock(m.cantidad)
                return (
                  <tr key={m.id}>
                    <td className="px-5 py-3.5 font-medium">{m.nombre}</td>
                    <td className={`px-5 py-3.5 text-right font-mono ${est.clase}`}>{m.cantidad}</td>
                    <td className="px-5 py-3.5 text-right font-mono text-xs text-suave">{moneda(m.precioUnitario)}</td>
                    <td className="px-5 py-3.5 text-center">
                      <Chip tono={est.tono}>{est.texto}</Chip>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          className="btn-chico"
                          onClick={() => abrirMovimiento(m, 'INGRESO')}
                        >
                          Ingreso
                        </button>
                        <button
                          className="btn-chico"
                          disabled={m.cantidad <= 0}
                          onClick={() => abrirMovimiento(m, 'EGRESO')}
                        >
                          Egreso
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {cargando && <Cargando />}
          {error && <div className="p-5"><MensajeError mensaje={error} onReintentar={recargar} /></div>}
          {!cargando && !error && materiales.length === 0 && <Vacio>No hay materiales cargados.</Vacio>}
        </div>
        <p className="mt-3 text-xs text-suave">Se marca como stock bajo a partir de {STOCK_BAJO} unidades.</p>
      </div>

      <Modal titulo="Alta de material" abierto={altaAbierta} onCerrar={() => setAltaAbierta(false)}>
        <form onSubmit={crear} className="space-y-4">
          <div>
            <label className="etiqueta" htmlFor="nombre">Nombre</label>
            <input
              id="nombre"
              className="campo"
              value={alta.nombre}
              onChange={(e) => setAlta({ ...alta, nombre: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="etiqueta" htmlFor="cantidad">Stock inicial</label>
              <input
                id="cantidad"
                type="number"
                min={0}
                className="campo"
                value={alta.cantidad}
                onChange={(e) => setAlta({ ...alta, cantidad: e.target.value })}
              />
            </div>
            <div>
              <label className="etiqueta" htmlFor="precio">Precio unitario</label>
              <input
                id="precio"
                type="number"
                min={0}
                step="0.01"
                className="campo"
                value={alta.precio}
                onChange={(e) => setAlta({ ...alta, precio: e.target.value })}
              />
            </div>
          </div>
          {errorForm && <MensajeError mensaje={errorForm} />}
          <button className="btn-primario w-full" disabled={enviando || !alta.nombre.trim()}>
            {enviando ? 'Guardando…' : 'Guardar material'}
          </button>
        </form>
      </Modal>

      <Modal
        titulo={movimiento ? `${movimiento.tipo === 'INGRESO' ? 'Ingreso' : 'Egreso'} · ${movimiento.material.nombre}` : ''}
        abierto={!!movimiento}
        onCerrar={() => setMovimiento(null)}
      >
        <form onSubmit={mover} className="space-y-4">
          <p className="text-sm text-suave">Stock actual: {movimiento?.material.cantidad}</p>
          <div>
            <label className="etiqueta" htmlFor="cantMov">Cantidad</label>
            <input
              id="cantMov"
              type="number"
              min={1}
              max={movimiento?.tipo === 'EGRESO' ? movimiento.material.cantidad : undefined}
              className="campo"
              value={cantidadMov}
              onChange={(e) => setCantidadMov(e.target.value)}
              required
            />
          </div>
          {errorForm && <MensajeError mensaje={errorForm} />}
          <button className="btn-primario w-full" disabled={enviando || Number(cantidadMov) < 1}>
            {enviando ? 'Guardando…' : 'Registrar movimiento'}
          </button>
        </form>
      </Modal>
    </>
  )
}
