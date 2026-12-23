import { expect, test, type Page, type Route } from '@playwright/test'

/**
 * Mapa del vecino: toque cercano, luz ya reportada, búsqueda por calle y ubicación. La API se simula para saber en qué píxel está
 * cada luz: la primera cae justo en el centro del mapa.
 */
const CENTRO = { latitud: -38.164, longitud: -58.781 }
const LUZ = { id: 1, ...CENTRO, zonaId: 1, zonaNombre: 'Zona Este', color: 'VERDE', marcaGris: false }
/** Unos 60 px a la derecha con el zoom inicial. Queda en la esquina de España y Alberdi. */
const REPORTADA = { ...LUZ, id: 2, longitud: -58.7797, zonaNombre: 'Zona Sur', color: 'AMARILLO' }

async function abrir(page: Page, ruta = '/vecino/mapa', luces = [LUZ, REPORTADA]) {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (r) => r.fulfill({ json: new URL(r.request().url()).pathname === '/api/luminarias/mapa' ? luces : [] }),
  )
  // El mapa de fondo no hace falta: sin él los tests no dependen de internet
  await page.route(/tile\.openstreetmap\.org/, (r) => r.abort())
  if (ruta.startsWith('/vecino')) {
    await page.addInitScript(() => {
      localStorage.setItem('alumbrado.token', 'token-de-prueba')
      localStorage.setItem('alumbrado.usuario', JSON.stringify({ id: 1, nombre: 'Vecina', dni: 90000001, rol: 'VECINO' }))
    })
  }
  await page.goto(ruta)
  await expect(ubicarme(page)).toBeEnabled()
}

const buscador = (page: Page) => page.getByLabel('Buscar calle y altura, esquina o número de luminaria')
async function buscar(page: Page, texto: string) {
  await buscador(page).fill(texto)
  await buscador(page).press('Enter')
}
/** El cartel sobre el mapa, que también leen los lectores de pantalla (el otro "status" es el de los avisos). */
const cartel = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ })
const soloArchivo = (r: Route) => (r.request().resourceType() === 'fetch' ? r.abort() : r.continue())
const opcion = (page: Page, nombre: string) => page.getByRole('group', { name: '¿Cuál es?' }).getByRole('button', { name: nombre, exact: true })

const ubicarme = (page: Page) => page.getByRole('button', { name: 'Usar mi ubicación' })
const panel = (page: Page) => page.getByRole('region', { name: 'Luz elegida' })

/** Toca el mapa a tantos píxeles del centro, donde está la primera luz. */
async function tocar(page: Page, dx: number, dy = 0) {
  const caja = (await page.getByTestId('mapa').boundingBox())!
  await page.touchscreen.tap(caja.x + caja.width / 2 + dx, caja.y + caja.height / 2 + dy)
}

test.describe('Mapa del vecino', () => {
  test('un toque cerca elige la luz, y en un lugar vacío no elige nada @mobile', async ({ page }) => {
    await abrir(page)
    await tocar(page, 0, 70)
    // Se espera a un toque que sí elige: si el anterior hubiera elegido algo, el panel ya estaría
    await expect(page.getByText('Tocá la luz que no anda')).toBeVisible()
    await expect(panel(page)).toHaveCount(0)

    await tocar(page, -13, 13)
    await expect(panel(page)).toContainText('Luminaria #1')
    await expect(panel(page)).toContainText('Sin avisos')
    await panel(page).getByRole('button', { name: 'Reportar esta luz' }).click()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/nuevo\/1$/)
  })

  test('entre dos luces elige la más cercana; si ya está reportada lo dice y deja avisar otro problema @mobile', async ({
    page,
  }) => {
    await abrir(page)
    await tocar(page, 48)
    await expect(panel(page)).toContainText('Luminaria #2')
    await expect(panel(page)).toContainText('Ya la reportaron')
    await expect(panel(page).getByRole('button', { name: 'Reportar esta luz' })).toHaveCount(0)

    const otro = panel(page).getByRole('button', { name: 'Es otro problema' })
    await expect(otro).toBeInViewport({ ratio: 1 })
    await expect(otro).toHaveCSS('border-top-width', '1px')
    // La animación del panel no cambia el tamaño, pero sí la posición
    expect((await otro.boundingBox())!.height).toBeGreaterThanOrEqual(48)
    await otro.click()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/nuevo\/2$/)
  })

  test('la luz elegida queda centrada sobre el panel, y al cerrarlo no se mueve de lugar @mobile', async ({ page }) => {
    await abrir(page)
    await tocar(page, 15)
    await expect(panel(page)).toBeVisible()
    // Con el panel abierto el mapa es más bajo: se guarda su centro cuando termina de acercarse
    await page.waitForTimeout(600)
    const caja = (await page.getByTestId('mapa').boundingBox())!
    await panel(page).getByRole('button', { name: 'Cerrar' }).click()
    await expect(panel(page)).toHaveCount(0)
    await page.touchscreen.tap(caja.x + caja.width / 2, caja.y + caja.height / 2)
    await expect(panel(page)).toContainText('Luminaria #1')
  })

  test('buscar por número elige la luz y le pasa el foco; si no existe, avisa', async ({ page }) => {
    await abrir(page)
    await buscar(page, '999')
    await expect(page.getByRole('alert')).toHaveText('No encontramos la luminaria 999. Buscala en el mapa.')

    await buscar(page, '2')
    await expect(page.getByRole('heading', { name: 'Cerca de Alberdi 109' })).toBeFocused()
    await expect(panel(page)).toContainText('Luminaria #2')
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('buscar calle y altura elige la luz más cercana, sin mandar lo escrito a ningún lado @mobile', async ({ page }) => {
    await abrir(page)
    const pedidos: string[] = []
    page.on('request', (r) => pedidos.push(r.url() + (r.postData() ?? '')))
    await buscar(page, 'espana 202')
    await expect(page.getByRole('heading', { name: 'Cerca de España 202' })).toBeFocused()
    await expect(panel(page)).toContainText('Luminaria #2')
    await page.waitForTimeout(600)
    // Lo único que sale es el fondo del mapa de la zona que se mira, igual que al moverlo con el dedo
    expect(pedidos.filter((p) => !/^https:\/\/\w\.tile\.openstreetmap\.org\/[\d/]+\.png$/.test(p))).toEqual([])
  })

  test('buscar una esquina lleva el mapa ahí sin elegir una luz @mobile', async ({ page }) => {
    const enLaEsquina = { ...LUZ, id: 3, latitud: -38.16266, longitud: -58.78185 }
    await abrir(page, '/vecino/mapa', [LUZ, REPORTADA, enLaEsquina])
    await buscar(page, 'España y Campos')
    await expect(cartel(page)).toHaveText('España y Avenida Campos. Tocá la luz que no anda.')
    await expect(panel(page)).toHaveCount(0)
    await expect(buscador(page)).not.toBeFocused()
    // Terminado el movimiento, en el centro del mapa está la luz de esa esquina
    await page.waitForTimeout(600)
    await tocar(page, 0)
    await expect(panel(page)).toContainText('Luminaria #3')
  })

  test('sin coincidencia lo dice, y el aviso se va al volver a escribir @mobile', async ({ page }) => {
    await abrir(page)
    await buscar(page, 'Siempreviva 742')
    await expect(page.getByRole('alert')).toHaveText('No encontramos esa calle. Probá con otra o movete por el mapa.')
    await expect(buscador(page)).toHaveAccessibleDescription(/No encontramos esa calle/)
    await buscador(page).fill('España y Belgrano')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.getByRole('button', { name: 'Buscar', exact: true }).click()
    await expect(page.getByRole('alert')).toHaveText('Esas calles no se cruzan. Probá con otra esquina.')
  })

  test('donde no hay alturas lleva a la calle y dice que toque la luz en el mapa @mobile', async ({ page }) => {
    await abrir(page)
    await buscar(page, 'Palavecino 100')
    await expect(cartel(page)).toHaveText(
      'Tomás Palavecino, Tamangueyú. Acá no tenemos las alturas: tocá la luz en el mapa.',
    )
    await expect(panel(page)).toHaveCount(0)
    await buscar(page, 'España 5000')
    await expect(cartel(page)).toHaveText('España. No encontramos esa altura: tocá la luz en el mapa.')
  })

  test('con varias coincidencias muestra una lista que se recorre con el teclado', async ({ page }) => {
    await abrir(page)
    await buscar(page, 'san martin')
    const [avenida, libertador, sola] = ['Avenida San Martín', 'Libertador General San Martín', 'San Martín'].map((n) =>
      opcion(page, n),
    )
    await expect(avenida).toBeFocused()
    await expect(avenida).toHaveCSS('outline-style', 'solid')
    await page.keyboard.press('ArrowDown')
    await expect(libertador).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(sola).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(sola).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(buscador(page)).toBeFocused()
    await expect(avenida).toHaveCount(0)

    await page.keyboard.press('Enter')
    await expect(avenida).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(buscador(page)).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(avenida).toHaveCount(0)
    await expect(cartel(page)).toHaveText('Avenida San Martín. Agregá la altura o tocá la luz en el mapa.')
  })

  test('el paso 1 del reclamo nombra la luz igual que la búsqueda @mobile', async ({ page }) => {
    await abrir(page)
    await page.route('**/api/luminarias/2', (r) => r.fulfill({ json: { ...REPORTADA, tipo: null, potencia: null } }))
    await buscar(page, 'España 210')
    await expect(panel(page)).toContainText('Cerca de España 210')
    await panel(page).getByRole('button', { name: 'Es otro problema' }).click()
    await expect(page.getByText('Cerca de España 210')).toBeVisible()
    // Al recargar ya no se sabe qué se buscó: se calcula desde la luz, que está en la esquina
    await page.reload()
    await expect(page.getByText('Cerca de Alberdi 109')).toBeVisible()
  })

  test('sin el archivo de calles muestra la zona como siempre @mobile', async ({ page }) => {
    await page.route(/calles-loberia/, soloArchivo)
    await abrir(page)
    await tocar(page, 0)
    await expect(panel(page).getByRole('heading', { name: 'Zona Este' })).toBeVisible()
    await buscar(page, 'España 202')
    await expect(page.getByRole('alert')).toHaveText(
      'No pudimos cargar las calles. Probá de nuevo o movete por el mapa.',
    )
    // El número de luminaria no necesita el archivo
    await buscar(page, '2')
    await expect(panel(page).getByRole('heading', { name: 'Zona Sur' })).toBeVisible()
    // Al volver la conexión, la búsqueda anda sin recargar la página
    await page.unroute(/calles-loberia/, soloArchivo)
    await buscar(page, 'España 202')
    await expect(panel(page).getByRole('heading', { name: 'Cerca de España 202' })).toBeVisible()
  })

  test('la guía de colores está plegada y se abre con el teclado', async ({ page }) => {
    await abrir(page)
    const colores = page.getByRole('button', { name: 'Colores' })
    await expect(page.getByText('Ya la reportaron')).toHaveCount(0)
    await colores.press('Enter')
    await expect(colores).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByRole('listitem')).toHaveText(['Sin avisos', 'Ya la reportaron'])
  })

  test('con permiso centra el mapa donde está la persona, sin elegir una luz @mobile', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: CENTRO.latitud, longitude: CENTRO.longitud, accuracy: 12 })
    const pedidos: string[] = []
    await abrir(page)
    page.on('request', (r) => pedidos.push(r.url() + (r.postData() ?? '')))

    await ubicarme(page).click()
    await expect(page.getByRole('status').filter({ hasText: 'Estás acá.' })).toBeVisible()
    await expect(panel(page)).toHaveCount(0)
    // La ubicación no sale del teléfono: nuestro servidor no recibe nada
    expect(pedidos.filter((p) => new URL(p).pathname.startsWith('/api/'))).toEqual([])

    await tocar(page, 10)
    await expect(panel(page)).toContainText('Luminaria #1')
  })

  test('si está lejos de Lobería, lo dice y no mueve el mapa @mobile', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: -34.6, longitude: -58.38, accuracy: 20 })
    await abrir(page)
    await ubicarme(page).click()
    await expect(page.getByText('Parece que no estás en Lobería.')).toBeVisible()
    await tocar(page, 0)
    await expect(panel(page)).toContainText('Luminaria #1')
  })

  test('sin permiso explica cómo seguir @mobile', async ({ page, context }) => {
    await context.clearPermissions()
    await abrir(page)
    // Sin nadie que responda el cartel del navegador, el rechazo se simula
    await page.evaluate(() => {
      navigator.geolocation.getCurrentPosition = (_ok, falla) =>
        falla?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError)
    })
    await ubicarme(page).click()
    await expect(page.getByText('No diste permiso para ver tu ubicación.')).toBeVisible()
    await expect(ubicarme(page)).toBeEnabled()
  })

  test('con "reducir movimiento" el panel y el mapa no se animan @mobile', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await abrir(page)
    await expect(page.getByTestId('mapa')).not.toHaveClass(/leaflet-fade-anim/)
    await tocar(page, 10)
    await expect(panel(page)).toHaveCSS('animation-name', 'none')
  })

  for (const ruta of ['/', '/vecino/mapa']) {
    test(`a 360 px nada se sale de la pantalla y todo se puede tocar con el dedo en ${ruta} @mobile`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 })
      await abrir(page, ruta)
      const revisar = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
        const tactiles = page.locator('button:visible, a:visible:not(.leaflet-control-attribution a)')
        for (const control of await tactiles.all()) {
          const caja = (await control.boundingBox())!
          // El logo es un enlace al inicio, no una acción
          if ((await control.getAttribute('title')) === 'Ir al inicio') continue
          const nombre = (await control.getAttribute('aria-label')) ?? (await control.innerText())
          // Redondeado: el navegador a veces mide 47,99997 un control de 48
          expect(Math.round(Math.min(caja.width, caja.height)), nombre).toBeGreaterThanOrEqual(48)
          expect(caja.x, nombre).toBeGreaterThanOrEqual(0)
          expect(caja.x + caja.width, nombre).toBeLessThanOrEqual(360)
        }
      }
      await revisar()
      expect(await buscador(page).evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px')
      await buscar(page, 'san martin')
      await expect(opcion(page, 'San Martín')).toBeInViewport({ ratio: 1 })
      await revisar()
      await page.keyboard.press('Escape')
      await tocar(page, 10)
      await expect(panel(page)).toBeVisible()
      await revisar()
    })
  }
})
