import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/sesion'
import { Icono, type NombreIcono } from '../components/Icono'
import { BotonTema } from '../components/BotonTema'
import { BotonWhatsapp } from '../components/BotonWhatsapp'
import { Marca } from '../components/Marca'
import { iniciales } from '../utils/format'
import { siHayWhatsapp } from '../utils/whatsappConfig'

const TABS: { a: string; texto: string; icono: NombreIcono }[] = [
  { a: '/vecino/mapa', texto: 'Mapa', icono: 'pin' },
  { a: '/vecino/reclamos', texto: 'Mis reclamos', icono: 'portapapeles' },
  { a: '/vecino/perfil', texto: 'Perfil', icono: 'usuario' },
]

export function VecinoLayout() {
  const { usuario } = useAuth()
  const { pathname } = useLocation()
  const contenido = useRef<HTMLDivElement>(null)
  // En los pasos del reclamo y la confirmación no van la navegación del celular ni WhatsApp, para no distraer
  const enReclamo = pathname.startsWith('/vecino/reclamo/')

  useEffect(() => {
    contenido.current?.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="mx-auto flex h-full max-w-md flex-col bg-superficie md:max-w-none md:bg-transparent">
      <header className="barra-marca-horizontal hidden shrink-0 text-white md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-3">
          <Marca vecino />
          <nav className="flex items-center gap-1 rounded-2xl bg-white/10 p-1 ring-1 ring-white/10" aria-label="Secciones">
            {TABS.map((t) => (
              <NavLink
                key={t.a}
                to={t.a}
                className={({ isActive }) =>
                  `flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm transition ${
                    isActive
                      ? 'bg-white font-semibold text-[#1d44c7] shadow-suave'
                      : 'font-medium text-white/80 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icono nombre={t.icono} width={16} height={16} />
                {t.texto}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <BotonTema sobreColor />
            <span className="flex items-center gap-2.5 text-sm font-medium">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold" aria-hidden="true">
                {iniciales(usuario?.nombre)}
              </span>
              <span className="max-lg:sr-only">{usuario?.nombre}</span>
            </span>
          </div>
        </div>
      </header>

      {/* relative: sin él, los controles ocultos (sr-only) se escapan de este scroll y se desplaza la página entera */}
      <div ref={contenido} className="relative min-h-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>

      {!enReclamo && (
        <nav
          className="grid shrink-0 grid-cols-3 border-t border-borde bg-superficie/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
          aria-label="Secciones"
        >
          {TABS.map((t) => (
            <NavLink
              key={t.a}
              to={t.a}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 py-2 text-sm ${
                  isActive ? 'font-semibold text-marca-700' : 'font-medium text-suave'
                }`
              }
            >
              <Icono nombre={t.icono} width={20} height={20} />
              {t.texto}
            </NavLink>
          ))}
        </nav>
      )}
      {/* El mapa ubica el suyo */}
      {pathname === '/vecino/reclamos' && <BotonWhatsapp sobreNavegacion />}
    </div>
  )
}

/** Encabezado de pantalla: barra azul en celular, título de página en desktop. */
export function EncabezadoVecino({
  rotulo,
  titulo,
}: {
  rotulo: string
  titulo: string
}) {
  return (
    <header className="sticky top-0 z-[1100] flex items-center gap-3 bg-gradient-to-r from-marca-700 to-marca-600 px-4 py-3.5 text-white md:static md:bg-none md:px-0 md:pb-6 md:pt-0 md:text-tinta">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-white/75 md:text-suave">{rotulo}</p>
        <h1 className="truncate text-base font-bold md:text-2xl">{titulo}</h1>
      </div>
    </header>
  )
}

/** Contenedor de pantallas de contenido del vecino: ancho completo en celular, tarjeta centrada en desktop. */
export function PaginaVecino({
  children,
  ancho = 'max-w-2xl',
  conWhatsapp,
}: {
  children: React.ReactNode
  ancho?: string
  /** Deja lugar abajo para el botón flotante. */
  conWhatsapp?: boolean
}) {
  return (
    <div className={`vecino md:mx-auto md:px-6 md:py-8 ${ancho} ${conWhatsapp ? siHayWhatsapp('pb-24 md:pb-24') : ''}`}>
      {children}
    </div>
  )
}

/** Pasos del reclamo y confirmación: pantalla completa en celular, tarjeta centrada en desktop. */
export function PantallaReclamo({ children, ref }: { children: ReactNode; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="vecino flex min-h-full flex-col md:block md:px-6 md:py-8">
      <div className="flex flex-1 flex-col md:mx-auto md:max-w-2xl md:rounded-2xl md:border md:border-borde md:bg-superficie md:shadow-suave">
        {children}
      </div>
    </div>
  )
}

export function TarjetaVecino({ children }: { children: React.ReactNode }) {
  return <div className="md:overflow-hidden md:rounded-2xl md:border md:border-borde md:bg-superficie md:shadow-suave">{children}</div>
}
