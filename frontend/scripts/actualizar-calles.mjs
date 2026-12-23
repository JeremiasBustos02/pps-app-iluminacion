/**
 * Baja de OpenStreetMap las calles y alturas de Lobería y las guarda en src/datos/calles-loberia.json.
 * Se corre a mano cuando cambian las calles (ver el README); no forma parte del build.
 *
 *   npm run calles                          baja los datos de Overpass
 *   npm run calles -- --desde osm.json      usa una respuesta de Overpass ya guardada
 *
 * Los datos son de los colaboradores de OpenStreetMap y el archivo se comparte con la misma licencia (ODbL 1.0).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const DESTINO = fileURLToPath(new URL('../src/datos/calles-loberia.json', import.meta.url))
const OVERPASS = 'https://overpass-api.de/api/interpreter'

/** Dónde hay luminarias: [sur, oeste, norte, este]. Las zonas no se pisan, así cada tramo cae en una sola. */
const LOCALIDADES = [
  { nombre: 'Lobería', caja: [-38.19, -58.812, -38.13, -58.725] },
  { nombre: 'Tamangueyú', caja: [-38.215, -58.76, -38.19, -58.725] },
  { nombre: 'Pieres', caja: [-38.405, -58.69, -38.374, -58.66] },
]

/** Las coordenadas se guardan como enteros, en cienmilésimos de grado (1 m), desde este punto. */
const BASE = [-38, -58]
/** Una altura más lejos que esto de su calle está mal cargada. */
const LEJOS_METROS = 60
/** Un vértice que se aparta menos que esto de la recta no cambia el trazado. */
const RECTA_METROS = 1.5
/** Con menos que esto la respuesta vino incompleta: no se pisa el archivo bueno. */
const MINIMO = { calles: 120, alturas: 2000 }

const consulta = `[out:json][timeout:90];(${LOCALIDADES.map(({ caja }) => {
  const zona = `(${caja.join(',')})`
  return `way["highway"]["name"]${zona};way["addr:interpolation"]${zona};nwr["addr:housenumber"]${zona};`
}).join('')});out geom;`

async function bajar() {
  for (let intento = 1; ; intento++) {
    const r = await fetch(OVERPASS, {
      method: 'POST',
      headers: { 'User-Agent': 'actualizar-calles/1.0' },
      body: new URLSearchParams({ data: consulta }),
      signal: AbortSignal.timeout(120_000),
    })
    if (r.ok) return r.json()
    // El servicio es público y suele estar cargado: 429, 502 y 504 se resuelven esperando
    if (intento === 4 || ![429, 502, 503, 504].includes(r.status)) {
      throw new Error(`Overpass respondió ${r.status}. Probá de nuevo en unos minutos.`)
    }
    console.log(`Overpass respondió ${r.status}; se reintenta en 30 segundos…`)
    await new Promise((listo) => setTimeout(listo, 30_000))
  }
}

const entero = ({ lat, lon }) => [Math.round((lat - BASE[0]) * 1e5), Math.round((lon - BASE[1]) * 1e5)]
const localidadDe = ([y, x]) => {
  const lat = BASE[0] + y / 1e5
  const lon = BASE[1] + x / 1e5
  return LOCALIDADES.findIndex(({ caja: [s, o, n, e] }) => lat >= s && lat < n && lon >= o && lon < e)
}

const METROS_LAT = 1.1095
const METROS_LON = 1.1132 * Math.cos((38.17 * Math.PI) / 180)

function distancia([y, x], [y1, x1], [y2, x2]) {
  const a = [(y1 - y) * METROS_LAT, (x1 - x) * METROS_LON]
  const d = [(y2 - y1) * METROS_LAT, (x2 - x1) * METROS_LON]
  const largo = d[0] ** 2 + d[1] ** 2
  const t = largo ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / largo)) : 0
  return Math.hypot(a[0] + t * d[0], a[1] + t * d[1])
}

const distanciaACalle = (punto, calle) =>
  Math.min(...calle.trazado.flatMap((t) => t.slice(1).map((p, i) => distancia(punto, t[i], p))))

const palabras = (nombre) =>
  nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length > 2)

/** Saca los vértices de más de un tramo recto (Douglas-Peucker). */
function simplificar(trazo) {
  let lejos = 0
  let maxima = 0
  for (let i = 1; i < trazo.length - 1; i++) {
    const metros = distancia(trazo[i], trazo[0], trazo.at(-1))
    if (metros > maxima) [lejos, maxima] = [i, metros]
  }
  if (maxima <= RECTA_METROS) return [trazo[0], trazo.at(-1)]
  return [...simplificar(trazo.slice(0, lejos + 1)).slice(0, -1), ...simplificar(trazo.slice(lejos))]
}

/** Cada fila menos la anterior: números chicos, que ocupan y comprimen mejor. */
const diferencias = (filas) => filas.flatMap((fila, i) => fila.map((v, j) => (i ? v - filas[i - 1][j] : v)))

function armar(elementos) {
  const calles = new Map()
  for (const e of elementos) {
    if (e.type !== 'way' || !e.tags?.highway || !e.tags.name) continue
    const puntos = e.geometry.map(entero)
    // Una ruta sigue más allá del pueblo: se guardan solo los tramos de cada localidad
    let abierto = null
    let anterior = -1
    for (let i = 1; i < puntos.length; i++) {
      const [a, b] = [puntos[i - 1], puntos[i]]
      const localidad = localidadDe([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])
      if (localidad < 0) {
        anterior = -1
        continue
      }
      if (localidad !== anterior) {
        const clave = `${e.tags.name}|${localidad}`
        if (!calles.has(clave)) calles.set(clave, { nombre: e.tags.name, localidad, trazado: [], alturas: new Map() })
        abierto = [a]
        calles.get(clave).trazado.push(abierto)
        anterior = localidad
      }
      abierto.push(b)
    }
  }

  // Los extremos de cada cuadra son más parejos que las alturas sueltas de los comercios: van primero
  const deCuadra = new Set(elementos.filter((e) => e.tags?.['addr:interpolation']).flatMap((e) => e.nodes))
  const direcciones = elementos
    .filter((e) => e.tags?.['addr:housenumber'] && e.tags['addr:street'])
    .sort((a, b) => Number(deCuadra.has(b.id)) - Number(deCuadra.has(a.id)))
  const descartadas = new Map()
  for (const e of direcciones) {
    const numero = Number(e.tags['addr:housenumber'])
    const lugar = e.type === 'node' ? e : (e.center ?? e.geometry?.[0])
    if (!Number.isInteger(numero) || numero <= 0 || !lugar) continue
    const punto = entero(lugar)
    const nombre = e.tags['addr:street']
    const calle = calleDe(calles, nombre, punto)
    if (!calle) descartadas.set(nombre, (descartadas.get(nombre) ?? 0) + 1)
    else if (!calle.alturas.has(numero)) calle.alturas.set(numero, punto)
  }
  if (descartadas.size) console.log('Alturas sin calle cercana, descartadas:', Object.fromEntries(descartadas))
  return [...calles.values()].sort((a, b) => a.localidad - b.localidad || a.nombre.localeCompare(b.nombre, 'es'))
}

/** La calle de una altura. Si el nombre no es igual ("Juan B. Justo"), vale la más cercana que comparta una palabra. */
function calleDe(calles, nombre, punto) {
  const cercanas = [...calles.values()]
    .map((calle) => ({ calle, metros: distanciaACalle(punto, calle) }))
    .filter((c) => c.metros <= LEJOS_METROS)
    .sort((a, b) => a.metros - b.metros)
  const buscadas = palabras(nombre)
  return (
    cercanas.find((c) => c.calle.nombre === nombre) ??
    cercanas.find((c) => palabras(c.calle.nombre).some((p) => buscadas.includes(p)))
  )?.calle
}

const desde = process.argv.indexOf('--desde')
const respuesta = desde > 0 ? JSON.parse(readFileSync(process.argv[desde + 1], 'utf8')) : await bajar()
const calles = armar(respuesta.elements)
const alturas = calles.reduce((suma, c) => suma + c.alturas.size, 0)
if (calles.length < MINIMO.calles || alturas < MINIMO.alturas) {
  throw new Error(`Vinieron ${calles.length} calles y ${alturas} alturas, menos de lo esperado. No se cambió el archivo.`)
}

const encabezado = {
  fuente: '© colaboradores de OpenStreetMap, https://www.openstreetmap.org/copyright',
  licencia: 'Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/',
  fecha: respuesta.osm3s.timestamp_osm_base.slice(0, 10),
  base: BASE,
  localidades: LOCALIDADES.map((l) => l.nombre),
}
// Una calle por renglón: así se ve en el diff qué cambió
const renglones = calles.map((c) =>
  JSON.stringify({
    nombre: c.nombre,
    localidad: c.localidad,
    trazado: c.trazado.map((t) => diferencias(simplificar(t))),
    alturas: diferencias([...c.alturas].sort(([a], [b]) => a - b).map(([numero, punto]) => [numero, ...punto])),
  }),
)
const texto = `${JSON.stringify(encabezado).slice(0, -1)},"calles":[\n${renglones.join(',\n')}\n]}\n`
writeFileSync(DESTINO, texto)
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`
console.log(
  `${calles.length} calles y ${alturas} alturas en ${DESTINO}: ${kb(Buffer.byteLength(texto))}, ${kb(gzipSync(texto).length)} comprimido`,
)
