const LADO_MAXIMO = 1600
const CALIDAD = 0.82

/**
 * Achica la foto antes de subirla y la pasa a JPEG. Al redibujarla se aplica la orientación con la
 * que se sacó y se pierde el EXIF (incluida la ubicación).
 */
export async function comprimirFoto(archivo: Blob): Promise<Blob> {
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' })
  const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.width, imagen.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(imagen.width * escala)
  lienzo.height = Math.round(imagen.height * escala)
  const g = lienzo.getContext('2d')!
  g.fillStyle = '#fff' // JPEG no tiene transparencia
  g.fillRect(0, 0, lienzo.width, lienzo.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  imagen.close()
  return new Promise((resolver, rechazar) =>
    lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('No se pudo procesar la foto'))), 'image/jpeg', CALIDAD),
  )
}
