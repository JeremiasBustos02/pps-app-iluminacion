import { useCallback, useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { conservarDestino, type EstadoAcceso } from '../auth/sesion'
import { BotonTema } from '../components/BotonTema'
import { BotonWhatsapp } from '../components/BotonWhatsapp'
import { Icono, type NombreIcono } from '../components/Icono'
import { Isotipo, NOMBRE_VECINO } from '../components/Marca'
import { siHayWhatsapp } from '../utils/whatsappConfig'

const PASOS: { icono: NombreIcono; titulo: string; texto: string }[] = [
  {
    icono: 'usuario',
    titulo: 'Creá tu cuenta',
    texto: 'Registrate con tu DNI y tu email. Es gratis y lo hacés una sola vez.',
  },
  {
    icono: 'pin',
    titulo: 'Ubicá la luminaria',
    texto: 'Buscala en el mapa de tu barrio o por su número, y tocala.',
  },
  {
    icono: 'portapapeles',
    titulo: 'Contanos qué pasa',
    texto: 'Elegí el problema (apagada, parpadea, poste dañado…) y enviá el reclamo.',
  },
  {
    icono: 'reloj',
    titulo: 'Seguí tu reclamo',
    texto: 'Recibís un número de seguimiento y el tiempo estimado hasta que se repare.',
  },
]

const CONSULTA_MOVIL = '(max-width: 639px)'

function useEsMovil() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(CONSULTA_MOVIL)
      mq.addEventListener('change', cb)
      return () => mq.removeEventListener('change', cb)
    },
    () => window.matchMedia(CONSULTA_MOVIL).matches,
  )
}

/** Franja con los colores del isotipo municipal. */
function FranjaInstitucional() {
  return (
    <div className="flex h-1" aria-hidden="true">
      <span className="flex-1 bg-[#6cbd45]" />
      <span className="flex-1 bg-[#e53b3b]" />
      <span className="flex-1 bg-[#2f9fd8]" />
      <span className="flex-1 bg-[#f6b417]" />
    </div>
  )
}

/** Patrón estático y sutil: cuadrícula de calles en diagonal con luminarias en las esquinas. */
function PatronCalles() {
  const id = useId()
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
      <defs>
        <pattern id={id} width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
          <path d="M0 0H56M0 0V56" stroke="white" strokeOpacity="0.09" strokeWidth="1" fill="none" />
          <circle cx="0" cy="0" r="1.8" fill="#fde68a" fillOpacity="0.55" />
        </pattern>
        <linearGradient id={`${id}-fade`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="white" stopOpacity="0.35" />
          <stop offset="0.6" stopColor="white" stopOpacity="1" />
        </linearGradient>
        <mask id={`${id}-mask`}>
          <rect width="100%" height="100%" fill={`url(#${id}-fade)`} />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} mask={`url(#${id}-mask)`} />
    </svg>
  )
}

export function AccesoLayout({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: ReactNode }) {
  const location = useLocation()
  const [params] = useSearchParams()
  const enRegistro = location.pathname.endsWith('/registro')
  const enRecuperacion = /\/(recuperar|restablecer)$/.test(location.pathname)
  const estado = location.state as EstadoAcceso | null
  const recienRegistrado = !!estado?.registrado
  // En el celular el inicio muestra botones; el formulario se abre aparte (?formulario).
  // En tablet y escritorio el formulario siempre está visible.
  const vistaFormulario = enRegistro || enRecuperacion || recienRegistrado || params.has('formulario')
  const esMovil = useEsMovil()
  // En el celular el formulario se abre como ventana sobre el inicio desenfocado. El registro ocupa toda la
  // pantalla: es largo, y un toque afuera borraría lo cargado
  const modalMovil = esMovil && vistaFormulario
  const navigate = useNavigate()
  const tarjeta = useRef<HTMLDivElement>(null)

  // Quien vino del mapa vuelve al mapa, con la luz que había elegido
  const cerrarVentana = useCallback(() => {
    if (estado?.luz !== undefined) navigate('/', { replace: true, state: { luz: estado.luz } })
    else navigate('/login', { state: conservarDestino(estado) })
  }, [estado, navigate])

  useEffect(() => {
    if (!modalMovil) return
    const cerrar = (e: KeyboardEvent) => e.key === 'Escape' && !enRegistro && cerrarVentana()
    window.addEventListener('keydown', cerrar)
    const desborde = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    tarjeta.current?.querySelector<HTMLElement>('input')?.focus()
    return () => {
      window.removeEventListener('keydown', cerrar)
      document.body.style.overflow = desborde
    }
  }, [modalMovil, enRegistro, cerrarVentana])

  return (
    <div className="flex min-h-full flex-col bg-fondo">
      {/* Encabezado institucional: mismo fondo que el pie, con la franja de colores como borde inferior */}
      <header className="barra-institucional text-tinta">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link
            to="/login"
            className="group flex items-center gap-3.5 rounded-xl"
            aria-label={`${NOMBRE_VECINO}, Municipalidad de Lobería: ir al inicio`}
            title="Ir al inicio"
          >
            <Isotipo tamano={38} sinPlaca />
            <p className="text-base font-bold">Municipalidad de Lobería</p>
          </Link>
          <BotonTema />
        </div>
        <FranjaInstitucional />
      </header>

      <div className="barra-marca-horizontal relative text-white">
        <PatronCalles />
        {/* La banda se funde con el fondo de la página: sin corte entre secciones */}
        <div className="fundido-fondo pointer-events-none absolute inset-0" aria-hidden="true" />

        {/* Banda principal con el nombre del sistema y el formulario */}
        <section className="relative">
          <div className="relative mx-auto grid w-full max-w-6xl items-start gap-8 px-5 max-sm:flex max-sm:min-h-[calc(100svh-74px-200px)] max-sm:flex-col max-sm:items-stretch max-sm:justify-center max-sm:pb-28 max-sm:pt-8 sm:px-8 sm:pb-28 sm:pt-10 lg:grid-cols-[1fr_420px] lg:gap-16 lg:pb-44 lg:pt-14">
            <div className="text-center lg:pt-12 lg:text-left">
              <p className="hidden items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/85 ring-1 ring-white/15 sm:inline-flex">
                <Icono nombre="foco" width={14} height={14} className="text-amber-300" strokeWidth={2} />
                Sistema municipal
              </p>
              <h2 className="text-balance text-[2.6rem] font-extrabold leading-none sm:mt-5 sm:text-5xl">{NOMBRE_VECINO}</h2>
              <p className="mx-auto mt-3 max-w-[18rem] text-[15px] font-medium leading-snug text-white/85 sm:max-w-lg sm:text-xl sm:font-semibold sm:text-white/90 lg:mx-0">Avisá cuando una luz de la calle no anda y seguí el reclamo.</p>
              <p className="mt-4 hidden max-w-lg sm:mx-auto lg:mx-0 text-sm leading-relaxed text-white/75 sm:block sm:text-[15px]">
                Plataforma de la Municipalidad de Lobería para recibir reclamos, planificar reparaciones y controlar el
                servicio de alumbrado público en todo el partido.
              </p>

              {/* Inicio en celular: acciones principales en lugar del formulario */}
              <div className="mx-auto mt-9 flex max-w-xs flex-col gap-3.5 sm:hidden">
                <Link
                  to="/login?formulario"
                  state={conservarDestino(estado)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3.5 text-[15px] font-bold text-[#1d44c7] shadow-[0_8px_20px_-6px_rgb(0_0_0/0.35)] transition active:scale-[0.98]"
                >
                  Ingresar
                  <Icono nombre="flechaDer" width={16} height={16} />
                </Link>
                <Link
                  to="/registro"
                  state={conservarDestino(estado)}
                  className="inline-flex items-center justify-center rounded-xl px-5 py-3 text-[15px] font-semibold text-white ring-1 ring-inset ring-white/40 transition hover:bg-white/10 active:scale-[0.98]"
                >
                  Crear mi cuenta
                </Link>
              </div>
            </div>

            <div
              className={
                modalMovil
                  ? `fixed inset-0 z-[1300] flex items-center justify-center ${enRegistro ? '' : 'p-4'}`
                  : 'max-sm:hidden sm:mx-auto sm:w-full sm:max-w-md lg:max-w-none'
              }
            >
              {modalMovil && !enRegistro && (
                <button
                  type="button"
                  className="aparecer-fondo absolute inset-0 cursor-default bg-[rgb(8_14_36/0.5)] backdrop-blur-md"
                  onClick={cerrarVentana}
                  aria-label="Cerrar"
                  tabIndex={-1}
                />
              )}
              <div
                ref={tarjeta}
                role={modalMovil ? 'dialog' : undefined}
                aria-modal={modalMovil || undefined}
                aria-labelledby={modalMovil ? 'titulo-acceso' : undefined}
                className={`relative w-full bg-superficie p-6 text-tinta shadow-elevada ring-1 ring-black/5 sm:p-8 ${
                  !modalMovil
                    ? 'rounded-2xl'
                    : enRegistro
                      ? 'h-full overflow-y-auto'
                      : 'subir-tarjeta max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto rounded-2xl'
                }`}
              >
                {modalMovil && (
                  <button
                    type="button"
                    onClick={cerrarVentana}
                    className="absolute right-3 top-3 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-tinta"
                    aria-label="Cerrar"
                  >
                    <Icono nombre="cerrar" width={18} height={18} />
                  </button>
                )}
                <h1 id="titulo-acceso" className="text-xl font-bold">{titulo}</h1>
                <p className="mt-1 text-sm text-suave">{subtitulo}</p>
                <div className="mt-6">{children}</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Guía para vecinos */}
      <main
        id="guia"
        className="relative mx-auto w-full max-w-6xl flex-1 scroll-mt-4 px-5 pb-14 pt-2 sm:px-8 lg:pb-16"
      >
        <div className="mx-auto max-w-2xl text-center">
          <h3 className="text-xl font-extrabold leading-tight sm:text-3xl">¿Cómo gestionar tu reclamo?</h3>
          <p className="mt-2 text-sm text-suave sm:mt-3 sm:text-[15px]">
            Si una luminaria de tu calle no funciona, avisanos en cuatro pasos. Te mantenemos al tanto hasta que quede
            reparada.
          </p>
        </div>

        <ol className="mt-8 grid gap-4 sm:mt-10 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map((p, i) => (
            <li
              key={p.titulo}
              className="relative flex items-start gap-4 rounded-2xl border border-borde bg-superficie p-4 shadow-suave sm:flex-col sm:items-center sm:gap-0 sm:px-5 sm:pb-6 sm:pt-8 sm:text-center"
            >
              <span
                className="absolute -left-2 -top-2 z-10 flex size-6 items-center justify-center rounded-full bg-marca-600 text-[11px] font-bold text-white ring-4 ring-[var(--color-fondo)] sm:-top-3.5 sm:left-1/2 sm:size-7 sm:-translate-x-1/2 sm:text-xs"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-marca-50 text-marca-700">
                <Icono nombre={p.icono} width={22} height={22} />
              </span>
              <div className="min-w-0 sm:mt-4">
                <p className="text-[15px] font-bold">
                  <span className="sr-only">Paso {i + 1}: </span>
                  {p.titulo}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-suave sm:mt-1.5">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8 flex flex-col items-center gap-3 text-center sm:mt-10">
          {!enRegistro && (
            <Link
              to="/registro"
              state={conservarDestino(estado)}
              className="btn-primario w-full px-6 py-3 sm:w-auto"
            >
              Crear mi cuenta
              <Icono nombre="flechaDer" width={16} height={16} />
            </Link>
          )}
        </div>
      </main>

      <footer className="barra-institucional text-tinta">
        <FranjaInstitucional />
        <div
          className={`mx-auto flex w-full max-w-6xl flex-col gap-5 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-8 ${siHayWhatsapp('pr-20 sm:max-xl:pr-24')}`}
        >
          <div className="flex items-center gap-3">
            <Isotipo tamano={36} sinPlaca />
            <div className="leading-tight">
              <p className="text-sm font-bold">Municipalidad de Lobería</p>
              <p className="text-xs text-suave">Provincia de Buenos Aires</p>
            </div>
          </div>
          <div className="text-xs text-suave sm:text-right">
            <p className="font-semibold text-tinta">{NOMBRE_VECINO}</p>
            <a
              href="https://www.loberia.gov.ar/"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 font-semibold text-marca-700 underline-offset-2 hover:underline"
            >
              loberia.gov.ar
              <Icono nombre="flechaDer" width={12} height={12} />
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </div>
        </div>
      </footer>
      <BotonWhatsapp />
    </div>
  )
}
