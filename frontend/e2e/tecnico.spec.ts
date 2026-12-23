import { expect, test } from '@playwright/test'
import { Api, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA } from './utils'

const SIN_CUADRILLA = 'Todavía no tenés cuadrilla. Avisale al administrador.'
const MAXIMO = 255

let admin: Api

test.beforeAll(async () => {
  admin = await Api.admin()
})

test.afterAll(async () => {
  await admin?.dispose()
})

test('sin cuadrilla, el técnico ve un aviso y no un error', async ({ page }) => {
  const { dni } = await admin.crearUsuario({ nombre: 'Técnico Sin Cuadrilla', rol: 'TECNICO' })
  const tecnico = await Api.login(dni, PASSWORD_PRUEBA)
  await entrarCon(page, tecnico, '/tecnico/hoja-de-ruta')
  await expect(page.getByText(SIN_CUADRILLA)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCount(0)

  // Tampoco rompe el detalle de un reclamo abierto por link
  const reclamo = await admin.crearReclamo(luminariaAlAzar())
  await page.goto(`/tecnico/reclamo/${reclamo.id}`)
  await expect(page.getByText(SIN_CUADRILLA)).toBeVisible()
  await tecnico.dispose()
})

test('el diagnóstico y el motivo tienen contador y tope, y el largo máximo se guarda bien', async ({ page }) => {
  const cuadrilla = await admin.crearCuadrilla()
  const { dni } = await admin.crearUsuario({ nombre: 'Técnico Límite', rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  const tecnico = await Api.login(dni, PASSWORD_PRUEBA)
  const reclamo = await admin.crearReclamo(luminariaAlAzar())
  await admin.asignarHoy(cuadrilla.id, reclamo.id)

  await entrarCon(page, tecnico, `/tecnico/reclamo/${reclamo.id}`)
  const observaciones = page.getByLabel('Observaciones')
  await expect(page.getByText(`0 de ${MAXIMO} caracteres`)).toBeVisible()
  await observaciones.fill('ñandú')
  await expect(observaciones).toHaveAccessibleDescription(`5 de ${MAXIMO} caracteres`)

  await page.getByRole('button', { name: 'Escalar / Reagendar' }).click()
  const escalar = page.getByRole('dialog', { name: 'Escalar / Reagendar' })
  await expect(escalar.getByText(`0 de ${MAXIMO} caracteres`)).toBeVisible()
  await escalar.getByRole('button', { name: 'Cerrar' }).click()

  // Escribir de más no pasa del tope
  await observaciones.fill('ñ'.repeat(MAXIMO - 1))
  await observaciones.press('End')
  await observaciones.pressSequentially('xyz')
  await expect(observaciones).toHaveValue('ñ'.repeat(MAXIMO - 1) + 'x')
  await expect(page.getByText(`${MAXIMO} de ${MAXIMO} caracteres`)).toBeVisible()
  await expect(page.getByText('Llegaste al máximo de caracteres.')).toBeAttached()

  await page.getByRole('button', { name: 'Cerrar reparación' }).click()
  await expect(page.getByText('Reparación cerrada. El reclamo quedó resuelto.')).toBeVisible()
  await tecnico.dispose()
})
