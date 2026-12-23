import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { AvisoProvider } from './components/Aviso'
import { RequireRole } from './auth/RequireRole'
import { INICIO_POR_ROL, ROL_TEXTO, useAuth } from './auth/sesion'
import { PanelLayout, type ItemMenu } from './layouts/PanelLayout'
import { VecinoLayout } from './layouts/VecinoLayout'
import { Cargando } from './components/Estados'
import Login from './pages/Login'
import RecuperarPassword from './pages/RecuperarPassword'
import Registro from './pages/Registro'
import RestablecerPassword from './pages/RestablecerPassword'
const Cuadrillas = lazy(() => import('./pages/admin/Cuadrillas'))
const MapaPublico = lazy(() => import('./pages/MapaPublico'))
const Dashboard = lazy(() => import('./pages/admin/Dashboard'))
const MapaGestion = lazy(() => import('./pages/admin/MapaGestion'))
const HojasRuta = lazy(() => import('./pages/admin/HojasRuta'))
const DetalleHojaRuta = lazy(() => import('./pages/admin/DetalleHojaRuta'))
const NuevaHojaRuta = lazy(() => import('./pages/admin/NuevaHojaRuta'))
const Reclamos = lazy(() => import('./pages/admin/Reclamos'))
const DetalleReclamoAdmin = lazy(() => import('./pages/admin/DetalleReclamoAdmin'))
const Stock = lazy(() => import('./pages/admin/Stock'))
const Usuarios = lazy(() => import('./pages/admin/Usuarios'))
const DetalleReclamo = lazy(() => import('./pages/tecnico/DetalleReclamo'))
const HojaDeRuta = lazy(() => import('./pages/tecnico/HojaDeRuta'))
const Confirmacion = lazy(() => import('./pages/vecino/Confirmacion'))
const MapaVecino = lazy(() => import('./pages/vecino/MapaVecino'))
const MisReclamos = lazy(() => import('./pages/vecino/MisReclamos'))
const NuevoReclamo = lazy(() => import('./pages/vecino/NuevoReclamo'))
const Perfil = lazy(() => import('./pages/vecino/Perfil'))

const MENU_TECNICO: ItemMenu[] = [{ a: '/tecnico/hoja-de-ruta', texto: 'Hoja de ruta', icono: 'ruta' }]

const MENU_ADMIN: ItemMenu[] = [
  { a: '/admin/mapa', texto: 'Mapa de gestión', icono: 'pin' },
  { a: '/admin/reclamos', texto: 'Reclamos', icono: 'portapapeles' },
  { a: '/admin/hojas-de-ruta', texto: 'Hojas de ruta', icono: 'ruta' },
  { a: '/admin/stock', texto: 'Stock de materiales', icono: 'caja' },
  { a: '/admin/dashboard', texto: 'Dashboard', icono: 'grafico' },
  { a: '/admin/usuarios', texto: 'Usuarios', icono: 'usuario' },
  { a: '/admin/cuadrillas', texto: 'Cuadrillas', icono: 'usuario' },
]

// "/": sin sesión es el mapa público; con sesión, el inicio de cada rol
function Inicio() {
  const { usuario } = useAuth()
  const { state } = useLocation() // la luz elegida, si se vuelve con "Atrás" después de ingresar
  return usuario ? <Navigate to={INICIO_POR_ROL[usuario.rol]} replace state={state} /> : <MapaPublico />
}

export default function App() {
  return (
    <AuthProvider>
      <AvisoProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <Suspense fallback={<Cargando />}>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/login" element={<Login />} />
          <Route path="/registro" element={<Registro />} />
          <Route path="/recuperar" element={<RecuperarPassword />} />
          <Route path="/restablecer" element={<RestablecerPassword />} />

          <Route element={<RequireRole rol="VECINO" />}>
            <Route path="/vecino" element={<VecinoLayout />}>
              <Route index element={<Navigate to="mapa" replace />} />
              <Route path="mapa" element={<MapaVecino />} />
              <Route path="reclamo/nuevo/:luminariaId" element={<NuevoReclamo />} />
              <Route path="reclamo/confirmacion" element={<Confirmacion />} />
              <Route path="reclamos" element={<MisReclamos />} />
              <Route path="perfil" element={<Perfil />} />
            </Route>
          </Route>

          <Route element={<RequireRole rol="TECNICO" />}>
            <Route
              path="/tecnico"
              element={
                <PanelLayout
                  titulo="Panel Técnico"
                  menu={MENU_TECNICO}
                  rotuloSesion="Operario:"
                  detalleSesion={ROL_TEXTO.TECNICO}
                />
              }
            >
              <Route index element={<Navigate to="hoja-de-ruta" replace />} />
              <Route path="hoja-de-ruta" element={<HojaDeRuta />} />
              <Route path="reclamo/:id" element={<DetalleReclamo />} />
            </Route>
          </Route>

          <Route element={<RequireRole rol="ADMINISTRADOR" />}>
            <Route
              path="/admin"
              element={
                <PanelLayout
                  titulo="Panel Administrativo"
                  menu={MENU_ADMIN}
                  rotuloSesion="Sesión activa:"
                  detalleSesion={ROL_TEXTO.ADMINISTRADOR}
                />
              }
            >
              <Route index element={<Navigate to="mapa" replace />} />
              <Route path="mapa" element={<MapaGestion />} />
              <Route path="reclamos" element={<Reclamos />} />
              <Route path="reclamos/:id" element={<DetalleReclamoAdmin />} />
              <Route path="hojas-de-ruta" element={<HojasRuta />} />
              <Route path="hojas-de-ruta/nueva" element={<NuevaHojaRuta />} />
              <Route path="hojas-de-ruta/:id" element={<DetalleHojaRuta />} />
              <Route path="stock" element={<Stock />} />
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="usuarios" element={<Usuarios />} />
              <Route path="cuadrillas" element={<Cuadrillas />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
      </AvisoProvider>
    </AuthProvider>
  )
}
