import type { ChangeEvent } from 'react'
import { Icono } from '../../components/Icono'
import { useUrlDeBlob } from '../../utils/useUrlDeBlob'

export const MAX_FOTOS = 3

export interface FotoElegida {
  clave: string
  blob: Blob
}

interface Props {
  fotos: FotoElegida[]
  preparando: boolean
  error: string | null
  deshabilitado: boolean
  /** Con un problema peligroso se recuerda no acercarse para sacar la foto. */
  peligro: boolean
  onAgregar: (archivos: File[]) => void
  onQuitar: (clave: string) => void
}

export function FotosNuevoReclamo({ fotos, preparando, error, deshabilitado, peligro, onAgregar, onQuitar }: Props) {
  const elegir = (e: ChangeEvent<HTMLInputElement>) => {
    const archivos = Array.from(e.target.files ?? [])
    e.target.value = '' // permite volver a elegir la misma foto después de quitarla
    if (archivos.length) onAgregar(archivos)
  }
  const lleno = fotos.length >= MAX_FOTOS

  return (
    <div role="group" aria-labelledby="titulo-fotos">
      <p className="etiqueta !mb-0.5" id="titulo-fotos">
        Fotos <span className="font-normal text-suave">(opcional, hasta {MAX_FOTOS})</span>
      </p>
      <p className="mb-2 text-xs text-suave">
        Que no aparezcan personas.{peligro && ' No te acerques para sacarla.'}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {fotos.map((f, i) => (
          <Miniatura key={f.clave} blob={f.blob} numero={i + 1} deshabilitado={deshabilitado} onQuitar={() => onQuitar(f.clave)} />
        ))}
        {!lleno && (
          <>
            {/* Dos controles: con uno solo, algunos Android no ofrecen la cámara */}
            <Selector texto="Sacar foto" deshabilitado={deshabilitado || preparando} capture="environment" onChange={elegir} />
            <Selector texto="Elegir de la galería" deshabilitado={deshabilitado || preparando} multiple onChange={elegir} />
          </>
        )}
        {preparando && <span role="status" className="text-xs text-suave">Preparando foto…</span>}
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-red-600">{error}</p>}
    </div>
  )
}

function Selector({
  texto,
  deshabilitado,
  ...input
}: { texto: string; deshabilitado: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={`btn-chico cursor-pointer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-marca-200 ${
        deshabilitado ? 'pointer-events-none opacity-40' : ''
      }`}
    >
      <Icono nombre={input.multiple ? 'mas' : 'camara'} width={14} height={14} />
      {texto}
      {/* Con estos tipos, iPhone entrega JPEG en lugar de HEIC */}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={deshabilitado} {...input} />
    </label>
  )
}

function Miniatura({
  blob,
  numero,
  deshabilitado,
  onQuitar,
}: {
  blob: Blob
  numero: number
  deshabilitado: boolean
  onQuitar: () => void
}) {
  const url = useUrlDeBlob(blob)
  return (
    <span className="relative">
      <img src={url} alt={`Foto ${numero} a enviar`} className="size-14 rounded-lg border border-borde object-cover" />
      <button
        type="button"
        onClick={onQuitar}
        disabled={deshabilitado}
        aria-label={`Quitar foto ${numero}`}
        className="absolute -right-1.5 -top-1.5 flex size-6 items-center justify-center rounded-full border border-borde bg-superficie text-tinta shadow-suave"
      >
        <Icono nombre="cerrar" width={12} height={12} />
      </button>
    </span>
  )
}
