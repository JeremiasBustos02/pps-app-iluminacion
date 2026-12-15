import { useState } from 'react'
import { fotosApi } from '../../api/endpoints'
import { MensajeError } from '../../components/Estados'
import { Modal } from '../../components/Modal'
import { useCarga } from '../../utils/useCarga'
import { useUrlDeBlob } from '../../utils/useUrlDeBlob'

/** Miniaturas de las fotos que adjuntó el vecino. Si no hay, no muestra nada. */
export function FotosReclamo({ reclamoId }: { reclamoId: number }) {
  const { datos: fotos, error, recargar } = useCarga(() => fotosApi.listar(reclamoId), [reclamoId])

  if (error)
    return (
      <div className="mt-4">
        <MensajeError mensaje={`No se pudieron cargar las fotos. ${error}`} onReintentar={recargar} />
      </div>
    )
  if (!fotos?.length) return null

  return (
    <div className="mt-4">
      <p className="rotulo mb-2">Fotos del vecino</p>
      <ul className="flex flex-wrap gap-2">
        {fotos.map((f, i) => (
          <li key={f.id}>
            <Foto reclamoId={reclamoId} fotoId={f.id} numero={i + 1} />
          </li>
        ))}
      </ul>
    </div>
  )
}

// El <img> no puede enviar el token: la foto se pide con la sesión y se muestra desde memoria
function Foto({ reclamoId, fotoId, numero }: { reclamoId: number; fotoId: number; numero: number }) {
  const { datos: blob, error, recargar } = useCarga(() => fotosApi.descargar(reclamoId, fotoId), [reclamoId, fotoId])
  const url = useUrlDeBlob(blob)
  const [ampliada, setAmpliada] = useState(false)

  if (error)
    return (
      <button type="button" className="btn-chico size-20" onClick={recargar}>
        Reintentar
      </button>
    )
  if (!url) return <span className="block size-20 animate-pulse rounded-lg bg-fondo" />

  return (
    <>
      <button type="button" onClick={() => setAmpliada(true)} aria-label={`Ampliar foto ${numero}`} className="block">
        <img src={url} alt={`Foto ${numero} del reclamo`} className="size-20 rounded-lg border border-borde object-cover" />
      </button>
      <Modal titulo={`Foto ${numero}`} abierto={ampliada} onCerrar={() => setAmpliada(false)}>
        <img src={url} alt={`Foto ${numero} ampliada`} className="mx-auto max-h-[70dvh] w-auto rounded-lg" />
      </Modal>
    </>
  )
}
