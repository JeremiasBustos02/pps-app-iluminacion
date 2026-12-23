import { useState, type FormEvent } from 'react'
import { mensajeDeError } from '../../api/client'
import { perfilApi } from '../../api/endpoints'
import { useAviso } from '../../components/avisoContexto'
import { CampoCelular, CasillasAvisos } from '../../components/CamposAvisos'
import { Cargando, MensajeError } from '../../components/Estados'
import type { PreferenciasAvisos } from '../../types/api'
import { avisosParaEnviar, type Avisos } from '../../utils/avisos'
import { useCarga } from '../../utils/useCarga'

/** Celular y avisos del vecino (RF-12): acá se da de alta o de baja de cada canal. */
export function AvisosPerfil() {
  const { datos, error, cargando, recargar } = useCarga(perfilApi.notificaciones)

  return (
    <section className="mt-4 rounded-xl border border-borde px-4 py-4" aria-labelledby="titulo-avisos">
      <h2 id="titulo-avisos" className="mb-3 text-sm font-semibold">Celular y avisos</h2>
      {cargando ? (
        <Cargando />
      ) : error || !datos ? (
        <MensajeError mensaje={error ?? 'No se pudieron cargar tus avisos.'} onReintentar={recargar} />
      ) : (
        <Formulario inicial={datos} />
      )}
    </section>
  )
}

function Formulario({ inicial }: { inicial: PreferenciasAvisos }) {
  const avisar = useAviso()
  const [avisos, setAvisos] = useState<Avisos>({ ...inicial, celular: inicial.celular ?? '' })
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const datos = avisosParaEnviar(avisos)

  const guardar = async (e: FormEvent) => {
    e.preventDefault()
    if (!datos) return
    setError(null)
    setGuardando(true)
    try {
      const guardado = await perfilApi.guardarNotificaciones(datos)
      setAvisos({ ...guardado, celular: guardado.celular ?? '' })
      avisar('Guardamos tus preferencias de avisos.')
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-4">
      <CampoCelular valor={avisos.celular} onCambio={(celular) => setAvisos((a) => ({ ...a, celular }))} />
      <CasillasAvisos avisos={avisos} onCambio={(cambio) => setAvisos((a) => ({ ...a, ...cambio }))} />
      {error && (
        <div role="alert">
          <MensajeError mensaje={error} />
        </div>
      )}
      <button type="submit" className="btn-primario w-full" disabled={guardando || !datos}>
        {guardando ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  )
}
