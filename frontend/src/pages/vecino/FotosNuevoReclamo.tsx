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
      <p className="text-lg font-bold" id="titulo-fotos">
        Fotos <span className="text-base font-normal text-suave">(opcional, hasta {MAX_FOTOS})</span>
      </p>
      <p className="text-suave">
        Que no aparezcan personas.{peligro && ' No te acerques para sacarla.'}
      </p>

      {fotos.length > 0 && (
        <div className="mt-3 flex gap-3">
          {fotos.map((f, i) => (
            <Miniatura key={f.clave} blob={f.blob} numero={i + 1} deshabilitado={deshabilitado} onQuitar={() => onQuitar(f.clave)} />
          ))}
        </div>
      )}
      {!lleno && (
        <div className="mt-2.5 grid gap-0.5 md:grid-cols-2 md:gap-2">
          {/* Dos controles: con uno solo, algunos Android no ofrecen la cámara */}
          <Selector texto="Sacar foto" deshabilitado={deshabilitado || preparando} capture="environment" onChange={elegir} />
          <Selector texto="Elegir de la galería" deshabilitado={deshabilitado || preparando} multiple onChange={elegir} />
        </div>
      )}
      {preparando && <p role="status" className="mt-1.5 text-suave">Preparando foto…</p>}
      {error && <p role="alert" className="mt-1.5 text-red-600">{error}</p>}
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
      className={`${input.multiple ? 'btn-texto' : 'btn-secundario'} cursor-pointer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-marca-200 ${
        deshabilitado ? 'pointer-events-none opacity-40' : ''
      }`}
    >
      {!input.multiple && <Icono nombre="camara" width={24} height={24} />}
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
      <img src={url} alt={`Foto ${numero} a enviar`} className="size-23 rounded-xl border border-borde object-cover" />
      <button
        type="button"
        onClick={onQuitar}
        disabled={deshabilitado}
        aria-label={`Quitar foto ${numero}`}
        className="absolute -right-2.5 -top-2.5 flex size-12 items-center justify-center rounded-full"
      >
        {/* Se ve chico para no tapar la foto, pero se toca en 48 px */}
        <span className="flex size-7.5 items-center justify-center rounded-full border border-borde bg-superficie text-tinta shadow-suave">
          <Icono nombre="cerrar" width={16} height={16} />
        </span>
      </button>
    </span>
  )
}
