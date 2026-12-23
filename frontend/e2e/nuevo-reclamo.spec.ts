import { expect, test, type Page } from '@playwright/test'
import { archivoJpg, conExifVertical, fotoDePrueba, medidasJpg } from './fotos'
import { Api, entrarCon, luminariaAlAzar } from './utils'

const tarjeta = (page: Page, nombre: string) => page.getByRole('button', { name: nombre, exact: true })
const enviarReclamo = (page: Page) => page.getByRole('button', { name: 'Enviar reclamo' })
const cambiar = (page: Page) => page.getByRole('button', { name: 'Cambiar', exact: true })
const galeria = (page: Page) => page.getByLabel('Elegir de la galería')
const miniaturas = (page: Page) => page.getByRole('img', { name: /Foto \d a enviar/ })

/** Pantalla donde el vecino elige el problema de una luminaria y envía el reclamo. */
test.describe('Nuevo reclamo', () => {
  let vecino: Api

  test.beforeAll(async () => {
    vecino = await Api.registrarVecino('Vecina Nuevo Reclamo')
  })

  test.afterAll(async () => {
    await vecino?.dispose()
  })

  const abrir = (page: Page, luminariaId = luminariaAlAzar()) =>
    entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaId}`)

  test('el paso 1 solo muestra los problemas, los más comunes primero, y elegir uno pasa al paso 2', async ({ page }) => {
    await abrir(page)

    const opciones = page.getByRole('group', { name: '¿Cuál es el problema?' }).getByRole('button')
    await expect(opciones.first()).toHaveAccessibleName('Luminaria apagada')
    await expect(opciones.first()).toHaveAccessibleDescription('La luz no enciende de noche.')
    await expect(opciones.last()).toHaveAccessibleName('Otro')
    await expect(page.getByLabel(/Observación/)).toBeHidden()
    await expect(enviarReclamo(page)).toBeHidden()

    await tarjeta(page, 'Caída de rama').click()
    await expect(page).toHaveURL(/\?tipo=\d+$/)
    await expect(page.getByText(/Contanos, por ejemplo: Si la rama toca los cables/)).toBeVisible()
    await expect(page.getByText(/Tiempo estimado: desde/)).toBeVisible()
    await expect(opciones).toHaveCount(0)
    await expect(enviarReclamo(page)).toBeEnabled()
  })

  test('"Atrás" y "Cambiar" vuelven al paso 1 sin perder la observación', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luminaria apagada').click()
    await page.getByLabel(/Observación/).fill('Frente al número 450')

    await page.goBack()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/nuevo\/\d+$/)
    await expect(tarjeta(page, 'Luminaria apagada')).toHaveAttribute('aria-current', 'true')

    await tarjeta(page, 'Parpadeo intermitente').click()
    await expect(page.getByLabel(/Observación/)).toHaveValue('Frente al número 450')

    await cambiar(page).click()
    await tarjeta(page, 'Otro').click()
    await expect(page.getByLabel(/Observación/)).toHaveValue('Frente al número 450')

    await page.getByRole('button', { name: 'Volver' }).click()
    await expect(tarjeta(page, 'Otro')).toBeVisible()
  })

  test('después de enviar, "Atrás" no devuelve al formulario', async ({ page }) => {
    await entrarCon(page, vecino, '/vecino/mapa')
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
    await page.goto(`/vecino/reclamo/nuevo/${luminariaAlAzar()}`)
    await tarjeta(page, 'Luminaria apagada').click()
    await enviarReclamo(page).click()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/confirmacion$/)

    await page.goBack()
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
  })

  test('los problemas peligrosos muestran el aviso rojo con los teléfonos', async ({ page }) => {
    await abrir(page)
    const alerta = page.getByRole('alert')

    for (const nombre of ['Cableado expuesto', 'Poste dañado o caído']) {
      await tarjeta(page, nombre).click()
      await expect(alerta).toContainText('No te acerques')
      await expect(alerta.getByRole('link', { name: 'Emergencias 911' })).toHaveAttribute('href', 'tel:911')
      await expect(alerta.getByRole('link', { name: 'Bomberos 100' })).toHaveAttribute('href', 'tel:100')
      await cambiar(page).click()
      await expect(alerta).toBeHidden()
    }

    await tarjeta(page, 'Luminaria apagada').click()
    await expect(enviarReclamo(page)).toBeVisible()
    await expect(alerta).toBeHidden()
  })

  test('el corte de luz general muestra un aviso informativo, no el rojo', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Corte de luz general').click()

    await expect(page.getByRole('status').filter({ hasText: 'red eléctrica' })).toBeVisible()
    await expect(page.getByRole('alert')).toBeHidden()
  })

  test('avisa si la luminaria ya tiene un reclamo activo y deja enviar igual', async ({ page }) => {
    const luminariaId = luminariaAlAzar()
    const otro = await Api.registrarVecino('Vecino Previo')
    const previo = await otro.crearReclamo(luminariaId)
    await otro.dispose()

    await abrir(page, luminariaId)
    await tarjeta(page, 'Luminaria apagada').click()
    const aviso = page.getByRole('region', { name: 'Reclamo activo' })
    await expect(aviso).toContainText(previo.numeroSeguimiento)
    await expect(aviso).toContainText('Pendiente')
    await expect(aviso).not.toContainText('Vecino Previo')
    await expect(enviarReclamo(page)).toBeEnabled()
  })

  test('en una pantalla amplia se ve todo junto y sin scroll', async ({ page }) => {
    // El tamaño mínimo con el que se activa esta vista
    await page.setViewportSize({ width: 1024, height: 900 })
    // El peor caso: aviso de peligro y reclamo activo a la vez
    const luminariaId = luminariaAlAzar()
    await vecino.crearReclamo(luminariaId)
    await abrir(page, luminariaId)

    await expect(enviarReclamo(page)).toBeDisabled()
    await tarjeta(page, 'Cableado expuesto').click()
    await expect(tarjeta(page, 'Cableado expuesto')).toHaveAttribute('aria-pressed', 'true')
    await expect(tarjeta(page, 'Otro')).toBeVisible()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByRole('region', { name: 'Reclamo activo' })).toBeVisible()
    await expect(cambiar(page)).toBeHidden()
    const foto = await fotoDePrueba(page)
    // Cuatro a la vez: las tres miniaturas más el mensaje del tope
    await galeria(page).setInputFiles([1, 2, 3, 4].map(() => archivoJpg(foto)))
    await expect(miniaturas(page)).toHaveCount(3)
    await expect(enviarReclamo(page)).toBeInViewport({ ratio: 1 })

    const sobrante = await page
      .getByRole('button', { name: 'Volver' })
      .evaluate((el) => {
        let n: HTMLElement | null = el.parentElement
        while (n && getComputedStyle(n).overflowY !== 'auto') n = n.parentElement
        return n ? n.scrollHeight - n.clientHeight : -1
      })
    expect(sobrante).toBe(0)
  })

  /** Id del reclamo que se ve en la pantalla de confirmación. */
  const reclamoConfirmado = async (page: Page) => {
    await expect(page).toHaveURL(/\/vecino\/reclamo\/confirmacion$/)
    const numero = (await page.getByText(/REC-\d{4}-\d{5}/).first().textContent())!.match(/REC-\d{4}-\d{5}/)![0]
    return (await vecino.get<{ id: number }>(`reclamos/seguimiento/${numero}`)).id
  }
  const fotosDe = (reclamoId: number) => vecino.get<{ id: number; tipoMime: string }[]>(`reclamos/${reclamoId}/fotos`)

  test('adjunta hasta 3 fotos, permite quitarlas y las conserva al cambiar de problema', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Cableado expuesto').click()
    await expect(page.getByText('Que no aparezcan personas. No te acerques para sacarla.')).toBeVisible()
    await expect(page.getByLabel('Sacar foto')).toHaveAttribute('capture', 'environment')

    const foto = await fotoDePrueba(page)
    await galeria(page).setInputFiles([1, 2, 3, 4].map((n) => archivoJpg(foto, `IMG_${n}.jpg`)))
    await expect(miniaturas(page)).toHaveCount(3)
    await expect(page.getByText('Podés adjuntar hasta 3 fotos.')).toBeVisible()
    await expect(galeria(page)).toHaveCount(0)

    await page.getByRole('button', { name: 'Quitar foto 2' }).click()
    await expect(miniaturas(page)).toHaveCount(2)

    await cambiar(page).click()
    await tarjeta(page, 'Luminaria apagada').click()
    await expect(miniaturas(page)).toHaveCount(2)

    await enviarReclamo(page).click()
    const fotos = await fotosDe(await reclamoConfirmado(page))
    expect(fotos.map((f) => f.tipoMime)).toEqual(['image/jpeg', 'image/jpeg'])
  })

  test('achica la foto a 1600 px, la endereza y le quita el EXIF antes de subirla', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luminaria apagada').click()
    // Como la saca un celular en vertical: píxeles apaisados más la indicación de girarlos
    const original = conExifVertical(await fotoDePrueba(page, 4032, 3024), 'UBICACION-SECRETA')
    await galeria(page).setInputFiles(archivoJpg(original))
    await expect(miniaturas(page)).toHaveCount(1)
    await enviarReclamo(page).click()

    const reclamoId = await reclamoConfirmado(page)
    const [{ id }] = await fotosDe(reclamoId)
    const guardada = await vecino.archivo(`reclamos/${reclamoId}/fotos/${id}`)
    expect(medidasJpg(guardada)).toEqual({ ancho: 1200, alto: 1600 })
    expect(guardada.includes('UBICACION-SECRETA')).toBe(false)
    expect(guardada.includes('Exif')).toBe(false)
  })

  test('avisa si un archivo no es una imagen', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luminaria apagada').click()
    await galeria(page).setInputFiles(archivoJpg(Buffer.from('esto no es una foto')))

    await expect(page.getByText('No se pudo leer una de las fotos.')).toBeVisible()
    await expect(miniaturas(page)).toHaveCount(0)
    await expect(enviarReclamo(page)).toBeEnabled()
  })

  test('si una foto no sube, el reclamo queda creado y se puede reintentar', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luminaria apagada').click()
    await galeria(page).setInputFiles(archivoJpg(await fotoDePrueba(page)))
    await expect(miniaturas(page)).toHaveCount(1)

    await page.route('**/api/reclamos/*/fotos', (ruta) => ruta.abort(), { times: 1 })
    await enviarReclamo(page).click()
    const reclamoId = await reclamoConfirmado(page)
    await expect(page.getByRole('alert')).toContainText('no se pudo subir 1 foto')
    expect(await fotosDe(reclamoId)).toHaveLength(0)

    await page.getByRole('button', { name: 'Reintentar' }).click()
    await expect(page.getByRole('alert')).toBeHidden()
    expect(await fotosDe(reclamoId)).toHaveLength(1)
  })

  test('en el celular el botón de envío queda fijo abajo @mobile', async ({ page }) => {
    await abrir(page)
    const navegacion = page.getByRole('navigation', { name: 'Secciones' })

    await tarjeta(page, 'Luminaria apagada').click()
    await expect(enviarReclamo(page)).toBeInViewport({ ratio: 1 })
    // Aunque el contenido sea corto, la barra queda pegada a la navegación inferior
    const separacion = async () => {
      const barra = (await enviarReclamo(page).locator('..').boundingBox())!
      return (await navegacion.boundingBox())!.y - (barra.y + barra.height)
    }
    expect(Math.abs(await separacion())).toBeLessThan(2)

    await cambiar(page).click()
    await tarjeta(page, 'Cableado expuesto').click()
    await expect(page.getByRole('link', { name: 'Bomberos 100' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('link', { name: 'Bomberos 100' }).click({ trial: true })
    await expect(enviarReclamo(page)).toBeInViewport({ ratio: 1 })
  })
})
