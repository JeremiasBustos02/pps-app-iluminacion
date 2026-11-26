import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icono, type NombreIcono } from '../components/Icono'
import { useAuth } from '../auth/sesion'

export interface ItemMenu {
  a: string
  texto: string
  icono: NombreIcono
}

interface Props {
  titulo: string
  menu: ItemMenu[]
  rotuloSesion: string
  detalleSesion: string
}

export function PanelLayout({ titulo, menu, rotuloSesion, detalleSesion }: Props) {
  const { usuario, salir } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuAbierto, setMenuAbierto] = useState(false)

  useEffect(() => {
    setMenuAbierto(false)
    window.scrollTo(0, 0)
  }, [pathname])

  const cerrarSesion = () => {
    salir()
    navigate('/login', { replace: true })
  }

  const marca = (
    <div>
      <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/60">Alumbrado público</p>
      <p className="mt-1 text-[15px] font-semibold">{titulo}</p>
      <p className="mt-0.5 font-mono text-[9px] text-white/50">Lobería, Buenos Aires</p>
    </div>
  )

  const navegacion = (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
      {menu.map((item) => (
        <NavLink
          key={item.a}
          to={item.a}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
              isActive ? 'bg-white/15 font-medium text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
            }`
          }
        >
          <Icono nombre={item.icono} width={16} height={16} />
          {item.texto}
        </NavLink>
      ))}
    </nav>
  )

  const sesion = (
    <div className="border-t border-white/10 px-5 py-4">
      <p className="font-mono text-[9px] text-white/60">{rotuloSesion}</p>
      <p className="mt-1 text-sm font-semibold">{usuario?.nombre}</p>
      <p className="font-mono text-[9px] text-white/50">{detalleSesion}</p>
      <button onClick={cerrarSesion} className="mt-3 flex items-center gap-2 text-xs text-white/70 hover:text-white">
        <Icono nombre="salir" width={14} height={14} />
        Cerrar sesión
      </button>
    </div>
  )

  return (
    <div className="min-h-full md:flex">
      {/* Desktop: barra lateral fija */}
      <aside className="hidden shrink-0 flex-col bg-marca-700 text-white md:sticky md:top-0 md:flex md:h-screen md:w-60">
        <div className="border-b border-white/10 px-5 py-5">{marca}</div>
        {navegacion}
        {sesion}
      </aside>

      {/* Mobile: barra superior + menú desplegable */}
      <header className="sticky top-0 z-[1100] flex items-center justify-between bg-marca-700 px-4 py-3 text-white md:hidden">
        {marca}
        <button
          onClick={() => setMenuAbierto(true)}
          className="rounded-lg p-2 hover:bg-white/10"
          aria-label="Abrir menú"
          aria-expanded={menuAbierto}
        >
          <Icono nombre="menu" width={22} height={22} />
        </button>
      </header>
      {menuAbierto && (
        <div className="fixed inset-0 z-[1200] md:hidden" onClick={() => setMenuAbierto(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <aside
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-marca-700 text-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-white/10 px-5 py-5">
              {marca}
              <button onClick={() => setMenuAbierto(false)} aria-label="Cerrar menú" className="text-white/70">
                <Icono nombre="cerrar" />
              </button>
            </div>
            {navegacion}
            {sesion}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 bg-[#f7f8fb]">
        <Outlet />
      </main>
    </div>
  )
}

export function EncabezadoPagina({
  titulo,
  subtitulo,
  children,
}: {
  titulo: string
  subtitulo?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-borde bg-white px-4 py-4 md:px-6">
      <div>
        <h1 className="text-[17px] font-semibold">{titulo}</h1>
        {subtitulo && <div className="mt-0.5 text-sm text-suave">{subtitulo}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}
