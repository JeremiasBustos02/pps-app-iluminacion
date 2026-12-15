import { expect, test, type Page } from '@playwright/test'
import { Api, entrarCon, luminariaAlAzar } from './utils'

const tarjeta = (page: Page, nombre: string) => page.getByRole('button', { name: nombre, exact: true })
const enviarReclamo = (page: Page) => page.getByRole('button', { name: 'Enviar reclamo' })
const cambiar = (page: Page) => page.getByRole('button', { name: 'Cambiar', exact: true })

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
    await page.setViewportSize({ width: 1440, height: 900 })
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
