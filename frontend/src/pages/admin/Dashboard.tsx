import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { reportesApi } from '../../api/endpoints'
import { Cargando, MensajeError, Vacio } from '../../components/Estados'
import { EncabezadoPagina } from '../../layouts/PanelLayout'
import { moneda } from '../../utils/format'
import { useCarga } from '../../utils/useCarga'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

function opcionesPeriodo() {
  const hoy = new Date()
  const lista = [{ valor: '', texto: 'Todo el período' }]
  for (let i = 0; i < 12; i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)
    lista.push({
      valor: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      texto: `${MESES[d.getMonth()]} ${d.getFullYear()}`,
    })
  }
  return lista
}

function rango(periodo: string): [string | undefined, string | undefined] {
  if (!periodo) return [undefined, undefined]
  const [a, m] = periodo.split('-').map(Number)
  const ultimo = new Date(a, m, 0).getDate()
  return [`${periodo}-01`, `${periodo}-${String(ultimo).padStart(2, '0')}`]
}

function Kpi({ rotulo, valor, unidad, detalle }: { rotulo: string; valor: string; unidad?: string; detalle: string }) {
  return (
    <div className="tarjeta p-4 md:p-5">
      <p className="rotulo">{rotulo}</p>
      <p className="mt-3 font-mono text-[22px] font-semibold md:text-[26px] leading-none">
        {valor}
        {unidad && valor !== '—' && <span className="ml-1 font-sans text-sm font-normal text-suave">{unidad}</span>}
      </p>
      <p className="mt-2 text-xs text-suave">{detalle}</p>
    </div>
  )
}

const ejes = { fontSize: 10, fontFamily: 'JetBrains Mono', fill: '#6b7387' }

export default function Dashboard() {
  const opciones = useMemo(opcionesPeriodo, [])
  const [periodo, setPeriodo] = useState(opciones[1].valor)
  const textoPeriodo = opciones.find((o) => o.valor === periodo)?.texto ?? ''

  const { datos, error, cargando, recargar } = useCarga(() => reportesApi.dashboard(...rango(periodo)), [periodo])

  const totalReclamos = datos?.reclamosPorZona.reduce((s, z) => s + z.total, 0) ?? 0
  const totalUnidades = datos?.materiales.porMaterial.reduce((s, m) => s + m.unidadesConsumidas, 0) ?? 0
  const tiposConsumidos = datos?.materiales.porMaterial.filter((m) => m.unidadesConsumidas > 0).length ?? 0
  const promedioDias =
    datos?.tiempoResolucion.promedioHoras != null ? datos.tiempoResolucion.promedioHoras / 24 : null
  const zonas = (datos?.reclamosPorZona ?? []).filter((z) => z.total > 0)
  const consumo = (datos?.materiales.porMaterial ?? [])
    .filter((m) => m.unidadesConsumidas > 0)
    .sort((a, b) => b.unidadesConsumidas - a.unidadesConsumidas)

  return (
    <>
      <EncabezadoPagina
        titulo="Dashboard de reportes"
        subtitulo={<span className="font-mono text-xs">{textoPeriodo} · Municipio de Lobería</span>}
      >
        <select className="campo w-auto py-1.5 text-xs" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
          {opciones.map((o) => (
            <option key={o.valor} value={o.valor}>{o.texto}</option>
          ))}
        </select>
      </EncabezadoPagina>

      <div className="space-y-5 p-4 md:p-6">
        {cargando && <Cargando />}
        {error && <MensajeError mensaje={error} onReintentar={recargar} />}

        {datos && !cargando && (
          <>
            <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
              <Kpi
                rotulo="Reclamos del período"
                valor={totalReclamos.toLocaleString('es-AR')}
                detalle={`${datos.reclamosPorZona.reduce((s, z) => s + z.activos, 0)} activos`}
              />
              <Kpi
                rotulo="Tiempo prom. resolución"
                valor={promedioDias != null ? promedioDias.toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '—'}
                unidad="días"
                detalle={
                  datos.tiempoResolucion.porcentajeDentroDePlazo != null
                    ? `${Math.round(datos.tiempoResolucion.porcentajeDentroDePlazo)}% dentro de plazo`
                    : 'Sin reclamos resueltos'
                }
              />
              <Kpi
                rotulo="Reparaciones completadas"
                valor={datos.reparaciones.total.toLocaleString('es-AR')}
                detalle={`${datos.tiempoResolucion.reclamosResueltos} reclamos resueltos`}
              />
              <Kpi
                rotulo="Materiales consumidos"
                valor={totalUnidades.toLocaleString('es-AR')}
                unidad="un."
                detalle={`${tiposConsumidos} tipos de materiales distintos`}
              />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <section className="tarjeta p-5">
                <p className="rotulo mb-4">Reclamos por zona — {textoPeriodo}</p>
                {zonas.length === 0 ? (
                  <Vacio>Sin reclamos en el período.</Vacio>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={zonas} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#eef0f4" />
                      <XAxis dataKey="zona" tick={ejes} axisLine={false} tickLine={false} interval={0} />
                      <YAxis tick={ejes} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip cursor={{ fill: '#f1f3f7' }} />
                      <Bar dataKey="total" name="Reclamos" fill="#1e3a8a" radius={[3, 3, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </section>

              <section className="tarjeta p-5">
                <p className="rotulo mb-4">Reparaciones por mes</p>
                {datos.reparaciones.porMes.length === 0 ? (
                  <Vacio>Sin reparaciones en el período.</Vacio>
                ) : (
                  <ResponsiveContainer width="100%" height={240}>
                    <LineChart data={datos.reparaciones.porMes} margin={{ top: 4, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid vertical={false} stroke="#eef0f4" />
                      <XAxis dataKey="nombre" tick={ejes} axisLine={false} tickLine={false} />
                      <YAxis tick={ejes} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="cantidad"
                        name="Reparaciones"
                        stroke="#1e3a8a"
                        strokeWidth={2}
                        dot={{ r: 3, fill: '#1e3a8a' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </section>
            </div>

            <section className="tarjeta overflow-x-auto">
              <p className="rotulo px-5 pb-3 pt-5">Consumo de materiales — {textoPeriodo}</p>
              <table className="w-full min-w-[520px] text-sm">
                <thead>
                  <tr className="border-y border-borde text-left">
                    <th className="rotulo px-5 py-2.5 font-normal">Material</th>
                    <th className="rotulo px-5 py-2.5 text-right font-normal">Cantidad usada</th>
                    <th className="rotulo px-5 py-2.5 text-right font-normal">Costo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {consumo.map((m) => (
                    <tr key={m.materialId}>
                      <td className="px-5 py-3">{m.material}</td>
                      <td className="px-5 py-3 text-right font-mono font-semibold">{m.unidadesConsumidas}</td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-suave">{moneda(m.costoConsumo)}</td>
                    </tr>
                  ))}
                </tbody>
                {consumo.length > 0 && (
                  <tfoot>
                    <tr className="border-t border-borde">
                      <td className="px-5 py-3 text-xs text-suave" colSpan={2}>Total consumido</td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-semibold">
                        {moneda(datos.materiales.costoConsumo)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
              {consumo.length === 0 && <Vacio>No hubo consumo de materiales en el período.</Vacio>}
            </section>
          </>
        )}
      </div>
    </>
  )
}
