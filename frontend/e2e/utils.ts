import { expect, request as crearContexto, type APIRequestContext, type Page } from '@playwright/test'

export type Rol = 'VECINO' | 'TECNICO' | 'ADMINISTRADOR'

export interface Sesion {
  token: string
  id: number
  nombre: string
  dni: number
  rol: Rol
}

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:8080/api'

export const PASSWORD_PRUEBA = 'Prueba123'

/** Sufijo único por ejecución para no chocar con datos de corridas anteriores. */
export function sufijo() {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
}

/** DNI aleatorio de 8 dígitos en un rango que no usan las personas reales de prueba. */
export function dniUnico() {
  return 90_000_000 + Math.floor(Math.random() * 9_999_999)
}

export function credencialesAdmin() {
  const dni = Number(process.env.E2E_ADMIN_DNI)
  const password = process.env.E2E_ADMIN_PASSWORD
  if (!dni || !password) {
    throw new Error('Definí E2E_ADMIN_DNI y E2E_ADMIN_PASSWORD con un usuario ADMINISTRADOR existente.')
  }
  return { dni, password }
}

/** Cliente de la API autenticado, para preparar datos sin pasar por la interfaz. */
export class Api {
  private constructor(
    private readonly ctx: APIRequestContext,
    readonly sesion: Sesion,
  ) {}

  static async login(dni: number, password: string): Promise<Api> {
    const anonimo = await crearContexto.newContext({ baseURL: `${API_URL}/` })
    const res = await anonimo.post('auth/login', { data: { dni, password } })
    expect(res.ok(), `login de ${dni}: ${await res.text()}`).toBeTruthy()
    const sesion = (await res.json()) as Sesion
    await anonimo.dispose()
    const ctx = await crearContexto.newContext({
      baseURL: `${API_URL}/`,
      extraHTTPHeaders: { Authorization: `Bearer ${sesion.token}` },
    })
    return new Api(ctx, sesion)
  }

  static async admin() {
    const { dni, password } = credencialesAdmin()
    return Api.login(dni, password)
  }

  /** Registra un vecino por el endpoint público y devuelve su sesión. */
  static async registrarVecino(nombre = `Vecino ${sufijo()}`) {
    const dni = dniUnico()
    const anonimo = await crearContexto.newContext({ baseURL: `${API_URL}/` })
    const res = await anonimo.post('auth/registro', {
      data: { nombre, dni, email: `vecino.${dni}@e2e.local`, password: PASSWORD_PRUEBA },
    })
    expect(res.ok(), await res.text()).toBeTruthy()
    await anonimo.dispose()
    return Api.login(dni, PASSWORD_PRUEBA)
  }

  async get<T>(ruta: string): Promise<T> {
    const res = await this.ctx.get(ruta)
    expect(res.ok(), `GET ${ruta}: ${await res.text()}`).toBeTruthy()
    return res.json()
  }

  async archivo(ruta: string): Promise<Buffer> {
    const res = await this.ctx.get(ruta)
    expect(res.ok(), `GET ${ruta}: ${res.status()}`).toBeTruthy()
    return res.body()
  }

  async post<T>(ruta: string, data: unknown): Promise<T> {
    const res = await this.ctx.post(ruta, { data })
    expect(res.ok(), `POST ${ruta}: ${await res.text()}`).toBeTruthy()
    return res.json()
  }

  crearCuadrilla(nombre = `Cuadrilla E2E ${sufijo()}`) {
    return this.post<{ id: number; nombre: string }>('cuadrillas', { nombre })
  }

  crearUsuario(datos: { nombre: string; rol: Rol; cuadrillaId?: number }) {
    const dni = dniUnico()
    return this.post<{ id: number; dni: number; nombre: string; email: string }>('usuarios', {
      ...datos,
      dni,
      email: `${datos.rol.toLowerCase()}.${dni}@e2e.local`,
      password: PASSWORD_PRUEBA,
    })
  }

  crearMaterial(nombre: string, cantidad: number, precioUnitario = 1000) {
    return this.post<{ id: number; nombre: string; cantidad: number }>('materiales', {
      nombre,
      cantidad,
      precioUnitario,
    })
  }

  crearReclamo(luminariaId: number, tipoReclamoId = 1, observacion?: string) {
    return this.post<{ id: number; numeroSeguimiento: string }>('reclamos', {
      luminariaId,
      tipoReclamoId,
      observacion,
    })
  }

  /** Arma la hoja de ruta de hoy (o de hace unos días) de la cuadrilla con ese reclamo. */
  async asignarHoy(cuadrillaId: number, reclamoId: number, haceDias = 0) {
    const dia = new Date()
    dia.setDate(dia.getDate() - haceDias)
    const fecha = `${dia.toLocaleDateString('sv-SE')}T12:00:00` // AAAA-MM-DD en hora local
    const hoja = await this.post<{ id: number }>('hojas-de-ruta', { cuadrilla: { id: cuadrillaId }, fecha })
    // Sin leer el cuerpo: esta respuesta no es JSON válido (la aplicación también la ignora)
    const res = await this.ctx.post('hoja-ruta-reclamos/batch', { data: { hojaDeRutaId: hoja.id, reclamoIds: [reclamoId] } })
    expect(res.status()).toBe(201)
  }

  async cambiarEstado(reclamoId: number, estado: string) {
    const res = await this.ctx.patch(`reclamos/${reclamoId}/estado`, { params: { estado, observacion: 'Prueba E2E' } })
    expect(res.ok(), await res.text()).toBeTruthy()
  }

  async dispose() {
    await this.ctx.dispose()
  }
}

/** Abre la app con la sesión ya iniciada (evita repetir el login por la interfaz en cada test). */
export async function entrarCon(page: Page, api: Api, ruta: string) {
  const { token, id, nombre, dni, rol } = api.sesion
  await page.addInitScript(
    ([t, u]) => {
      localStorage.setItem('alumbrado.token', t)
      localStorage.setItem('alumbrado.usuario', u)
    },
    [token, JSON.stringify({ id, nombre, dni, rol })] as const,
  )
  await page.goto(ruta)
}

/** Luminaria al azar entre las cargadas por la migración de datos reales. */
export function luminariaAlAzar() {
  return 1 + Math.floor(Math.random() * 2900)
}
