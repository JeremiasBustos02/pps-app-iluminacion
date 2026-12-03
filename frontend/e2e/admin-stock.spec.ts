import { expect, test } from '@playwright/test'
import { Api, entrarCon, sufijo } from './utils'

let admin: Api

test.beforeAll(async () => {
  admin = await Api.admin()
})

test.afterAll(async () => {
  await admin.dispose()
})

test('da de alta un material y registra ingresos y egresos', async ({ page }) => {
  const nombre = `Fotocontrol E2E ${sufijo()}`
  await entrarCon(page, admin, '/admin/stock')

  await page.getByRole('button', { name: 'Alta de material' }).click()
  const alta = page.getByRole('dialog', { name: 'Alta de material' })
  await alta.getByLabel('Nombre').fill(nombre)
  await alta.getByLabel('Stock inicial').fill('3')
  await alta.getByLabel('Precio unitario').fill('4500')
  await alta.getByRole('button', { name: 'Guardar material' }).click()

  await expect(page.getByTestId('aviso')).toContainText(`Material ${nombre} dado de alta.`)
  const fila = page.getByRole('row', { name: new RegExp(nombre) })
  await expect(fila).toContainText('3')
  await expect(fila).toContainText('Bajo')

  // Ingreso: pasa de 3 a 13 y deja de estar en stock bajo
  await fila.getByRole('button', { name: 'Ingreso' }).click()
  const ingreso = page.getByRole('dialog', { name: `Ingreso · ${nombre}` })
  await ingreso.getByLabel('Cantidad').fill('10')
  await ingreso.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(page.getByTestId('aviso').last()).toContainText('Stock actual: 13')
  await expect(fila).toContainText('13')
  await expect(fila).toContainText('OK')

  // Egreso: baja a 9
  await fila.getByRole('button', { name: 'Egreso' }).click()
  const egreso = page.getByRole('dialog', { name: `Egreso · ${nombre}` })
  await egreso.getByLabel('Cantidad').fill('4')
  await egreso.getByRole('button', { name: 'Registrar movimiento' }).click()
  await expect(fila).toContainText('9')

  // El backend refleja el mismo stock
  const materiales = await admin.get<{ nombre: string; cantidad: number }[]>('materiales')
  expect(materiales.find((m) => m.nombre === nombre)?.cantidad).toBe(9)
})

test('no permite un egreso mayor al stock disponible', async ({ page }) => {
  const material = await admin.crearMaterial(`Balasto E2E ${sufijo()}`, 2)
  await entrarCon(page, admin, '/admin/stock')

  const fila = page.getByRole('row', { name: new RegExp(material.nombre) })
  await fila.getByRole('button', { name: 'Egreso' }).click()
  const egreso = page.getByRole('dialog', { name: `Egreso · ${material.nombre}` })
  await egreso.getByLabel('Cantidad').fill('5')
  await egreso.getByRole('button', { name: 'Registrar movimiento' }).click()

  // La validación del formulario impide enviar: el modal sigue abierto y el stock no cambia
  await expect(egreso).toBeVisible()
  await expect(fila).toContainText('2')
  const materiales = await admin.get<{ id: number; cantidad: number }[]>('materiales')
  expect(materiales.find((m) => m.id === material.id)?.cantidad).toBe(2)
})
