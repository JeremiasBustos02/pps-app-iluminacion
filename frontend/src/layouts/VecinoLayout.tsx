import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/sesion'
import { Icono, type NombreIcono } from '../components/Icono'

const TABS: { a: string; texto: string; icono: NombreIcono }[] = [
  { a: '/vecino/mapa', texto: 'Mapa', icono: 'pin' },
  { a: '/vecino/reclamos', texto: 'Mis Reclamos', icono: 'portapapeles' },
  { a: '/vecino/perfil', texto: 'Perfil', icono: 'usuario' },
]

export function VecinoLayout() {
  const { usuario } = useAuth()
  const { pathname } = useLocation()
  const contenido = useRef<HTMLDivElement>(null)

  useEffect(() => {
    contenido.current?.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-white md:max-w-none md:bg-fondo">
      <header className="hidden shrink-0 bg-marca-700 text-white md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/60">Municipio de Lobería</p>
            <p className="text-lg font-semibold">Alumbrado Público</p>
          </div>
          <nav className="flex items-center gap-1">
            {TABS.map((t) => (
              <NavLink
                key={t.a}
                to={t.a}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition ${
                    isActive ? 'bg-white/15 font-medium' : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icono nombre={t.icono} width={16} height={16} />
                {t.texto}
              </NavLink>
            ))}
            <span className="ml-4 border-l border-white/20 pl-4 text-sm text-white/80">{usuario?.nombre}</span>
          </nav>
        </div>
      </header>

      <div ref={contenido} className="min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>

      <nav className="grid shrink-0 grid-cols-3 border-t border-borde bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map((t) => (
          <NavLink
            key={t.a}
            to={t.a}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[11px] ${
                isActive ? 'font-medium text-marca-700' : 'text-suave'
              }`
            }
          >
            <Icono nombre={t.icono} width={20} height={20} />
            {t.texto}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

/** Encabezado de pantalla: barra azul en celular, título de página en desktop. */
export function EncabezadoVecino({
  rotulo,
  titulo,
  onVolver,
  accion,
}: {
  rotulo: string
  titulo: string
  onVolver?: () => void
  accion?: React.ReactNode
}) {
  return (
    <header className="sticky top-0 z-[1100] flex items-center gap-3 bg-marca-700 px-4 py-3.5 text-white md:static md:bg-transparent md:px-0 md:pb-5 md:pt-0 md:text-tinta">
      {onVolver && (
        <button
          onClick={onVolver}
          aria-label="Volver"
          className="-ml-1 p-1 md:ml-0 md:rounded-lg md:border md:border-borde md:bg-white md:p-2 md:text-tinta"
        >
          <Icono nombre="flechaIzq" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-white/70 md:text-[10px] md:text-suave">
          {rotulo}
        </p>
        <p className="truncate text-[15px] font-semibold md:text-xl">{titulo}</p>
      </div>
      {accion && <div className="md:hidden">{accion}</div>}
    </header>
  )
}

/** Contenedor de pantallas de contenido del vecino: ancho completo en celular, tarjeta centrada en desktop. */
export function PaginaVecino({ children, ancho = 'max-w-2xl' }: { children: React.ReactNode; ancho?: string }) {
  return <div className={`md:mx-auto md:px-6 md:py-8 ${ancho}`}>{children}</div>
}

export function TarjetaVecino({ children }: { children: React.ReactNode }) {
  return <div className="md:overflow-hidden md:rounded-xl md:border md:border-borde md:bg-white md:shadow-sm">{children}</div>
}
