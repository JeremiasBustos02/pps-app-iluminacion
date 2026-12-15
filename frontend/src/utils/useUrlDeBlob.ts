import { useEffect, useState } from 'react'

/** URL temporal para mostrar un archivo en memoria en un <img>; se libera al dejar de usarse. */
export function useUrlDeBlob(blob: Blob | null): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const nueva = URL.createObjectURL(blob)
    setUrl(nueva)
    return () => URL.revokeObjectURL(nueva)
  }, [blob])
  return url
}
