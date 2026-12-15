import { expect, test } from '@playwright/test'
import { Api, entrarCon, luminariaAlAzar } from './utils'

/** Pantalla donde el vecino elige el problema de una luminaria. */
test.describe('Nuevo reclamo', () => {
  let vecino: Api

  test.beforeAll(async () => {
    vecino = await Api.registrarVecino('Vecina Nuevo Reclamo')
  })

  test.afterAll(async () => {
    await vecino?.dispose()
  })

  test('muestra los problemas más comunes primero, con su ejemplo y qué contar', async ({ page }) => {
    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaAlAzar()}`)

    const opciones = page.getByRole('radio')
    await expect(opciones.first()).toHaveAccessibleName('Luminaria apagada')
    await expect(opciones.first()).toHaveAccessibleDescription('La luz no enciende de noche.')
    await expect(opciones.last()).toHaveAccessibleName('Otro')

    await page.getByRole('radio', { name: 'Caída de rama' }).check()
    await expect(page.getByText(/Contanos, por ejemplo: Si la rama toca los cables/)).toBeVisible()
  })

  test('los problemas peligrosos muestran el aviso rojo con los teléfonos', async ({ page }) => {
    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaAlAzar()}`)
    const alerta = page.getByRole('alert')

    for (const nombre of ['Cableado expuesto', 'Poste dañado o caído']) {
      await page.getByRole('radio', { name: nombre }).check()
      await expect(alerta).toContainText('No te acerques')
      await expect(alerta.getByRole('link', { name: 'Emergencias 911' })).toHaveAttribute('href', 'tel:911')
      await expect(alerta.getByRole('link', { name: 'Bomberos 100' })).toHaveAttribute('href', 'tel:100')
    }

    await page.getByRole('radio', { name: 'Luminaria apagada' }).check()
    await expect(alerta).toBeHidden()
  })

  test('el corte de luz general muestra un aviso informativo, no el rojo', async ({ page }) => {
    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaAlAzar()}`)
    await page.getByRole('radio', { name: 'Corte de luz general' }).check()

    await expect(page.getByRole('status').filter({ hasText: 'red eléctrica' })).toBeVisible()
    await expect(page.getByRole('alert')).toBeHidden()
  })

  test('avisa si la luminaria ya tiene un reclamo activo y deja enviar igual', async ({ page }) => {
    const luminariaId = luminariaAlAzar()
    const otro = await Api.registrarVecino('Vecino Previo')
    const previo = await otro.crearReclamo(luminariaId)
    await otro.dispose()

    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaId}`)
    const aviso = page.getByRole('region', { name: 'Reclamo activo' })
    await expect(aviso).toContainText(previo.numeroSeguimiento)
    await expect(aviso).toContainText('Pendiente')
    await expect(aviso).not.toContainText('Vecino Previo')

    await page.getByRole('radio', { name: 'Luminaria apagada' }).check()
    await expect(page.getByRole('button', { name: 'Enviar reclamo' })).toBeEnabled()
  })

  test('en el celular el botón de envío queda a la vista al recorrer las opciones @mobile', async ({ page }) => {
    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaAlAzar()}`)
    const enviar = page.getByRole('button', { name: 'Enviar reclamo' })
    await expect(page.getByRole('radio').first()).toBeVisible()
    await expect(enviar).toBeInViewport({ ratio: 1 })

    // El aviso de peligro no queda tapado por la barra fija
    await page.getByRole('radio', { name: 'Cableado expuesto' }).check()
    await expect(page.getByRole('link', { name: 'Bomberos 100' })).toBeInViewport({ ratio: 1 })
    await page.getByRole('link', { name: 'Bomberos 100' }).click({ trial: true })
    await expect(enviar).toBeInViewport({ ratio: 1 })
  })
})
