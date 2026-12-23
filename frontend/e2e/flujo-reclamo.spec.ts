import { expect, test } from '@playwright/test'
import { archivoJpg, fotoDePrueba } from './fotos'
import { Api, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA } from './utils'

/**
 * Recorrido completo de un reclamo entre los tres roles:
 * vecino lo crea → administrador lo asigna en una hoja de ruta → técnico lo repara → vecino lo ve resuelto.
 */
test.describe.serial('Flujo completo de un reclamo', () => {
  let admin: Api
  let vecino: Api
  let tecnico: Api
  let cuadrilla: { id: number; nombre: string }
  const luminariaId = luminariaAlAzar()
  let numero = ''

  test.beforeAll(async () => {
    admin = await Api.admin()
    cuadrilla = await admin.crearCuadrilla()
    const t = await admin.crearUsuario({ nombre: 'Técnico Flujo', rol: 'TECNICO', cuadrillaId: cuadrilla.id })
    tecnico = await Api.login(t.dni, PASSWORD_PRUEBA)
    vecino = await Api.registrarVecino('Vecina Flujo')
  })

  test.afterAll(async () => {
    await Promise.all([admin, vecino, tecnico].map((a) => a?.dispose()))
  })

  test('el vecino crea el reclamo y recibe su número de seguimiento', async ({ page }) => {
    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaId}`)
    await page.getByRole('button', { name: 'Luz apagada o quemada', exact: true }).click()
    await page.getByLabel('¿Qué viste?').fill('Frente a la plaza, prueba E2E')
    await page.getByLabel('Elegir de la galería').setInputFiles(archivoJpg(await fotoDePrueba(page)))
    await expect(page.getByRole('img', { name: 'Foto 1 a enviar' })).toBeVisible()
    await page.getByRole('button', { name: 'Enviar', exact: true }).click()

    await expect(page).toHaveURL(/\/vecino\/reclamo\/confirmacion$/)
    const textoNumero = page.getByText(/REC-\d{4}-\d{5}/).first()
    await expect(textoNumero).toBeVisible()
    numero = (await textoNumero.textContent())!.match(/REC-\d{4}-\d{5}/)![0]

    await page.getByRole('button', { name: 'Ver mi reclamo' }).click()
    await expect(page).toHaveURL(/\/vecino\/reclamos$/)
    await expect(page.getByRole('listitem').filter({ hasText: numero })).toContainText('Pendiente')
  })

  test('el vecino encuentra el reclamo por número de seguimiento', async ({ page }) => {
    await entrarCon(page, vecino, '/vecino/reclamos')
    await page.getByLabel('Buscar por número de seguimiento').fill(numero.toLowerCase())
    await page.getByRole('button', { name: 'Buscar' }).click()
    await expect(page.locator('form').getByText(numero)).toBeVisible()
  })

  test('el administrador lo asigna a una hoja de ruta de hoy', async ({ page }) => {
    await entrarCon(page, admin, '/admin/hojas-de-ruta/nueva')
    await page.getByLabel('Buscar reclamos').fill(numero)
    const casilla = page.getByRole('checkbox', { name: new RegExp(`Seleccionar ${numero}`) })
    await casilla.check()
    await expect(page.getByRole('button', { name: `Quitar ${numero}` })).toBeVisible()

    await page.getByLabel('Cuadrilla asignada').selectOption({ label: cuadrilla.nombre })
    await page.getByRole('button', { name: 'Confirmar hoja de ruta' }).click()

    await expect(page.getByTestId('aviso')).toContainText(`para ${cuadrilla.nombre} con 1 reclamo.`)
    await expect(page).toHaveURL(/\/admin\/hojas-de-ruta\/\d+$/)
    // Ya asignado: deja de ofrecerse como pendiente
    await page.goto('/admin/hojas-de-ruta/nueva')
    await page.getByLabel('Buscar reclamos').fill(numero)
    await expect(page.getByText('Ningún reclamo coincide con los filtros.')).toBeVisible()

    const { items } = await admin.get<{ items: { estado: string }[] }>(`reclamos?texto=${numero}`)
    expect(items.map((r) => r.estado)).toEqual(['ASIGNADO'])
  })

  test('el técnico lo ve en su hoja del día y cierra la reparación', async ({ page }) => {
    await entrarCon(page, tecnico, '/tecnico/hoja-de-ruta')
    const tarjeta = page.getByRole('article').filter({ hasText: numero })
    // Los paneles internos siguen usando el nombre del catálogo
    await expect(tarjeta).toContainText('Luminaria apagada')
    await expect(tarjeta).toContainText('Frente a la plaza')

    await tarjeta.getByRole('link', { name: 'Ver detalle' }).click()
    await expect(page.getByRole('heading', { name: 'Luminaria apagada' })).toBeVisible()

    // La foto se pide con la sesión y llega a dibujarse
    const miniatura = page.getByRole('img', { name: 'Foto 1 del reclamo' })
    await expect(miniatura).toHaveJSProperty('naturalWidth', 320)
    await page.getByRole('button', { name: 'Ampliar foto 1' }).click()
    await expect(page.getByRole('img', { name: 'Foto 1 ampliada' })).toBeVisible()
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click()

    const cerrar = page.getByRole('button', { name: 'Cerrar reparación' })
    await expect(cerrar).toBeDisabled()
    await page.getByLabel('Observaciones').fill('Se reemplazó la lámpara. Prueba E2E.')
    await cerrar.click()

    await expect(page.getByText('Reparación cerrada. El reclamo quedó resuelto.')).toBeVisible()
    await page.getByRole('link', { name: 'Volver a hoja de ruta' }).last().click()
    await expect(page.getByRole('article').filter({ hasText: numero })).toContainText('Completado')
  })

  test('el vecino ve su reclamo resuelto', async ({ page }) => {
    await entrarCon(page, vecino, '/vecino/reclamos')
    const tarjeta = page.getByRole('listitem').filter({ hasText: numero })
    await expect(tarjeta).toContainText('Resuelto')
  })
})
