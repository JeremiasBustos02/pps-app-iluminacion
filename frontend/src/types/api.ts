export type Rol = 'VECINO' | 'TECNICO' | 'ADMINISTRADOR'

export type EstadoReclamo =
  | 'PENDIENTE'
  | 'ASIGNADO'
  | 'ESPERA_EDEA'
  | 'ESPERA_MATERIAL'
  | 'RESUELTO'
  | 'CERRADO'
  | 'RECHAZADO'

export type ColorLuminaria = 'VERDE' | 'AMARILLO' | 'ROJO'

export interface LoginResponse {
  token: string
  tipo: string
  id: number
  nombre: string
  dni: number
  rol: Rol
}

export interface RegistroRequest {
  nombre: string
  email: string
  password: string
  dni: number
  celular?: string
  calle?: string
  numeroCalle?: number
  referenciaDomicilio?: string
  avisosEmail?: boolean
  avisosWhatsapp?: boolean
}

/** Lo que el vecino puede cambiar de sus avisos (RF-12). */
export interface PreferenciasAvisosRequest {
  celular?: string
  avisosEmail: boolean
  avisosWhatsapp: boolean
}

export interface PreferenciasAvisos {
  email: string
  celular: string | null
  avisosEmail: boolean
  avisosEmailFecha: string | null
  avisosWhatsapp: boolean
  avisosWhatsappFecha: string | null
}

/** Alta / edición de usuarios por el administrador (RF-04). En la edición, password vacío no la cambia. */
export interface UsuarioRequest {
  nombre: string
  rol: Rol
  email: string
  password?: string
  dni: number
  celular?: string | null
  calle?: string | null
  numeroCalle?: number | null
  referenciaDomicilio?: string | null
  cuadrillaId?: number | null
}

export interface UsuarioResponse {
  id: number
  nombre: string
  rol: Rol
  email: string
  dni: number
  celular: string | null
  calle: string | null
  numeroCalle: number | null
  referenciaDomicilio: string | null
  cuadrillaId: number | null
  cuadrillaNombre: string | null
}

export interface Zona {
  id: number
  nombre: string
  areaUrbana: boolean
}

export interface LuminariaMapa {
  id: number
  latitud: number
  longitud: number
  color: ColorLuminaria
  marcaGris: boolean
  zonaId: number | null
  zonaNombre: string | null
}

export interface Luminaria {
  id: number
  potencia: string | null
  columna: string | null
  tipo: string | null
  estado: string | null
  zonaId: number | null
  zonaNombre: string | null
  latitud: number
  longitud: number
}

export interface LuminariaAlta {
  latitud: number
  longitud: number
  tipo: 'LED' | 'Halógeno'
  zonaId: number
  potencia?: string
  columna?: string
}

export interface ObservacionVecino {
  reclamoId: number
  numeroSeguimiento: string
  tipoReclamo: string
  prioridad: number
  estado: EstadoReclamo
  fecha: string
  observacion: string | null
}

export interface LuminariaDetalle {
  id: number
  color: ColorLuminaria
  marcaGris: boolean
  zonaNombre: string | null
  latitud: number
  longitud: number
  tecnologia: string | null
  potencia: string | null
  columna: string | null
  estado: string | null
  observacionesVecino: ObservacionVecino[]
}

export interface ReparacionResumen {
  id: number
  observacion: string
  fecha: string
  tecnicos: string[]
  componentesAveriados: string[]
}

export interface LuminariaHistorial {
  luminariaId: number
  tipo: string | null
  estado: string | null
  zona: string | null
  reclamos: {
    id: number
    numeroSeguimiento: string
    tipoReclamo: string
    estado: EstadoReclamo
    fecha: string
    observacionesCuadrilla: ReparacionResumen[]
  }[]
}

export interface TipoReclamo {
  id: number
  nombre: string
  prioridad: number
  descripcion: string | null
}

/** Reclamo abierto sobre una luminaria, sin datos de quién lo cargó. */
export interface ReclamoActivo {
  numeroSeguimiento: string
  estado: EstadoReclamo
  tipoReclamoNombre: string
  fecha: string
}

export interface ReclamoRequest {
  luminariaId: number
  tipoReclamoId: number
  observacion?: string
}

export interface FotoReclamo {
  id: number
  tipoMime: string
  tamanioBytes: number
  fechaCarga: string
}

export interface Reclamo {
  id: number
  numeroSeguimiento: string
  estado: EstadoReclamo
  fecha: string
  tiempoEstimado: number | null
  slaPausado: boolean
  /** Desde cuándo espera a EDEA (null si no está esperando). */
  slaPausadoDesde: string | null
  fechaEstimadaResolucion: string | null
  luminariaId: number
  tipoReclamoId: number
  tipoReclamoNombre: string
  usuarioId: number | null
  usuarioNombre: string | null
}

/** Una página de un listado; la primera es la 1. */
export interface Pagina<T> {
  items: T[]
  pagina: number
  tamano: number
  total: number
  totalPaginas: number
}

/** Hoja de ruta por la que pasó un reclamo. Vigente: de hoy o futura, de una cuadrilla activa. */
export interface HojaDeReclamo {
  id: number
  fecha: string
  cuadrilla: string
  vigente: boolean
}

/** Un reclamo en el listado del administrador. */
export interface ReclamoListado {
  id: number
  numeroSeguimiento: string
  estado: EstadoReclamo
  fecha: string
  slaPausadoDesde: string | null
  /** null con el plazo en pausa. */
  fechaEstimadaResolucion: string | null
  vencido: boolean
  /** Figura asignado a una cuadrilla pero no está en ninguna hoja vigente: nadie lo va a ver. */
  sinAtender: boolean
  tipoReclamoId: number
  tipoReclamoNombre: string
  prioridad: number | null
  luminariaId: number
  zona: string | null
  usuarioNombre: string | null
  /** La vigente o, si no hay, la última. */
  hoja: HojaDeReclamo | null
}

export type OrdenReclamos = 'ANTIGUEDAD' | 'VENCIMIENTO' | 'PRIORIDAD' | 'ESPERA_EDEA'

export interface FiltrosReclamos {
  estados?: EstadoReclamo[]
  zonaId?: number
  /** AAAA-MM-DD, los dos días inclusive. */
  desde?: string
  hasta?: string
  vencidos?: boolean
  sinAtender?: boolean
  /** Los que necesitan una hoja de ruta: pendientes y sin atender. */
  porAsignar?: boolean
  prioridad?: 'ALTA' | 'MEDIA' | 'BAJA'
  texto?: string
  orden?: OrdenReclamos
}

export interface ResumenReclamos {
  sinAtender: number
  vencidos: number
  esperaEdea: number
}

export interface DisponibilidadMateriales {
  bloqueadoPorMaterial: boolean
  repuestos: {
    componenteId: number
    componente: string
    materialId: number | null
    material: string | null
    disponible: boolean
  }[]
}

export interface ReclamoPaquete {
  id: number
  numeroSeguimiento: string
  estado: EstadoReclamo
  fecha: string
  tiempoEstimado: number | null
  slaPausado: boolean
  fechaEstimadaResolucion: string | null
  minutosPausa: number | null
  vencido: boolean
  sinAtender: boolean
  observacionVecino: string | null
  tipoReclamo: { id: number; nombre: string; prioridad: number }
  vecino: { id: number; nombre: string; dni: number; email: string } | null
  luminaria: { id: number; tipo: string | null; estado: string | null; zona: string | null }
  historial: {
    estadoAnterior: EstadoReclamo | null
    estadoNuevo: EstadoReclamo
    observacion: string | null
    fechaCambio: string
  }[]
  /** De la más nueva a la más vieja. */
  hojas: HojaDeReclamo[]
  observacionesCuadrilla: ReparacionResumen[]
  disponibilidadMateriales: DisponibilidadMateriales | null
}

export interface ReclamoEnHoja {
  id: number
  numeroSeguimiento: string
  estado: EstadoReclamo
  tipoReclamo: string
  prioridad: number
  luminariaId: number
  zona: string | null
  observacionVecino: string | null
  fechaLimite: string | null
  pendienteDeAtencion: boolean
}

export interface HojaDelDia {
  id: number
  fecha: string
  cuadrillaId: number
  cuadrilla: string
  reclamos: ReclamoEnHoja[]
}

/** Una hoja de ruta en el listado del administrador. */
export interface HojaListado {
  id: number
  fecha: string
  cuadrillaId: number
  cuadrilla: string
  vigente: boolean
  reclamos: number
  /** Siguen abiertos y no pasaron a otra hoja. */
  pendientes: number
}

export interface ReclamoDeHoja extends ReclamoListado {
  /** La última hoja a la que se lo reasignó después de esta. */
  pasoA: HojaDeReclamo | null
}

export interface HojaDetalle {
  hoja: HojaListado
  reclamos: ReclamoDeHoja[]
}

export interface FiltrosHojas {
  /** AAAA-MM-DD, los dos días inclusive. */
  desde?: string
  hasta?: string
  cuadrillaId?: number
}

export interface Cuadrilla {
  id: number
  nombre: string
}

export interface MaterialUsado {
  materialId: number
  cantidad: number
}

export interface ReparacionRequest {
  observacion: string
  tecnicosIds?: number[]
  materialesUsados?: MaterialUsado[]
  componentesDanadosIds?: number[]
}

export interface ReparacionResponse {
  id: number
  observacion: string
  fecha: string
  reclamoId: number
  reclamoNumeroSeguimiento: string
  estadoReclamo: EstadoReclamo
  disponibilidadMateriales: DisponibilidadMateriales | null
}

export interface Material {
  id: number
  nombre: string
  cantidad: number
  precioUnitario: number | null
}

export interface Componente {
  id: number
  nombre: string
  descripcion: string | null
  repuesto: Material | null
}

export type TipoMovimiento = 'INGRESO' | 'EGRESO'

export interface ReporteDashboard {
  desde: string | null
  hasta: string | null
  reclamosPorZona: {
    zona: string
    total: number
    activos: number
    resueltos: number
    rechazados: number
  }[]
  tiempoResolucion: {
    reclamosResueltos: number
    promedioHoras: number | null
    dentroDePlazo: number
    porcentajeDentroDePlazo: number | null
    porTipo: { tipoReclamo: string; resueltos: number; promedioHoras: number | null }[]
  }
  reparaciones: {
    total: number
    porCuadrilla: { nombre: string; cantidad: number }[]
    porMes: { nombre: string; cantidad: number }[]
  }
  materiales: {
    costoConsumo: number | null
    inversionReposicion: number | null
    porMaterial: {
      materialId: number
      material: string
      unidadesConsumidas: number
      costoConsumo: number | null
      unidadesRepuestas: number
      inversionReposicion: number | null
    }[]
  }
}
