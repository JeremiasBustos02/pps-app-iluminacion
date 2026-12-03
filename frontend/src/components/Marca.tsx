import { Link } from 'react-router-dom'
import { INICIO_POR_ROL, useAuth } from '../auth/sesion'

const ISOTIPO_MUNICIPIO = `${import.meta.env.BASE_URL}isotipo-loberia.png`

/**
 * Isotipo del Municipio de Lobería. Por defecto va sobre una placa blanca (se lee sobre las barras azules);
 * `sinPlaca` lo muestra directo, para fondos claros.
 */
export function Isotipo({ tamano = 40, sinPlaca }: { tamano?: number; sinPlaca?: boolean }) {
  if (sinPlaca) {
    return (
      <img
        src={ISOTIPO_MUNICIPIO}
        alt=""
        width={tamano}
        height={tamano}
        className="shrink-0 select-none"
        draggable={false}
      />
    )
  }
  const interior = Math.round(tamano * 0.78)
  return (
    <span
      className="flex shrink-0 items-center justify-center bg-white shadow-[0_4px_14px_-4px_rgb(0_0_0/0.35)] ring-1 ring-black/5"
      style={{ width: tamano, height: tamano, borderRadius: Math.round(tamano * 0.28) }}
    >
      <img
        src={ISOTIPO_MUNICIPIO}
        alt=""
        width={interior}
        height={interior}
        className="select-none"
        draggable={false}
      />
    </span>
  )
}

export const NOMBRE_SISTEMA = 'SIGAPM'
export const NOMBRE_COMPLETO = 'Sistema Integral de Gestión de Alumbrado Público Municipal'

/**
 * Marca del sistema para las barras de color: isotipo municipal + sigla y nombre del sistema.
 * Es un enlace al inicio: el de cada rol si hay sesión, o el ingreso si no la hay.
 * `oscura` usa texto oscuro (para fondos claros). `subtitulo` reemplaza al nombre completo.
 */
export function Marca({ subtitulo, oscura, tamano = 40 }: { subtitulo?: string; oscura?: boolean; tamano?: number }) {
  const { usuario } = useAuth()
  const bajada = subtitulo ?? NOMBRE_COMPLETO
  return (
    <Link
      to={usuario ? INICIO_POR_ROL[usuario.rol] : '/login'}
      className="group flex items-center gap-3 rounded-xl"
      aria-label={`${NOMBRE_SISTEMA}, ir al inicio`}
      title="Ir al inicio"
    >
      <Isotipo tamano={tamano} />
      <div className="min-w-0 leading-tight" aria-hidden="true">
        <p
          className={`text-[17px] font-extrabold tracking-[0.04em] ${oscura ? 'text-tinta' : 'text-white'}`}
        >
          {NOMBRE_SISTEMA}
        </p>
        <p className={`max-w-[15rem] text-[11px] leading-snug ${oscura ? 'text-suave' : 'text-white/70'}`}>{bajada}</p>
      </div>
    </Link>
  )
}
