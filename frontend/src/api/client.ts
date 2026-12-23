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

async function extraerMensaje(res: Response): Promise<string> {
  const texto = await res.text().catch(() => '')
  if (texto) {
    try {
      const json = JSON.parse(texto)
      if (json && typeof json.message === 'string' && json.message) return json.message
    } catch {
      return texto
    }
  }
  switch (res.status) {
    case 401:
      return 'Tu sesión expiró. Volvé a ingresar.'
    case 403:
      return 'No tenés permisos para realizar esta operación.'
    case 404:
      return 'No se encontró el recurso solicitado.'
    default:
      return `Error ${res.status} al comunicarse con el servidor.`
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
    })
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servidor.')
  }

  if (!res.ok) {
    const mensaje = await extraerMensaje(res)
    if (res.status === 401 && opts.auth !== false) onUnauthorized?.()
    throw new ApiError(res.status, mensaje)
  }

  if (res.status === 204 || opts.ignorarCuerpo) return undefined as T
  if (opts.comoArchivo) return (await res.blob()) as T
  const texto = await res.text()
  return (texto ? JSON.parse(texto) : undefined) as T
}

export const api = {
  get: <T>(path: string, params?: Params) => request<T>('GET', path, { params }),
  archivo: (path: string) => request<Blob>('GET', path, { comoArchivo: true }),
  post: <T>(path: string, body?: unknown, opts?: Omit<RequestOptions, 'body'>) =>
    request<T>('POST', path, { ...opts, body }),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, params?: Params) => request<T>('PATCH', path, { params }),
  delete: <T>(path: string) => request<T>('DELETE', path),
}

export function mensajeDeError(e: unknown): string {
  if (e instanceof Error) return e.message
  return 'Ocurrió un error inesperado.'
}
