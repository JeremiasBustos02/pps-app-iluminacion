import { api, ApiError } from './client'
import type {
  Componente,
  Cuadrilla,
  EstadoReclamo,
  FiltrosReclamos,
  FotoReclamo,
  HojaDeRuta,
  HojaDelDia,
  LoginResponse,
  Luminaria,
  LuminariaAlta,
  LuminariaDetalle,
  LuminariaHistorial,
  LuminariaMapa,
  Material,
  Pagina,
  PreferenciasAvisos,
  PreferenciasAvisosRequest,
  Reclamo,
  ReclamoActivo,
  ReclamoListado,
  ReclamoPaquete,
  ReclamoRequest,
  RegistroRequest,
  ReparacionRequest,
  ReparacionResponse,
  ReporteDashboard,
  ResumenReclamos,
  TipoMovimiento,
  TipoReclamo,
  UsuarioRequest,
  UsuarioResponse,
  Zona,
} from '../types/api'

export const authApi = {
  login: (dni: number, password: string) =>
    api.post<LoginResponse>('/auth/login', { dni, password }, { auth: false }),
  registro: (datos: RegistroRequest) =>
    api.post<UsuarioResponse>('/auth/registro', datos, { auth: false }),
  /** Responde lo mismo exista o no la cuenta. */
  recuperar: (dni: number) => api.post<{ message: string }>('/auth/recuperar', { dni }, { auth: false }),
  restablecer: (token: string, password: string) =>
    api.post<void>('/auth/restablecer', { token, password }, { auth: false }),
}

/** Datos propios del vecino que tiene la sesión. */
export const perfilApi = {
  notificaciones: () => api.get<PreferenciasAvisos>('/perfil/notificaciones'),
  guardarNotificaciones: (datos: PreferenciasAvisosRequest) =>
    api.put<PreferenciasAvisos>('/perfil/notificaciones', datos),
}

export const luminariasApi = {
  mapa: (zonaId?: number) => api.get<LuminariaMapa[]>('/luminarias/mapa', { zonaId }),
  obtener: (id: number) => api.get<Luminaria>(`/luminarias/${id}`, undefined, 'No encontramos esa luz. Elegila en el mapa.'),
  reclamosActivos: (id: number) => api.get<ReclamoActivo[]>(`/luminarias/${id}/reclamos-activos`),
  detalle: (id: number) => api.get<LuminariaDetalle>(`/luminarias/${id}/detalle`),
  historial: (id: number) => api.get<LuminariaHistorial>(`/luminarias/${id}/historial`),
  /** RF-06: alta de un punto de luz (solo administrador). */
  crear: (datos: LuminariaAlta) => api.post<Luminaria>('/luminarias', datos),
}

export const zonasApi = {
  listar: () => api.get<Zona[]>('/zonas'),
}

export const tiposReclamoApi = {
  listar: () => api.get<TipoReclamo[]>('/tc'),
}

export const reclamosApi = {
  /** Solo administrador. */
  listar: ({ estados, ...filtros }: FiltrosReclamos, pagina = 1, tamano = 20) =>
    api.get<Pagina<ReclamoListado>>('/reclamos', { ...filtros, estado: estados?.join(','), pagina, tamano }),
  /** Recorre todas las páginas: para armar una hoja de ruta hay que poder elegir entre todos. */
  listarTodos: async (filtros: FiltrosReclamos) => {
    const todos: ReclamoListado[] = []
    for (let pagina = 1, total = 1; pagina <= total; pagina++) {
      const p = await reclamosApi.listar(filtros, pagina, 100)
      todos.push(...p.items)
      total = p.totalPaginas
    }
    return todos
  },
  resumen: () => api.get<ResumenReclamos>('/reclamos/resumen'),
  obtener: (id: number) => api.get<Reclamo>(`/reclamos/${id}`),
  paquete: (id: number) => api.get<ReclamoPaquete>(`/reclamos/${id}/paquete`, undefined, 'No encontramos ese reclamo.'),
  seguimiento: (numero: string) =>
    api.get<Reclamo>(
      `/reclamos/seguimiento/${encodeURIComponent(numero)}`,
      undefined,
      'No encontramos un reclamo con ese número. Revisalo y probá de nuevo.',
    ),
  misReclamos: () => api.get<Reclamo[]>('/reclamos/mis-reclamos'),
  crear: (datos: ReclamoRequest) => api.post<Reclamo>('/reclamos', datos),
  cambiarEstado: (id: number, estado: EstadoReclamo, observacion: string) =>
    api.patch<Reclamo>(`/reclamos/${id}/estado`, { estado, observacion }),
  /** Única forma de sacar un reclamo de ESPERA_EDEA. 409: otra persona ya registró la respuesta. */
  responderEdea: (id: number, resuelto: boolean, detalle: string) =>
    api.post<Reclamo>(`/reclamos/${id}/respuesta-edea`, { resuelto, detalle }),
}

export const fotosApi = {
  listar: (reclamoId: number) => api.get<FotoReclamo[]>(`/reclamos/${reclamoId}/fotos`),
  descargar: (reclamoId: number, fotoId: number) => api.archivo(`/reclamos/${reclamoId}/fotos/${fotoId}`),
  subir: (reclamoId: number, foto: Blob) => {
    const datos = new FormData()
    datos.append('foto', foto, 'foto.jpg')
    return api.post<FotoReclamo>(`/reclamos/${reclamoId}/fotos`, datos)
  },
  /** Sube de a una; devuelve las que fallaron. */
  subirVarias: async (reclamoId: number, fotos: Blob[]) => {
    const fallidas: Blob[] = []
    for (const foto of fotos) await fotosApi.subir(reclamoId, foto).catch(() => fallidas.push(foto))
    return fallidas
  },
}

export const hojasRutaApi = {
  /** null: el técnico todavía no tiene cuadrilla (409). */
  miHojaDelDia: () =>
    api.get<HojaDelDia[]>('/hojas-de-ruta/mi-hoja-del-dia').catch((e) => {
      if (e instanceof ApiError && e.status === 409) return null
      throw e
    }),
  atender: (reclamoId: number, datos: ReparacionRequest) =>
    api.post<ReparacionResponse>(
      `/hojas-de-ruta/mi-hoja-del-dia/reclamos/${reclamoId}/atender`,
      datos,
    ),
  crear: (cuadrillaId: number, fecha: string) =>
    api.post<HojaDeRuta>('/hojas-de-ruta', { cuadrilla: { id: cuadrillaId }, fecha }),
  agregarReclamos: (hojaDeRutaId: number, reclamoIds: number[]) =>
    api.post<void>('/hoja-ruta-reclamos/batch', { hojaDeRutaId, reclamoIds }, { ignorarCuerpo: true }),
}

export const usuariosApi = {
  listar: () => api.get<UsuarioResponse[]>('/usuarios'),
  crear: (datos: UsuarioRequest) => api.post<UsuarioResponse>('/usuarios', datos),
  actualizar: (id: number, datos: UsuarioRequest) => api.put<UsuarioResponse>(`/usuarios/${id}`, datos),
  eliminar: (id: number) => api.delete<void>(`/usuarios/${id}`),
}

export const cuadrillasApi = {
  listar: () => api.get<Cuadrilla[]>('/cuadrillas'),
  crear: (nombre: string) => api.post<Cuadrilla>('/cuadrillas', { nombre }),
  actualizar: (id: number, nombre: string) => api.put<Cuadrilla>(`/cuadrillas/${id}`, { nombre }),
  eliminar: (id: number) => api.delete<void>(`/cuadrillas/${id}`),
  /** Asigna al técnico; si estaba en otra cuadrilla, lo mueve. */
  asignarTecnico: (cuadrillaId: number, tecnicoId: number) =>
    api.post<unknown>('/cuadrilla-tecnicos', { cuadrillaId, tecnicoId }, { ignorarCuerpo: true }),
  /** Solo quita la asignación: el usuario no se da de baja. */
  quitarTecnico: (cuadrillaId: number, tecnicoId: number) =>
    api.delete<void>(`/cuadrilla-tecnicos/cuadrilla/${cuadrillaId}/tecnico/${tecnicoId}`),
}

export const materialesApi = {
  listar: () => api.get<Material[]>('/materiales'),
  crear: (datos: { nombre: string; cantidad: number; precioUnitario: number | null }) =>
    api.post<Material>('/materiales', datos),
  movimiento: (id: number, cantidad: number, tipo: TipoMovimiento) =>
    api.patch<Material>(`/materiales/${id}/stock`, { cantidad, tipo }),
}

export const componentesApi = {
  listar: () => api.get<Componente[]>('/componentes'),
}

export const reportesApi = {
  dashboard: (desde?: string, hasta?: string) =>
    api.get<ReporteDashboard>('/reportes/dashboard', { desde, hasta }),
}
