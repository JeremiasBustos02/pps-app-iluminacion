import { expect, test } from '@playwright/test'
import { Api, dniUnico, entrarCon, PASSWORD_PRUEBA, sufijo } from './utils'

let admin: Api

test.beforeAll(async () => {
  admin = await Api.admin()
})

test.afterAll(async () => {
  await admin.dispose()
})

async function abrir(page: import('@playwright/test').Page) {
  await entrarCon(page, admin, '/admin/cuadrillas')
  await expect(page.getByRole('heading', { name: 'Cuadrillas' })).toBeVisible()
}

const tarjeta = (page: import('@playwright/test').Page, nombre: string) =>
  page.getByTestId('cuadrilla').filter({ hasText: nombre })

test('asigna un técnico existente y pide confirmación si estaba en otra cuadrilla', async ({ page }) => {
  const origen = await admin.crearCuadrilla()
  const destino = await admin.crearCuadrilla()
  const libre = await admin.crearUsuario({ nombre: `Libre ${sufijo()}`, rol: 'TECNICO' })
  const ocupado = await admin.crearUsuario({ nombre: `Ocupado ${sufijo()}`, rol: 'TECNICO', cuadrillaId: origen.id })
  await abrir(page)

  // Sin cuadrilla previa: se asigna directo, sin advertencia
  await tarjeta(page, destino.nombre).getByRole('button', { name: 'Asignar técnico' }).click()
  const modal = page.getByRole('dialog', { name: `Asignar técnico · ${destino.nombre}` })
  await modal.getByLabel('Técnico').selectOption(String(libre.id))
  await expect(modal.getByRole('alert')).toBeHidden()
  await modal.getByRole('button', { name: 'Asignar', exact: true }).click()
  await expect(modal).toBeHidden()
  await expect(tarjeta(page, destino.nombre)).toContainText(libre.nombre)

  // En otra cuadrilla: muestra cuál y exige confirmar
  await tarjeta(page, destino.nombre).getByRole('button', { name: 'Asignar técnico' }).click()
  await modal.getByLabel('Técnico').selectOption(String(ocupado.id))
  await expect(modal.getByRole('alert')).toContainText(origen.nombre)
  await modal.getByRole('button', { name: 'Confirmar y mover' }).click()
  await expect(modal).toBeHidden()

  await expect(tarjeta(page, destino.nombre)).toContainText(ocupado.nombre)
  await expect(tarjeta(page, origen.nombre)).not.toContainText(ocupado.nombre)
})

test('crea un técnico nuevo asignado a la cuadrilla', async ({ page }) => {
  const cuadrilla = await admin.crearCuadrilla()
  await abrir(page)

  const nombre = `Nuevo ${sufijo()}`
  const dni = dniUnico()
  await tarjeta(page, cuadrilla.nombre).getByRole('button', { name: 'Nuevo técnico' }).click()
  const modal = page.getByRole('dialog', { name: `Nuevo técnico · ${cuadrilla.nombre}` })

  // Rol y cuadrilla vienen fijos
  await expect(modal.getByLabel('Rol')).toBeDisabled()
  await expect(modal.getByLabel('Cuadrilla')).toBeDisabled()

  await modal.getByLabel('Nombre y apellido').fill(nombre)
  await modal.getByLabel('DNI').fill(String(dni))
  await modal.getByLabel('Email').fill(`tec.${dni}@e2e.local`)
  await modal.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
  await modal.getByRole('button', { name: 'Crear técnico' }).click()

  await expect(modal).toBeHidden()
  await expect(tarjeta(page, cuadrilla.nombre)).toContainText(nombre)

  // Las validaciones de Usuarios aplican: DNI repetido
  await tarjeta(page, cuadrilla.nombre).getByRole('button', { name: 'Nuevo técnico' }).click()
  await modal.getByLabel('Nombre y apellido').fill('Duplicado')
  await modal.getByLabel('DNI').fill(String(dni))
  await modal.getByLabel('Email').fill(`dup.${dniUnico()}@e2e.local`)
  await modal.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
  await modal.getByRole('button', { name: 'Crear técnico' }).click()
  await expect(modal).toContainText(`El DNI ya se encuentra registrado: ${dni}`)
})

test('quita un técnico con confirmación sin darlo de baja', async ({ page }) => {
  const cuadrilla = await admin.crearCuadrilla()
  const tecnico = await admin.crearUsuario({ nombre: `Quitable ${sufijo()}`, rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  await abrir(page)

  const fila = tarjeta(page, cuadrilla.nombre).getByTestId('tecnico').filter({ hasText: tecnico.nombre })
  await fila.getByRole('button', { name: 'Quitar' }).click()
  const confirmar = page.getByRole('dialog', { name: 'Quitar técnico' })
  await confirmar.getByRole('button', { name: 'Cancelar' }).click()
  await expect(fila).toBeVisible()

  await fila.getByRole('button', { name: 'Quitar' }).click()
  await confirmar.getByRole('button', { name: 'Quitar' }).click()
  await expect(fila).toBeHidden()
  await expect(page.getByTestId('aviso')).toContainText(`${tecnico.nombre} fue quitado de ${cuadrilla.nombre}.`)

  // El usuario sigue activo: puede iniciar sesión
  const sesion = await Api.login(tecnico.dni, PASSWORD_PRUEBA)
  expect(sesion.sesion.rol).toBe('TECNICO')
  await sesion.dispose()
})

test('al dar de baja una cuadrilla se nombran los técnicos que quedan sin cuadrilla', async ({ page }) => {
  const cuadrilla = await admin.crearCuadrilla()
  const ana = await admin.crearUsuario({ nombre: `Ana ${sufijo()}`, rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  const beto = await admin.crearUsuario({ nombre: `Beto ${sufijo()}`, rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  await abrir(page)

  const baja = page.getByRole('dialog', { name: 'Dar de baja cuadrilla' })
  await tarjeta(page, cuadrilla.nombre).getByRole('button', { name: 'Dar de baja' }).click()
  await expect(baja).toContainText(`Sus 2 técnicos (${ana.nombre}, ${beto.nombre}) quedarán sin cuadrilla.`)
  await expect(baja).not.toContainText('[object Object]')
  await baja.getByRole('button', { name: 'Cancelar' }).click()

  await tarjeta(page, cuadrilla.nombre).getByTestId('tecnico').filter({ hasText: beto.nombre }).getByRole('button', { name: 'Quitar' }).click()
  await page.getByRole('dialog', { name: 'Quitar técnico' }).getByRole('button', { name: 'Quitar' }).click()
  await tarjeta(page, cuadrilla.nombre).getByRole('button', { name: 'Dar de baja' }).click()
  await expect(baja).toContainText(`Su técnico (${ana.nombre}) quedará sin cuadrilla.`)
  await baja.getByRole('button', { name: 'Dar de baja' }).click()
  await expect(tarjeta(page, cuadrilla.nombre)).toHaveCount(0)
})
