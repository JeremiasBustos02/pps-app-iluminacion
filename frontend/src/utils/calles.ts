/**
 * Búsqueda por calle y altura, y por esquina, sobre un archivo propio de calles (datos de OpenStreetMap, ver el
 * README). Todo se calcula en el teléfono: lo que escribe el vecino no se manda a ningún servidor.
 */

type Punto = [lat: number, lon: number]

/** Formato de src/datos/calles-loberia.json, que arma scripts/actualizar-calles.mjs. */
export interface ArchivoCalles {
  base: number[]
  localidades: string[]
  calles: {
    nombre: string
    localidad: number
    /** Cada trazo: lat, lon, y después la diferencia con el punto anterior. */
    trazado: number[][]
    /** Ternas altura, lat, lon; cada una es la diferencia con la anterior. */
    alturas: number[]
  }[]
}

export interface Calle {
  /** Nombre para mostrar; fuera de la ciudad de Lobería lleva la localidad. */
  nombre: string
  trazado: Punto[][]
  /** Ordenadas de menor a mayor. */
  alturas: { numero: number; punto: Punto }[]
  palabras: string[]
  /** Tipo de calle y títulos ("avenida", "general"): ayudan a elegir, pero nadie está obligado a escribirlos. */
  opcionales: string[]
  /** Se puede agregar para distinguir calles que se llaman igual: "Ruta 227 Pieres". */
  localidad: string[]
}

export interface Lugar {
  tipo: 'altura' | 'esquina' | 'calle'
  nombre: string
  punto: Punto
  /** Solo para 'calle': qué contarle a quien buscó. */
  detalle?: 'falta-altura' | 'altura-desconocida' | 'calle-sin-alturas'
}

export type Resultado =
  | { tipo: 'luminaria'; id: number }
  | { tipo: 'lugares'; lugares: Lugar[] }
  | { tipo: 'no-se-cruzan' }
  | { tipo: 'nada' }

/** Hasta dónde se estima una altura a partir de las conocidas: dos cuadras. */
const HUECO_ALTURAS = 200
/** Pasado el final de la calle, cuánto se tolera. */
const FUERA_DE_RANGO = 100
/** Las dos manos de una avenida se dibujan separadas y no siempre tocan a la calle que cruza. */
const CRUCE_METROS = 25
const SOBRE_CALLE_METROS = 25
/** Hasta acá una altura sirve para nombrar una luz. */
export const ALTURA_CERCA_METROS = 60

const METROS_POR_GRADO = 110_950
const METROS_POR_GRADO_LON = 111_320 * Math.cos((38.17 * Math.PI) / 180)

/** Distancia en metros. A la escala de un pueblo alcanza con tomar el terreno como plano. */
export function metrosEntre(a: Punto, b: Punto) {
  return Math.hypot((a[0] - b[0]) * METROS_POR_GRADO, (a[1] - b[1]) * METROS_POR_GRADO_LON)
}

/** El lugar del segmento a-b más cercano al punto; `t` va de 0 (en a) a 1 (en b). */
function proyectar(p: Punto, a: Punto, b: Punto) {
  const dy = (b[0] - a[0]) * METROS_POR_GRADO
  const dx = (b[1] - a[1]) * METROS_POR_GRADO_LON
  const py = (p[0] - a[0]) * METROS_POR_GRADO
  const px = (p[1] - a[1]) * METROS_POR_GRADO_LON
  const largo = dy * dy + dx * dx
  const t = largo ? Math.max(0, Math.min(1, (py * dy + px * dx) / largo)) : 0
  const punto = entre(a, b, t)
  return { t, punto, metros: metrosEntre(p, punto) }
}

const entre = (a: Punto, b: Punto, t: number): Punto => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]

/* ───────────────────────────── Nombres ───────────────────────────── */

const ABREVIATURAS: Record<string, string> = {
  av: 'avenida', avda: 'avenida', avd: 'avenida', ave: 'avenida',
  bv: 'boulevard', bvar: 'boulevard', bvard: 'boulevard', blvd: 'boulevard', bulevar: 'boulevard',
  pje: 'pasaje', psje: 'pasaje', dg: 'diagonal', diag: 'diagonal',
  gral: 'general', gdor: 'gobernador', gob: 'gobernador', pte: 'presidente', pdte: 'presidente', pres: 'presidente',
  cnel: 'coronel', cap: 'capitan', tte: 'teniente', sgto: 'sargento', cdte: 'comandante', alte: 'almirante',
  dr: 'doctor', dra: 'doctora', ing: 'ingeniero', int: 'intendente', mtro: 'ministro', prof: 'profesor',
  lib: 'libertador', fco: 'francisco', prov: 'provincia', sto: 'santo', sta: 'santa', hno: 'hermano',
  primero: '1', '1ro': '1', '1ero': '1', '1o': '1', nueve: '9', once: '11', veinticinco: '25', septiembre: 'setiembre',
}

const OPCIONALES = new Set([
  'avenida', 'calle', 'boulevard', 'pasaje', 'diagonal', 'general', 'gobernador', 'presidente', 'coronel', 'capitan',
  'teniente', 'sargento', 'comandante', 'almirante', 'doctor', 'doctora', 'ingeniero', 'intendente', 'ministro',
  'profesor', 'libertador', 'provincial', 'don',
])
const CONECTORES = new Set(['de', 'del', 'la', 'las', 'el', 'los'])

/** Minúsculas, sin tildes ni signos, y con las abreviaturas completas. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(\d)\s*[º°ª]/g, '$1')
    .replace(/\brp\.?\s*(?=\d)/g, 'ruta provincial ')
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((p) => ABREVIATURAS[p] ?? p)
    .join(' ')
}

function separar(nombre: string) {
  const todas = normalizar(nombre).split(' ').filter((p) => p && !CONECTORES.has(p))
  return { palabras: todas.filter((p) => !OPCIONALES.has(p)), opcionales: todas.filter((p) => OPCIONALES.has(p)) }
}

/** Cómo suena, para perdonar la ortografía: Paz y Pas, Yrigoyen e Irigoyen. */
const sonido = (p: string) =>
  p
    .replace(/h/g, '')
    .replace(/z|c(?=[ei])/g, 's')
    .replace(/qu|k/g, 'c')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/y/g, 'i')
    .replace(/(.)\1/g, '$1')

/** Letras de diferencia entre dos palabras; dos letras cambiadas de lugar cuentan como una. */
function diferencia(a: string, b: string) {
  const filas = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) filas[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const igual = a[i - 1] === b[j - 1] ? 0 : 1
      filas[i][j] = Math.min(filas[i - 1][j] + 1, filas[i][j - 1] + 1, filas[i - 1][j - 1] + igual)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        filas[i][j] = Math.min(filas[i][j], filas[i - 2][j - 2] + 1)
      }
    }
  }
  return filas[a.length][b.length]
}

/** Qué tan parecida es una palabra escrita a una del nombre: 0 igual, 1 a medio escribir, 2 con errores, o null. */
function parecido(escrita: string, real: string): number | null {
  if (escrita === real) return 0
  // Los números no se corrigen: 9 de Julio no es 11 de Septiembre
  if (/\d/.test(escrita) || /\d/.test(real)) return null
  if ((escrita.length >= 3 || escrita.length === 1) && real.startsWith(escrita)) return 1
  if (real.length === 1 && escrita.startsWith(real)) return 1
  if (sonido(escrita) === sonido(real)) return 2
  if (escrita.length < 4) return null
  return diferencia(escrita, real) <= (escrita.length >= 7 ? 2 : 1) ? 2 : null
}

/** Qué tan bien responde una calle a lo escrito (menos es mejor), o null si alguna palabra no aparece. */
function puntaje(escritas: string[], calle: Calle): number | null {
  const libres = [...calle.palabras, ...calle.localidad]
  let propias = calle.palabras.length
  let peor = 0
  for (const escrita of escritas) {
    let mejor: { i: number; costo: number } | null = null
    for (let i = 0; i < libres.length; i++) {
      const costo = parecido(escrita, libres[i])
      if (costo != null && (!mejor || costo < mejor.costo)) mejor = { i, costo }
    }
    if (!mejor) return null
    libres.splice(mejor.i, 1)
    if (mejor.i < propias) propias--
    peor = Math.max(peor, mejor.costo)
  }
  // La localidad sola no nombra a ninguna calle
  if (propias === calle.palabras.length) return null
  return peor * 2 + (propias ? 1 : 0)
}

/** Las calles que mejor coinciden con el nombre escrito. "España" trae España, y no también Juan España. */
export function buscarCalles(calles: Calle[], nombre: string): Calle[] {
  const { palabras, opcionales } = separar(nombre)
  // Una letra suelta vale como inicial ("L. N. Alem"), pero sola no dice nada
  if (!palabras.some((p) => p.length > 1)) return []
  let mejor = Infinity
  let halladas: Calle[] = []
  for (const calle of calles) {
    const p = puntaje(palabras, calle)
    if (p == null || p > mejor) continue
    if (p < mejor) halladas = []
    mejor = p
    halladas.push(calle)
  }
  // "Av. San Martín" es la avenida; "San Martín" puede ser cualquiera de las que se llaman así
  const coinciden = (c: Calle) => opcionales.filter((o) => c.opcionales.includes(o)).length
  const maximo = Math.max(0, ...halladas.map(coinciden))
  return halladas.filter((c) => coinciden(c) === maximo)
}

/* ───────────────────────────── Lugares ───────────────────────────── */

export function prepararCalles(archivo: ArchivoCalles): Calle[] {
  const [lat0, lon0] = archivo.base
  const lugar = (y: number, x: number): Punto => [lat0 + y / 1e5, lon0 + x / 1e5]
  const acumular = (plano: number[], ancho: number) => {
    const filas: number[][] = []
    let anterior: number[] = Array(ancho).fill(0)
    for (let i = 0; i < plano.length; i += ancho) {
      anterior = anterior.map((v, j) => v + plano[i + j])
      filas.push(anterior)
    }
    return filas
  }
  return archivo.calles.map((c) => ({
    nombre: c.localidad === 0 ? c.nombre : `${c.nombre}, ${archivo.localidades[c.localidad]}`,
    trazado: c.trazado.map((t) => acumular(t, 2).map(([y, x]) => lugar(y, x))),
    alturas: acumular(c.alturas, 3).map(([numero, y, x]) => ({ numero, punto: lugar(y, x) })),
    ...separar(c.nombre),
    localidad: normalizar(archivo.localidades[c.localidad]).split(' '),
  }))
}

/** Dónde queda una altura, estimada entre las conocidas de la misma vereda; null si no hay ninguna cerca. */
export function ubicarAltura(calle: Calle, numero: number): Punto | null {
  const vereda = calle.alturas.filter((a) => a.numero % 2 === numero % 2)
  const siguiente = vereda.find((a) => a.numero >= numero)
  const anterior = vereda[(siguiente ? vereda.indexOf(siguiente) : vereda.length) - 1]
  if (siguiente?.numero === numero) return siguiente.punto
  if (anterior && siguiente && siguiente.numero - anterior.numero <= HUECO_ALTURAS) {
    return entre(anterior.punto, siguiente.punto, (numero - anterior.numero) / (siguiente.numero - anterior.numero))
  }
  let cercana: Calle['alturas'][number] | null = null
  let minima = FUERA_DE_RANGO
  for (const a of calle.alturas) {
    const hueco = Math.abs(a.numero - numero)
    if (hueco <= minima) [cercana, minima] = [a, hueco]
  }
  return cercana?.punto ?? null
}

function segmentos(calle: Calle): [Punto, Punto][] {
  return calle.trazado.flatMap((t) => t.slice(1).map((b, i): [Punto, Punto] => [t[i], b]))
}

function sobreCalle(p: Punto, calle: Calle) {
  let mejor = { punto: p, metros: Infinity }
  for (const [a, b] of segmentos(calle)) {
    const { punto, metros } = proyectar(p, a, b)
    if (metros < mejor.metros) mejor = { punto, metros }
  }
  return mejor
}

/** Dónde se cruzan dos calles, o null si no se tocan. */
export function ubicarEsquina(una: Calle, otra: Calle): Punto | null {
  let mejor: Punto | null = null
  let minima = CRUCE_METROS
  for (const [a, b] of segmentos(una)) {
    for (const [c, d] of segmentos(otra)) {
      const cruce = cortar(a, b, c, d)
      if (cruce) return cruce
      // Si no se cortan, lo más cercano está siempre en una de las cuatro puntas
      for (const [p, q, r] of [[a, c, d], [b, c, d], [c, a, b], [d, a, b]]) {
        const { punto, metros } = proyectar(p, q, r)
        if (metros < minima) [mejor, minima] = [entre(p, punto, 0.5), metros]
      }
    }
  }
  return mejor
}

function cortar(a: Punto, b: Punto, c: Punto, d: Punto): Punto | null {
  const ab = [b[0] - a[0], b[1] - a[1]]
  const cd = [d[0] - c[0], d[1] - c[1]]
  const cruz = ab[0] * cd[1] - ab[1] * cd[0]
  if (!cruz) return null
  const ac = [c[0] - a[0], c[1] - a[1]]
  const t = (ac[0] * cd[1] - ac[1] * cd[0]) / cruz
  const u = (ac[0] * ab[1] - ac[1] * ab[0]) / cruz
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? entre(a, b, t) : null
}

/** Un punto representativo de la calle: donde está la luz del medio, porque una ruta puede tener kilómetros sin luces. */
function medioDe(calle: Calle, luces: Luz[]): Punto {
  const propias = luces
    .map((l) => sobreCalle([l.latitud, l.longitud], calle))
    .filter((s) => s.metros <= SOBRE_CALLE_METROS)
    .map((s) => s.punto)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (propias.length) return propias[propias.length >> 1]
  const tramos = segmentos(calle)
  return entre(...tramos[tramos.length >> 1], 0.5)
}

/* ───────────────────────────── Búsqueda ───────────────────────────── */

interface Luz {
  latitud: number
  longitud: number
}

const LUMINARIA = /^(?:(?:luminaria|luz|poste)\s*)?(?:n(?:ro|um|[º°])?\.?\s*|n[uú]mero\s*)?#?\s*(\d+)$/i
const CON_ALTURA = /^(.*?[^\s,])[\s,]+(?:(?:al|altura|n(?:ro|um|[º°])?\.?|n[uú]mero|#)\s*)?(\d{1,5})$/i
const ESQUINA = /\s+(?:y|e|esq\.?|esquina(?:\s+con)?)\s+|\s*[&/]\s*/i

/** Interpreta lo escrito. Las luces solo se usan para elegir a qué parte de una calle ir. */
export function buscarLugar(calles: Calle[], texto: string, luces: Luz[] = []): Resultado {
  const limpio = texto.trim().replace(/\s+/g, ' ')
  const luminaria = LUMINARIA.exec(limpio)
  if (luminaria) return { tipo: 'luminaria', id: Number(luminaria[1]) }

  const partes = limpio.replace(/^esq(?:uina|\.)?\s+(?:de\s+)?/i, '').split(ESQUINA)
  if (partes.length === 2 && partes[0] && partes[1]) return buscarEsquina(calles, partes[0], partes[1])

  const conAltura = CON_ALTURA.exec(limpio)
  if (conAltura) {
    // En "Ruta 227" el número es parte del nombre, no una altura
    const nombreEntero = buscarCalles(calles, limpio)
    if (!nombreEntero.length) return buscarAltura(calles, conAltura[1], Number(conAltura[2]), luces)
  }
  const halladas = buscarCalles(calles, limpio)
  if (!halladas.length) return { tipo: 'nada' }
  return {
    tipo: 'lugares',
    lugares: halladas.map((c) => enCalle(c, c.alturas.length ? 'falta-altura' : 'calle-sin-alturas', luces)),
  }
}

function enCalle(calle: Calle, detalle: Lugar['detalle'], luces: Luz[]): Lugar {
  return { tipo: 'calle', nombre: calle.nombre, punto: medioDe(calle, luces), detalle }
}

function buscarAltura(calles: Calle[], nombre: string, numero: number, luces: Luz[]): Resultado {
  const halladas = buscarCalles(calles, nombre)
  if (!halladas.length) return { tipo: 'nada' }
  const lugares = halladas.flatMap((calle): Lugar[] => {
    const punto = ubicarAltura(calle, numero)
    return punto ? [{ tipo: 'altura', nombre: `${calle.nombre} ${numero}`, punto }] : []
  })
  // Si una sola de las que se llaman igual llega a esa altura, es esa
  if (lugares.length) return { tipo: 'lugares', lugares }
  return {
    tipo: 'lugares',
    lugares: halladas.map((c) => enCalle(c, c.alturas.length ? 'altura-desconocida' : 'calle-sin-alturas', luces)),
  }
}

function buscarEsquina(calles: Calle[], una: string, otra: string): Resultado {
  const primeras = buscarCalles(calles, una)
  const segundas = buscarCalles(calles, otra)
  if (!primeras.length || !segundas.length) return { tipo: 'nada' }
  const lugares = primeras.flatMap((a) =>
    segundas.flatMap((b): Lugar[] => {
      const punto = a === b ? null : ubicarEsquina(a, b)
      return punto ? [{ tipo: 'esquina', nombre: `${a.nombre.split(',')[0]} y ${b.nombre}`, punto }] : []
    }),
  )
  return lugares.length ? { tipo: 'lugares', lugares } : { tipo: 'no-se-cruzan' }
}

/* ───────────────────────────── "Cerca de…" ───────────────────────────── */

/** La altura más cercana al punto, estimada entre las dos vecinas de cada vereda. */
function alturaCerca(p: Punto, calle: Calle) {
  let mejor = { numero: 0, metros: Infinity }
  for (const paridad of [0, 1]) {
    const vereda = calle.alturas.filter((a) => a.numero % 2 === paridad)
    vereda.forEach((a, i) => {
      const b = vereda[i + 1]
      const seguida = b && b.numero - a.numero <= HUECO_ALTURAS ? b : a
      const { t, metros } = proyectar(p, a.punto, seguida.punto)
      // De a dos, para no pasar a la vereda de enfrente
      const numero = a.numero + 2 * Math.round((t * (seguida.numero - a.numero)) / 2)
      if (metros < mejor.metros) mejor = { numero, metros }
    })
  }
  return mejor.metros <= ALTURA_CERCA_METROS ? mejor : null
}

/**
 * Cómo nombrar una luz: "España 202" si hay una altura cerca, o solo la calle donde esa zona no tiene alturas.
 * Null si no hay nada cerca.
 */
export function cercaDe(calles: Calle[], luz: Luz): string | null {
  const p: Punto = [luz.latitud, luz.longitud]
  const conAltura = (calle: Calle) => {
    const altura = alturaCerca(p, calle)
    return altura && { nombre: `${calle.nombre} ${altura.numero}`, metros: altura.metros }
  }

  const pegadas = calles
    .map((calle) => ({ calle, metros: sobreCalle(p, calle).metros }))
    .filter((c) => c.metros <= SOBRE_CALLE_METROS)
    .sort((a, b) => a.metros - b.metros)
  for (const { calle } of pegadas) {
    const altura = conAltura(calle)
    if (altura) return altura.nombre
  }
  if (pegadas.length) return pegadas[0].calle.nombre

  let mejor: { nombre: string; metros: number } | null = null
  for (const calle of calles) {
    const altura = conAltura(calle)
    if (altura && (!mejor || altura.metros < mejor.metros)) mejor = altura
  }
  return mejor?.nombre ?? null
}
