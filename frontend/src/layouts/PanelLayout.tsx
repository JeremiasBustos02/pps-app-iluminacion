import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icono, type NombreIcono } from '../components/Icono'
import { BotonTema } from '../components/BotonTema'
import { Marca, NOMBRE_SISTEMA } from '../components/Marca'
import { useAuth } from '../auth/sesion'
import { iniciales } from '../utils/format'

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

  useEffect(() => {
    if (!menuAbierto) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuAbierto(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuAbierto])

  // La pestaña lleva el nombre para vecinos; en los paneles internos sigue siendo SIGAPM
  useEffect(() => {
    const previo = document.title
    document.title = `${NOMBRE_SISTEMA} · ${titulo}`
    return () => {
      document.title = previo
    }
  }, [titulo])

  const cerrarSesion = () => {
    salir()
    navigate('/login', { replace: true })
  }

  const navegacion = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3 py-4" aria-label="Secciones">
      <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/55">{titulo}</p>
      {menu.map((item) => (
        <NavLink
          key={item.a}
          to={item.a}
          className={({ isActive }) =>
            `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
              isActive
                ? 'bg-white/15 font-semibold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.12)]'
                : 'font-medium text-white/75 hover:bg-white/10 hover:text-white'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Icono
                nombre={item.icono}
                width={18}
                height={18}
                className={isActive ? 'text-white' : 'text-white/60 group-hover:text-white'}
              />
              {item.texto}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )

  const sesion = (
    <>
      <div className="px-3">
        <BotonTema sobreColor conTexto className="w-full rounded-xl px-3 py-2.5" />
      </div>
      <div className="m-3 mt-1 flex items-center gap-2 rounded-2xl bg-white/10 p-3 text-white ring-1 ring-white/10">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-xs font-bold text-white"
          aria-hidden="true"
        >
          {iniciales(usuario?.nombre)}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold" title={`${rotuloSesion} ${usuario?.nombre ?? ''}`}>
            {usuario?.nombre}
          </p>
          <p className="truncate text-xs text-white/65">{detalleSesion}</p>
        </div>
        <button
          onClick={cerrarSesion}
          className="rounded-lg p-2 text-white/75 transition hover:bg-white/10 hover:text-white"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <Icono nombre="salir" width={18} height={18} />
        </button>
      </div>
    </>
  )

  return (
    <div className="min-h-full md:flex">
      {/* Desktop: barra lateral fija */}
      <aside className="barra-marca hidden shrink-0 flex-col md:sticky md:top-0 md:flex md:h-screen md:w-64">
        <div className="px-5 pb-2 pt-5">
          <Marca />
        </div>
        {navegacion}
        {sesion}
      </aside>

      {/* Mobile: barra superior + menú desplegable */}
      <header className="barra-marca-horizontal sticky top-0 z-[1100] flex items-center justify-between px-4 py-3 text-white md:hidden">
        <Marca tamano={36} subtitulo={titulo} />
        <button
          onClick={() => setMenuAbierto(true)}
          className="rounded-xl p-2 text-white/85 ring-1 ring-white/20 hover:bg-white/10"
          aria-label="Abrir menú"
          aria-expanded={menuAbierto}
        >
          <Icono nombre="menu" width={20} height={20} />
        </button>
      </header>
      {menuAbierto && (
        <div className="fixed inset-0 z-[1200] md:hidden" onClick={() => setMenuAbierto(false)}>
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
          <aside
            className="barra-marca absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col shadow-elevada"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 pb-2 pt-5">
              <Marca />
              <button
                onClick={() => setMenuAbierto(false)}
                aria-label="Cerrar menú"
                className="rounded-lg p-1.5 text-white/75 hover:bg-white/10"
              >
                <Icono nombre="cerrar" />
              </button>
            </div>
            {navegacion}
            {sesion}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1">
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
    <header className="flex flex-wrap items-center justify-between gap-4 px-4 pb-1 pt-6 md:px-6 md:pt-8">
      <div className="min-w-0">
        <h1 className="text-xl font-bold md:text-2xl">{titulo}</h1>
        {subtitulo && <div className="mt-1 text-sm text-suave">{subtitulo}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  )
}
