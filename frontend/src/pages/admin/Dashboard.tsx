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
import { Icono, type NombreIcono } from '../../components/Icono'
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

const TONOS_KPI = {
  azul: 'bg-marca-50 text-marca-600 ring-marca-600/15',
  ambar: 'bg-amber-50 text-amber-600 ring-amber-600/20',
  verde: 'bg-green-50 text-green-700 ring-green-600/20',
  violeta: 'bg-violet-50 text-violet-700 ring-violet-600/20',
} as const

const BARRA_KPI = {
  azul: 'from-marca-500 to-sky-400',
  ambar: 'from-amber-400 to-orange-400',
  verde: 'from-green-500 to-emerald-400',
  violeta: 'from-violet-500 to-fuchsia-400',
} as const

function Kpi({
  rotulo,
  valor,
  unidad,
  detalle,
  icono,
  tono,
}: {
  rotulo: string
  valor: string
  unidad?: string
  detalle: string
  icono: NombreIcono
  tono: keyof typeof TONOS_KPI
}) {
  return (
    <div className="tarjeta relative overflow-hidden p-4 md:p-5">
      <span className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${BARRA_KPI[tono]}`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="rotulo">{rotulo}</p>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${TONOS_KPI[tono]}`} aria-hidden="true">
          <Icono nombre={icono} width={18} height={18} />
        </span>
      </div>
      <p className="mt-2 text-[26px] font-bold leading-none tracking-tight tabular-nums md:text-[30px]">
        {valor}
        {unidad && valor !== '—' && <span className="ml-1 font-sans text-sm font-normal text-suave">{unidad}</span>}
      </p>
      <p className="mt-2 text-xs text-suave">{detalle}</p>
    </div>
  )
}

const ejes = { fontSize: 12, fontFamily: 'Plus Jakarta Sans Variable', fill: '#64748b' }
const AZUL = '#2556e8'
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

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
        subtitulo={<span>{textoPeriodo} · Municipio de Lobería</span>}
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
                icono="portapapeles"
                tono="azul"
                valor={totalReclamos.toLocaleString('es-AR')}
                detalle={plural(datos.reclamosPorZona.reduce((s, z) => s + z.activos, 0), 'activo', 'activos')}
              />
              <Kpi
                rotulo="Tiempo prom. resolución"
                icono="reloj"
                tono="ambar"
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
                icono="checkCirculo"
                tono="verde"
                valor={datos.reparaciones.total.toLocaleString('es-AR')}
                detalle={plural(datos.tiempoResolucion.reclamosResueltos, 'reclamo resuelto', 'reclamos resueltos')}
              />
              <Kpi
                rotulo="Materiales consumidos"
                icono="caja"
                tono="violeta"
                valor={totalUnidades.toLocaleString('es-AR')}
                unidad="un."
                detalle={plural(tiposConsumidos, 'tipo de material', 'tipos de materiales distintos')}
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
                      <CartesianGrid vertical={false} stroke="#eef1f6" />
                      <XAxis dataKey="zona" tick={ejes} axisLine={false} tickLine={false} interval={0} />
                      <YAxis tick={ejes} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip cursor={{ fill: '#f5f7fb' }} />
                      <Bar dataKey="total" name="Reclamos" fill={AZUL} radius={[6, 6, 0, 0]} maxBarSize={36} />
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
                      <CartesianGrid vertical={false} stroke="#eef1f6" />
                      <XAxis dataKey="nombre" tick={ejes} axisLine={false} tickLine={false} />
                      <YAxis tick={ejes} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="cantidad"
                        name="Reparaciones"
                        stroke={AZUL}
                        strokeWidth={2}
                        dot={{ r: 4, fill: AZUL, strokeWidth: 0 }}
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
                  <tr className="border-y border-borde bg-marca-50/70 text-left">
                    <th className="rotulo px-5 py-2.5">Material</th>
                    <th className="rotulo px-5 py-2.5 text-right">Cantidad usada</th>
                    <th className="rotulo px-5 py-2.5 text-right">Costo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde [&>tr]:transition-colors [&>tr:hover]:bg-slate-50/70">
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
