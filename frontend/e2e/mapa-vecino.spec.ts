import { expect, test, type Page } from '@playwright/test'

/**
 * Mapa del vecino: toque cercano, luz ya reportada y ubicación. La API se simula para saber en qué píxel está
 * cada luz: la primera cae justo en el centro del mapa.
 */
const CENTRO = { latitud: -38.164, longitud: -58.781 }
const LUZ = { id: 1, ...CENTRO, zonaId: 1, zonaNombre: 'Zona Este', color: 'VERDE', marcaGris: false }
/** Unos 60 px a la derecha con el zoom inicial. */
const REPORTADA = { ...LUZ, id: 2, longitud: -58.7797, zonaNombre: 'Zona Sur', color: 'AMARILLO' }

async function abrir(page: Page, ruta = '/vecino/mapa') {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (r) => r.fulfill({ json: new URL(r.request().url()).pathname === '/api/luminarias/mapa' ? [LUZ, REPORTADA] : [] }),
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
    const buscador = page.getByLabel('Buscar por número de luminaria')
    await buscador.fill('999')
    await buscador.press('Enter')
    await expect(page.getByRole('alert')).toHaveText('No encontramos la luminaria 999. Buscala en el mapa.')

    await buscador.fill('2')
    await buscador.press('Enter')
    await expect(page.getByRole('heading', { name: 'Zona Sur' })).toBeFocused()
    await expect(page.getByRole('alert')).toHaveCount(0)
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
          expect(Math.min(caja.width, caja.height), nombre).toBeGreaterThanOrEqual(48)
          expect(caja.x, nombre).toBeGreaterThanOrEqual(0)
          expect(caja.x + caja.width, nombre).toBeLessThanOrEqual(360)
        }
      }
      await revisar()
      await tocar(page, 10)
      await expect(panel(page)).toBeVisible()
      await revisar()
    })
  }
})
