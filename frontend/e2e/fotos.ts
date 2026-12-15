import type { Page } from '@playwright/test'

/** JPEG generado en el navegador, para no versionar imágenes de prueba. */
export async function fotoDePrueba(page: Page, ancho = 320, alto = 240) {
  const base64 = await page.evaluate(
    ([w, h]) => {
      const lienzo = document.createElement('canvas')
      lienzo.width = w
      lienzo.height = h
      const g = lienzo.getContext('2d')!
      g.fillStyle = '#1d44c7'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#facc15'
      g.fillRect(0, 0, w / 2, h / 2)
      return lienzo.toDataURL('image/jpeg', 0.9).split(',')[1]
    },
    [ancho, alto] as const,
  )
  return Buffer.from(base64, 'base64')
}

export const archivoJpg = (buffer: Buffer, name = 'IMG_0001.jpg') => ({ name, mimeType: 'image/jpeg', buffer })

/**
 * Agrega a un JPEG un bloque EXIF como el de un celular en vertical: orientación 6 (girar 90°)
 * y un texto reconocible para comprobar que no llegue al servidor.
 */
export function conExifVertical(jpg: Buffer, marca: string) {
  const tiff = Buffer.from([
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // cabecera TIFF big-endian
    0x00, 0x01, // una entrada
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, // Orientation = 6
    0x00, 0x00, 0x00, 0x00,
  ])
  const cuerpo = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff, Buffer.from(marca, 'latin1')])
  const cabecera = Buffer.from([0xff, 0xe1, (cuerpo.length + 2) >> 8, (cuerpo.length + 2) & 0xff])
  return Buffer.concat([jpg.subarray(0, 2), cabecera, cuerpo, jpg.subarray(2)])
}

/** Ancho y alto declarados por un JPEG. */
export function medidasJpg(jpg: Buffer) {
  let i = 2
  while (i < jpg.length) {
    const marcador = jpg[i + 1]
    if (marcador >= 0xc0 && marcador <= 0xc3) {
      return { ancho: jpg.readUInt16BE(i + 7), alto: jpg.readUInt16BE(i + 5) }
    }
    i += 2 + jpg.readUInt16BE(i + 2)
  }
  throw new Error('No es un JPEG')
}
