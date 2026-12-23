import { useNavigate } from 'react-router-dom'
import { ROL_TEXTO, useAuth } from '../../auth/sesion'
import { BotonTema } from '../../components/BotonTema'
import { Icono } from '../../components/Icono'
import { NOMBRE_VECINO } from '../../components/Marca'
import { EncabezadoVecino, PaginaVecino, TarjetaVecino } from '../../layouts/VecinoLayout'
import { AvisosPerfil } from './AvisosPerfil'

export default function Perfil() {
  const { usuario, salir } = useAuth()
  const navigate = useNavigate()
  if (!usuario) return null

  return (
    <PaginaVecino ancho="max-w-lg">
      <EncabezadoVecino rotulo={NOMBRE_VECINO} titulo="Perfil" />
      <TarjetaVecino>
      <div className="px-4 py-6 md:px-6">
        <div className="flex items-center gap-4">
          <div className="flex size-14 items-center justify-center rounded-full bg-marca-100 text-marca-700">
            <Icono nombre="usuario" width={26} height={26} />
          </div>
          <div>
            <p className="text-base font-semibold">{usuario.nombre}</p>
            <p className="font-mono text-xs text-suave">DNI {usuario.dni} · {ROL_TEXTO[usuario.rol]}</p>
          </div>
        </div>
        <div className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-borde px-4 py-3">
          <div>
            <p className="text-sm font-semibold">Apariencia</p>
            <p className="text-xs text-suave">Elegí entre tema claro u oscuro.</p>
          </div>
          <BotonTema conTexto className="min-h-12 shrink-0 whitespace-nowrap" />
        </div>
        <AvisosPerfil />
        <button
          className="btn-secundario mt-4 w-full"
          onClick={() => {
            salir()
            navigate('/login', { replace: true })
          }}
        >
          <Icono nombre="salir" width={16} height={16} />
          Cerrar sesión
        </button>
      </div>
      </TarjetaVecino>
    </PaginaVecino>
  )
}
