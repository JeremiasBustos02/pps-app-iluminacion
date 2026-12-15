import { expect, request as crearContexto, test, type Page } from '@playwright/test'
import { Api, dniUnico, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA } from './utils'

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:8080/api'

/** Busca la luminaria por número en el mapa público y abre su tarjeta. */
async function seleccionarLuminaria(page: Page, id: number) {
  await page.goto('/')
  // Buscar antes de que lleguen las luminarias no encuentra nada; mientras cargan el contador dice 0
  await expect(page.getByText(/^[1-9][\d.]* luminarias en el sistema$/)).toBeVisible()
  const buscador = page.getByPlaceholder('Buscar luminaria por número…')
  await buscador.fill(String(id))
  await buscador.press('Enter')
  await expect(page.getByText(`Luminaria #${id}`).first()).toBeVisible()
}

test.describe('Mapa público', () => {
  test('sin sesión, "/" muestra el mapa con los botones Ingresar y Registrarse', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByText(/luminarias en el sistema$/)).toBeVisible()

    const acceso = page.getByRole('navigation', { name: 'Acceso' })
    await acceso.getByRole('link', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL(/\/login/)

    await page.goto('/')
    await page.getByRole('navigation', { name: 'Acceso' }).getByRole('link', { name: 'Registrarse' }).click()
    await expect(page).toHaveURL(/\/registro$/)
  })

  test('en la API solo el mapa es público', async () => {
    const anonimo = await crearContexto.newContext({ baseURL: `${API_URL}/` })
    expect((await anonimo.get('luminarias/mapa')).status()).toBe(200)
    expect((await anonimo.get('luminarias')).status()).toBe(401)
    expect((await anonimo.get('luminarias/1')).status()).toBe(401)
    expect((await anonimo.get('luminarias/1/detalle')).status()).toBe(401)
    expect((await anonimo.get('reclamos')).status()).toBe(401)
    await anonimo.dispose()
  })

  test('los usuarios con sesión van a su inicio según el rol', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/')
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
    await vecino.dispose()

    const admin = await Api.admin()
    await page.evaluate(() => localStorage.clear())
    await entrarCon(page, admin, '/')
    await expect(page).toHaveURL(/\/admin\/mapa$/)
    await admin.dispose()
  })

  test('al reclamar sin sesión pide ingresar y, tras hacerlo, vuelve al reclamo de la misma luminaria', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    const luminariaId = luminariaAlAzar()
    await seleccionarLuminaria(page, luminariaId)

    await page.getByRole('button', { name: 'Reportar un problema' }).click()
    const pedido = page.getByRole('dialog', { name: 'Ingresá para reportar' })
    await expect(pedido).toContainText(`#${luminariaId}`)
    await pedido.getByRole('link', { name: 'Ingresar' }).click()

    await page.getByLabel('DNI').fill(String(vecino.sesion.dni))
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(new RegExp(`/vecino/reclamo/nuevo/${luminariaId}$`))
    await expect(page.getByText(`Luminaria #${luminariaId}`).first()).toBeVisible()
    await vecino.dispose()
  })

  test('al reclamar sin sesión también se puede registrar y volver al reclamo de la misma luminaria', async ({ page }) => {
    const luminariaId = luminariaAlAzar()
    const dni = dniUnico()
    await seleccionarLuminaria(page, luminariaId)

    await page.getByRole('button', { name: 'Reportar un problema' }).click()
    await page.getByRole('dialog', { name: 'Ingresá para reportar' }).getByRole('link', { name: 'Registrarse' }).click()
    await expect(page).toHaveURL(/\/registro$/)

    await page.getByLabel('Nombre y apellido').fill('Vecino del mapa')
    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Email').fill(`mapa.${dni}@e2e.local`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByLabel('Repetir contraseña').fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(page.getByText('Cuenta creada. Ya podés ingresar.')).toBeVisible()
    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(new RegExp(`/vecino/reclamo/nuevo/${luminariaId}$`))
  })

  test('en el celular "/" muestra el mapa y Ingresar abre el formulario @mobile', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Tocá una luminaria para reportar un problema')).toBeVisible()
    await page.getByRole('navigation', { name: 'Acceso' }).getByRole('link', { name: 'Ingresar' }).click()
    await expect(page.getByRole('dialog', { name: 'Ingresar' })).toBeVisible()
  })
})
