import { expect, request as crearContexto, test, type Page } from '@playwright/test'
import { Api, dniUnico, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA } from './utils'

const API_URL = process.env.E2E_API_URL ?? 'http://localhost:8080/api'

/** Si la luz ya tenía un reclamo de otro test, el botón cambia de nombre. */
const reportar = (page: Page) => page.getByRole('button', { name: /^(Reportar esta luz|Es otro problema)$/ })

/** Busca la luminaria por número en el mapa público y abre su tarjeta. */
async function seleccionarLuminaria(page: Page, id: number) {
  await page.goto('/')
  // Buscar antes de que lleguen las luminarias no encuentra nada: este botón se habilita cuando ya están
  await expect(page.getByRole('button', { name: 'Usar mi ubicación' })).toBeEnabled()
  const buscador = page.getByLabel('Buscar calle y altura, esquina o número de luminaria')
  await buscador.fill(String(id))
  await buscador.press('Enter')
  await expect(page.getByText(`Luminaria #${id}`).first()).toBeVisible()
}

test.describe('Mapa público', () => {
  test('sin sesión, "/" muestra el mapa con los botones Ingresar y Registrarse', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('mapa')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Alumbrado de Lobería, ir al inicio' })).toBeVisible()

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

    await reportar(page).click()
    const pedido = page.getByRole('dialog', { name: 'Ingresá para reportar' })
    await expect(pedido).toContainText('Después seguís con esta misma luz.')
    await pedido.getByRole('link', { name: 'Ingresar' }).click()

    await page.getByLabel('DNI').fill(String(vecino.sesion.dni))
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(new RegExp(`/vecino/reclamo/nuevo/${luminariaId}$`))
    await expect(page.getByRole('heading', { name: '¿Qué pasa con la luz?' })).toBeVisible()
    await vecino.dispose()
  })

  test('al reclamar sin sesión también se puede registrar y volver al reclamo de la misma luminaria', async ({ page }) => {
    const luminariaId = luminariaAlAzar()
    const dni = dniUnico()
    await seleccionarLuminaria(page, luminariaId)

    await reportar(page).click()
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

  test('en el celular "/" muestra el mapa con una sola acción, e Ingresar lleva también al registro @mobile', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByText('Tocá la luz que no anda')).toBeVisible()
    const acceso = page.getByRole('navigation', { name: 'Acceso' }).getByRole('link')
    await expect(acceso.filter({ visible: true })).toHaveText(['Ingresar'])
    await acceso.filter({ hasText: 'Ingresar' }).click()
    const ingreso = page.getByRole('dialog', { name: 'Ingresar' })
    await expect(ingreso).toBeVisible()
    await ingreso.getByRole('link', { name: 'Registrate' }).click()
    await expect(page).toHaveURL(/\/registro$/)
  })
})
