const BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '')

const TOKEN_KEY = 'alumbrado.token'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // almacenamiento no disponible: la sesión dura lo que la pestaña
  }
}

type Params = Record<string, string | number | boolean | null | undefined>

function buildUrl(path: string, params?: Params) {
  const url = `${BASE_URL}${path}`
  if (!params) return url
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.append(k, String(v))
  }
  const s = qs.toString()
  return s ? `${url}?${s}` : url
}

const SIN_CONEXION = 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.'
const SERVIDOR_CAIDO = 'El servicio no está respondiendo. Probá de nuevo en un momento.'
/** Un servidor que acepta el pedido y no contesta dejaría la pantalla cargando para siempre. */
const ESPERA_MAXIMA_MS = 30_000

/**
 * Solo se muestra tal cual el `message` que arma nuestro backend para un pedido rechazado (4xx). Lo demás (texto
 * suelto, HTML del proxy, errores 5xx) se reemplaza por un mensaje propio.
 */
async function extraerMensaje(res: Response, opts: RequestOptions): Promise<string> {
  if (res.status >= 500) return SERVIDOR_CAIDO
  try {
    const json = await res.json()
    if (json && typeof json.message === 'string' && json.message) return json.message
  } catch {
    // no es JSON: va el mensaje propio
  }
  switch (res.status) {
    case 401:
      return opts.auth === false ? 'DNI o contraseña incorrectos.' : 'Tu sesión venció. Ingresá de nuevo.'
    case 403:
      return 'No tenés permiso para hacer esto.'
    case 404:
      return opts.noEncontrado ?? 'No encontramos lo que buscabas.'
    case 413:
      return 'El archivo es demasiado grande.'
    case 429:
      return 'Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.'
    default:
      return 'No pudimos completar el pedido. Revisá los datos y probá de nuevo.'
  }
}

interface RequestOptions {
  params?: Params
  body?: unknown
  auth?: boolean
  /** No interpreta el cuerpo de la respuesta (endpoints cuya respuesta no se usa). */
  ignorarCuerpo?: boolean
  /** La respuesta es un archivo, no JSON. */
  comoArchivo?: boolean
  /** Qué decir si el servidor responde 404. */
  noEncontrado?: string
}

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = opts.comoArchivo ? {} : { Accept: 'application/json' }
  // Con FormData el navegador arma el Content-Type (incluye el separador)
  const formulario = opts.body instanceof FormData ? opts.body : null
  if (opts.body !== undefined && !formulario) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (opts.auth !== false && token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(buildUrl(path, opts.params), {
      method,
      headers,
      body: formulario ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      // Solo al consultar: cortar un envío que quizás llegó invitaría a cargarlo dos veces
      signal: method === 'GET' ? AbortSignal.timeout?.(ESPERA_MAXIMA_MS) : undefined,
    })
  } catch (e) {
    throw new ApiError(0, e instanceof DOMException && e.name === 'TimeoutError' ? SERVIDOR_CAIDO : SIN_CONEXION)
  }

  if (!res.ok) {
    const mensaje = await extraerMensaje(res, opts)
    if (res.status === 401 && opts.auth !== false) onUnauthorized?.()
    throw new ApiError(res.status, mensaje)
  }

  if (res.status === 204 || opts.ignorarCuerpo) return undefined as T
  try {
    if (opts.comoArchivo) return (await res.blob()) as T
    const texto = await res.text()
    return (texto ? JSON.parse(texto) : undefined) as T
  } catch {
    // La respuesta se cortó, o llegó una página HTML en lugar de los datos
    throw new ApiError(0, SERVIDOR_CAIDO)
  }
}

export const api = {
  get: <T>(path: string, params?: Params, noEncontrado?: string) => request<T>('GET', path, { params, noEncontrado }),
  archivo: (path: string) => request<Blob>('GET', path, { comoArchivo: true }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'body'>) =>
    request<T>('POST', path, { ...opts, body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, params?: Params) => request<T>('PATCH', path, { params }),
  delete: <T>(path: string) => request<T>('DELETE', path),
}

export function mensajeDeError(e: unknown): string {
  // Cualquier otro error es del navegador o del código: su texto es técnico y suele estar en inglés
  return e instanceof ApiError ? e.message : 'Algo salió mal. Probá de nuevo.'
}
