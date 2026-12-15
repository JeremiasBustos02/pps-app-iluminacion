import { useState, type FormEvent } from 'react'
import { mensajeDeError } from '../api/client'
import { luminariasApi } from '../api/endpoints'
import type { Luminaria, LuminariaAlta, Zona } from '../types/api'
import { MensajeError } from './Estados'
import { Modal } from './Modal'

interface Props {
  /** Posición elegida en el mapa; null mantiene el diálogo cerrado. */
  punto: [number, number] | null
  zonas: Zona[]
  onCerrar: () => void
  onCreada: (luminaria: Luminaria) => void
}

const TIPOS: LuminariaAlta['tipo'][] = ['LED', 'Halógeno']

/** Alta de un punto de luz (RF-06): formulario, resumen para confirmar y guardado con los errores del servidor. */
export function AltaLuminaria({ punto, zonas, onCerrar, onCreada }: Props) {
  return (
    <Modal titulo="Nueva luminaria" abierto={!!punto} onCerrar={onCerrar}>
      {punto && <Formulario key={punto.join(',')} punto={punto} zonas={zonas} onCerrar={onCerrar} onCreada={onCreada} />}
    </Modal>
  )
}

function Formulario({ punto, zonas, onCerrar, onCreada }: Omit<Props, 'punto'> & { punto: [number, number] }) {
  const [zonaId, setZonaId] = useState('')
  const [tipo, setTipo] = useState<LuminariaAlta['tipo']>('LED')
  const [potencia, setPotencia] = useState('')
  const [columna, setColumna] = useState('')
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const zona = zonas.find((z) => String(z.id) === zonaId)
  const [latitud, longitud] = punto

  async function guardar() {
    setEnviando(true)
    setError(null)
    try {
      const creada = await luminariasApi.crear({
        latitud,
        longitud,
        tipo,
        zonaId: Number(zonaId),
        potencia: potencia.trim() || undefined,
        columna: columna.trim() || undefined,
      })
      onCreada(creada)
    } catch (err) {
      setError(mensajeDeError(err))
    } finally {
      setEnviando(false)
    }
  }

  function revisar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setConfirmando(true)
  }

  if (confirmando) {
    const filas: [string, string][] = [
      ['Posición', `${latitud.toFixed(6)}, ${longitud.toFixed(6)}`],
      ['Zona', zona?.nombre ?? '—'],
      ['Tecnología', tipo],
      ['Potencia', potencia.trim() || '—'],
      ['Instalación', columna.trim() || '—'],
    ]
    return (
      <div className="space-y-4">
        <p className="text-sm text-suave">¿Confirmás el alta de esta luminaria? Va a aparecer de inmediato en el mapa.</p>
        <dl className="space-y-2 rounded-xl bg-fondo p-4 text-sm" data-testid="resumen-alta">
          {filas.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-suave">{k}</dt>
              <dd className="font-medium">{v}</dd>
            </div>
          ))}
        </dl>
        {error && <MensajeError mensaje={error} />}
        <div className="flex justify-end gap-2">
          <button className="btn-secundario" onClick={() => setConfirmando(false)} disabled={enviando}>
            Volver
          </button>
          <button className="btn-primario" onClick={guardar} disabled={enviando}>
            {enviando ? 'Guardando…' : 'Confirmar y guardar'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={revisar} className="space-y-4">
      <p className="text-xs text-suave tabular-nums">
        Posición elegida: {latitud.toFixed(6)}, {longitud.toFixed(6)}
      </p>
      <div>
        <label className="etiqueta" htmlFor="alta-zona">Zona</label>
        <select id="alta-zona" className="campo" required value={zonaId} onChange={(e) => setZonaId(e.target.value)}>
          <option value="">Elegí una zona…</option>
          {zonas.map((z) => (
            <option key={z.id} value={z.id}>{z.nombre}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="etiqueta" htmlFor="alta-tipo">Tecnología</label>
        <select id="alta-tipo" className="campo" value={tipo} onChange={(e) => setTipo(e.target.value as LuminariaAlta['tipo'])}>
          {TIPOS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="etiqueta" htmlFor="alta-potencia">Potencia (opcional)</label>
          <input id="alta-potencia" className="campo" placeholder="Ej.: 70W" value={potencia} onChange={(e) => setPotencia(e.target.value)} />
        </div>
        <div>
          <label className="etiqueta" htmlFor="alta-columna">Instalación (opcional)</label>
          <input id="alta-columna" className="campo" placeholder="Ej.: Columna" value={columna} onChange={(e) => setColumna(e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn-secundario" onClick={onCerrar}>Cancelar</button>
        <button className="btn-primario" disabled={!zonaId}>Revisar</button>
      </div>
    </form>
  )
}
