import { expect, test, type Page } from '@playwright/test'
import { archivoJpg, conExifVertical, fotoDePrueba, medidasJpg } from './fotos'
import { Api, entrarCon, luminariaAlAzar } from './utils'

const tarjeta = (page: Page, nombre: string) => page.getByRole('button', { name: nombre, exact: true })
const enviarReclamo = (page: Page) => page.getByRole('button', { name: 'Enviar', exact: true })
const observacion = (page: Page) => page.getByLabel('¿Qué viste?')
const titulo = (page: Page, texto: string) => page.getByRole('heading', { level: 1, name: texto })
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

    await expect(page.getByText('Paso 1 de 2')).toBeVisible()
    await expect(titulo(page, '¿Qué pasa con la luz?')).toBeFocused()
    const opciones = page.getByRole('group', { name: '¿Qué pasa con la luz?' }).getByRole('button')
    await expect(opciones.first()).toHaveAccessibleName('Luz apagada o quemada')
    // Solo el nombre: la descripción del catálogo ya no se muestra
    await expect(opciones.first()).toHaveText('Luz apagada o quemada')
    await expect(opciones.last()).toHaveAccessibleName('Otro problema')
    await expect(observacion(page)).toBeHidden()
    await expect(enviarReclamo(page)).toBeHidden()

    await tarjeta(page, 'Rama caída').click()
    await expect(page).toHaveURL(/\?tipo=\d+$/)
    await expect(page.getByText('Paso 2 de 2')).toBeVisible()
    await expect(titulo(page, 'Contanos más')).toBeFocused()
    await expect(observacion(page)).toHaveAttribute('placeholder', 'Ej.: tapa la vereda')
    await expect(page.getByText(/términos de uso/)).toHaveCount(0)
    await expect(opciones).toHaveCount(0)
    await expect(enviarReclamo(page)).toBeEnabled()
  })

  test('"Atrás" y "Cambiar" vuelven al paso 1 sin perder la observación', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luz apagada o quemada').click()
    await observacion(page).fill('Frente al número 450')

    await page.goBack()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/nuevo\/\d+$/)
    await expect(tarjeta(page, 'Luz apagada o quemada')).toHaveAttribute('aria-current', 'true')

    await tarjeta(page, 'La luz parpadea').click()
    await expect(observacion(page)).toHaveValue('Frente al número 450')

    await cambiar(page).click()
    await tarjeta(page, 'Otro problema').click()
    await expect(observacion(page)).toHaveValue('Frente al número 450')

    await page.getByRole('button', { name: 'Volver' }).click()
    await expect(tarjeta(page, 'Otro problema')).toBeVisible()
  })

  test('después de enviar, "Atrás" no devuelve al formulario', async ({ page }) => {
    await entrarCon(page, vecino, '/vecino/mapa')
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
    await page.goto(`/vecino/reclamo/nuevo/${luminariaAlAzar()}`)
    await tarjeta(page, 'Luz apagada o quemada').click()
    await enviarReclamo(page).click()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/confirmacion$/)

    await page.goBack()
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
  })

  test('los problemas peligrosos muestran el aviso rojo con los teléfonos', async ({ page }) => {
    await abrir(page)
    const alerta = page.getByRole('alert')

    for (const nombre of ['Cables sueltos', 'Poste caído o dañado']) {
      await tarjeta(page, nombre).click()
      await expect(alerta).toContainText('No te acerques')
      await expect(alerta.getByRole('link', { name: 'Emergencias 911' })).toHaveAttribute('href', 'tel:911')
      await expect(alerta.getByRole('link', { name: 'Bomberos 100' })).toHaveAttribute('href', 'tel:100')
      await cambiar(page).click()
      await expect(alerta).toBeHidden()
    }

    await tarjeta(page, 'Luz apagada o quemada').click()
    await expect(enviarReclamo(page)).toBeVisible()
    await expect(alerta).toBeHidden()
  })

  test('el corte de luz general muestra un aviso informativo, no el rojo', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Toda la zona sin luz').click()

    await expect(page.getByRole('status').filter({ hasText: 'Puede ser un corte de EDEA' })).toBeVisible()
    await expect(page.getByRole('alert')).toBeHidden()
  })

  test('avisa si la luz ya tiene un reclamo activo, sin datos de otros, y deja enviar igual', async ({ page }) => {
    const luminariaId = luminariaAlAzar()
    const otro = await Api.registrarVecino('Vecino Previo')
    const previo = await otro.crearReclamo(luminariaId)
    await otro.dispose()

    await abrir(page, luminariaId)
    await tarjeta(page, 'Luz apagada o quemada').click()
    await expect(page.getByRole('status').filter({ hasText: 'Ya hay un aviso por esta luz' })).toBeVisible()
    await expect(page.getByText(previo.numeroSeguimiento)).toHaveCount(0)
    await expect(page.getByText('Vecino Previo')).toHaveCount(0)
    await expect(enviarReclamo(page)).toBeEnabled()
  })

  test('en una pantalla amplia son los mismos dos pasos, con el envío y el lugar siempre a la vista', async ({ page }) => {
    // Antes, desde este tamaño se veía todo junto
    await page.setViewportSize({ width: 1280, height: 900 })
    const foto = await fotoDePrueba(page)
    // El peor caso: aviso de peligro, reclamo activo y fotos
    const luminariaId = luminariaAlAzar()
    await vecino.crearReclamo(luminariaId)
    await abrir(page, luminariaId)

    await expect(tarjeta(page, 'Otro problema')).toBeInViewport({ ratio: 1 })
    await expect(enviarReclamo(page)).toHaveCount(0)
    await expect(observacion(page)).toHaveCount(0)

    await tarjeta(page, 'Cables sueltos').click()
    await expect(tarjeta(page, 'Otro problema')).toHaveCount(0)
    await expect(page.getByRole('alert')).toBeVisible()
    await galeria(page).setInputFiles([1, 2, 3].map((x) => archivoJpg(foto, `IMG_${x}.jpg`)))
    await expect(miniaturas(page)).toHaveCount(3)
    await page.setViewportSize({ width: 1280, height: 600 })
    await siempreALaVista(page)
  })

  /** Arriba de todo y al final del paso 2, el lugar y el botón de envío siguen en pantalla. */
  async function siempreALaVista(page: Page) {
    const lugar = page.getByText(/^(Cerca de|Zona|Luminaria #)/)
    for (const alFinal of [false, true]) {
      if (alFinal) await page.getByText('Que no aparezcan personas.').evaluate((el) => {
        let n: HTMLElement | null = el.parentElement
        while (n && getComputedStyle(n).overflowY !== 'auto') n = n.parentElement
        n!.scrollTo({ top: n!.scrollHeight, behavior: 'instant' })
        if (!n!.scrollTop) throw new Error('No hay nada para desplazar: el caso no prueba nada')
      })
      await expect(lugar).toBeInViewport({ ratio: 1 })
      await expect(enviarReclamo(page)).toBeInViewport({ ratio: 1 })
      await lugar.click({ trial: true })
      await enviarReclamo(page).click({ trial: true })
    }
    // Solo se desplaza el contenido: si se moviera la página entera, se cortaría la barra de arriba
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0)
  }

  /** Id del reclamo que se ve en la pantalla de confirmación. */
  const reclamoConfirmado = async (page: Page) => {
    await expect(page).toHaveURL(/\/vecino\/reclamo\/confirmacion$/)
    const numero = (await page.getByText(/REC-\d{4}-\d{5}/).first().textContent())!.match(/REC-\d{4}-\d{5}/)![0]
    return (await vecino.get<{ id: number }>(`reclamos/seguimiento/${numero}`)).id
  }
  const fotosDe = (reclamoId: number) => vecino.get<{ id: number; tipoMime: string }[]>(`reclamos/${reclamoId}/fotos`)

  test('adjunta hasta 3 fotos, permite quitarlas y las conserva al cambiar de problema', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Cables sueltos').click()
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
    await tarjeta(page, 'Luz apagada o quemada').click()
    await expect(miniaturas(page)).toHaveCount(2)

    await enviarReclamo(page).click()
    const fotos = await fotosDe(await reclamoConfirmado(page))
    expect(fotos.map((f) => f.tipoMime)).toEqual(['image/jpeg', 'image/jpeg'])
  })

  test('achica la foto a 1600 px, la endereza y le quita el EXIF antes de subirla', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luz apagada o quemada').click()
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
    await tarjeta(page, 'Luz apagada o quemada').click()
    await galeria(page).setInputFiles(archivoJpg(Buffer.from('esto no es una foto')))

    await expect(page.getByText('No se pudo leer una de las fotos.')).toBeVisible()
    await expect(miniaturas(page)).toHaveCount(0)
    await expect(enviarReclamo(page)).toBeEnabled()
  })

  test('si una foto no sube, el reclamo queda creado y se puede reintentar', async ({ page }) => {
    await abrir(page)
    await tarjeta(page, 'Luz apagada o quemada').click()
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

  test('en el celular el envío queda fijo abajo y el lugar siempre a la vista @mobile', async ({ page }) => {
    await abrir(page)
    // En los pasos no va la navegación inferior: la flecha alcanza para volver
    await expect(titulo(page, '¿Qué pasa con la luz?')).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0)

    await tarjeta(page, 'Luz apagada o quemada').click()
    await expect(enviarReclamo(page)).toBeInViewport({ ratio: 1 })
    // Aunque el contenido sea corto, la barra queda pegada al borde de abajo
    const barra = (await page.getByTestId('barra-envio').boundingBox())!
    expect(Math.abs(page.viewportSize()!.height - (barra.y + barra.height))).toBeLessThan(2)

    await cambiar(page).click()
    await tarjeta(page, 'Cables sueltos').click()
    await expect(page.getByRole('link', { name: 'Bomberos 100' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('link', { name: 'Bomberos 100' }).click({ trial: true })
    await page.setViewportSize({ width: 360, height: 640 })
    await siempreALaVista(page)
  })

  test('lo que se toca mide 48 px o más y nada se corta a 360 px @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await abrir(page)
    const chicos = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.vecino :is(button, a, textarea, label:has(input))')]
          .filter((el) => el.offsetHeight < 48 || el.offsetWidth < 48)
          .map((el) => `${el.ariaLabel ?? el.textContent}: ${el.offsetWidth}x${el.offsetHeight}`),
      )
    const desborde = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

    await expect(tarjeta(page, 'Otro problema')).toBeVisible()
    expect(await chicos()).toEqual([])
    expect(await desborde()).toBe(0)

    await tarjeta(page, 'Cables sueltos').click()
    await galeria(page).setInputFiles(archivoJpg(await fotoDePrueba(page)))
    await expect(miniaturas(page)).toHaveCount(1)
    await expect(page.getByRole('alert').getByRole('link')).toHaveCount(2)
    expect(await chicos()).toEqual([])
    expect(await desborde()).toBe(0)

    await enviarReclamo(page).click()
    await expect(page.getByRole('link', { name: 'Volver al mapa' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('navigation', { name: 'Secciones' })).toHaveCount(0)
    expect(await chicos()).toEqual([])
    expect(await desborde()).toBe(0)
  })

  test('la confirmación muestra el plazo, copia el número y lleva al reclamo o al mapa', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await abrir(page)
    await tarjeta(page, 'Luz apagada o quemada').click()
    await enviarReclamo(page).click()

    await expect(titulo(page, '¡Listo! Recibimos tu aviso.')).toBeFocused()
    await expect(page.getByText(/Tiempo estimado: [\d,]+ (horas|días)/)).toBeVisible()
    const numero = (await page.getByText(/^REC-\d{4}-\d{5}$/).textContent())!
    const copiar = page.getByRole('button', { name: 'Copiar número de seguimiento' })
    await copiar.click()
    await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(numero)
    await expect(copiar).toBeVisible()

    // Sin HTTPS el navegador no ofrece el portapapeles: tiene que copiar igual
    await page.evaluate(async () => {
      await navigator.clipboard.writeText('otra cosa')
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true })
    })
    await copiar.click()
    await expect(page.getByRole('button', { name: 'Copiado' })).toBeVisible()
    await page.evaluate(() => delete (navigator as { clipboard?: unknown }).clipboard)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(numero)

    await page.getByRole('button', { name: 'Ver mi reclamo' }).click()
    await expect(page).toHaveURL(/\/vecino\/reclamos$/)
    await expect(page.getByRole('listitem').filter({ hasText: numero })).toContainText('Luz apagada o quemada')
    await page.goBack()
    await page.getByRole('link', { name: 'Volver al mapa' }).click()
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
  })

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`animaciones con "reducir movimiento" en ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion })
      const animacion = (selector: string) => page.locator(selector).evaluate((el) => getComputedStyle(el).animationName)
      const quieto = reducedMotion === 'reduce'

      await abrir(page)
      await tarjeta(page, 'Luz apagada o quemada').click()
      await expect(enviarReclamo(page)).toBeVisible()
      expect(await animacion('.entrar-paso')).toBe(quieto ? 'none' : 'entrar-paso')
      await enviarReclamo(page).click()
      await expect(titulo(page, '¡Listo! Recibimos tu aviso.')).toBeVisible()
      expect(await animacion('.tilde-listo')).toBe(quieto ? 'none' : 'crecer-tilde')
      expect(await animacion('.tilde-listo path')).toBe(quieto ? 'none' : 'dibujar-tilde')
    })
  }
})
