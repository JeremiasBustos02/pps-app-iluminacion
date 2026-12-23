import { expect, test } from '@playwright/test'
import { Api, dniUnico, entrarCon, PASSWORD_PRUEBA, sufijo } from './utils'

let admin: Api
let cuadrilla: { id: number; nombre: string }

test.beforeAll(async () => {
  admin = await Api.admin()
  cuadrilla = await admin.crearCuadrilla()
})

test.afterAll(async () => {
  await admin.dispose()
})

test.beforeEach(async ({ page }) => {
  await entrarCon(page, admin, '/admin/usuarios')
  await expect(page.getByRole('heading', { name: 'Usuarios' })).toBeVisible()
})

test('crea un técnico asignado a una cuadrilla', async ({ page }) => {
  const nombre = `Técnico ${sufijo()}`
  const dni = dniUnico()

  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  const modal = page.getByRole('dialog', { name: 'Nuevo usuario' })
  await expect(modal.getByLabel('Nombre y apellido')).toBeFocused()

  await modal.getByLabel('Nombre y apellido').fill(nombre)
  await modal.getByLabel('DNI').fill(String(dni))
  await modal.getByLabel('Rol').selectOption('TECNICO')
  await modal.getByLabel('Cuadrilla').selectOption({ label: cuadrilla.nombre })
  await modal.getByLabel('Email').fill(`tec.${dni}@e2e.local`)

  const password = modal.getByLabel('Contraseña', { exact: true })
  await password.fill(PASSWORD_PRUEBA)
  await modal.getByRole('button', { name: 'Mostrar contraseña' }).click()
  await expect(password).toHaveAttribute('type', 'text')

  await modal.getByRole('button', { name: 'Crear usuario' }).click()

  await expect(modal).toBeHidden()
  await expect(page.getByTestId('aviso')).toContainText(`Usuario ${nombre} creado.`)
  const fila = page.getByRole('row', { name: new RegExp(nombre) })
  await expect(fila).toContainText(cuadrilla.nombre)
  await expect(fila).toContainText('Técnico')

  // El técnico creado puede iniciar sesión con la contraseña elegida
  const sesion = await Api.login(dni, PASSWORD_PRUEBA)
  expect(sesion.sesion.rol).toBe('TECNICO')
  await sesion.dispose()
})

test('el campo Cuadrilla solo aparece para técnicos', async ({ page }) => {
  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  const modal = page.getByRole('dialog', { name: 'Nuevo usuario' })
  await expect(modal.getByLabel('Cuadrilla')).toBeVisible()
  await modal.getByLabel('Rol').selectOption('VECINO')
  await expect(modal.getByLabel('Cuadrilla')).toBeHidden()

  // Escape cierra el modal sin guardar
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()
})

test('muestra un error legible si el DNI ya existe', async ({ page }) => {
  const existente = await admin.crearUsuario({ nombre: `Existente ${sufijo()}`, rol: 'VECINO' })

  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  const modal = page.getByRole('dialog', { name: 'Nuevo usuario' })
  await modal.getByLabel('Nombre y apellido').fill('Duplicado')
  await modal.getByLabel('DNI').fill(String(existente.dni))
  await modal.getByLabel('Email').fill(`dup.${dniUnico()}@e2e.local`)
  await modal.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
  await modal.getByRole('button', { name: 'Crear usuario' }).click()

  await expect(modal).toContainText(`El DNI ya se encuentra registrado: ${existente.dni}`)
  await expect(modal).toBeVisible()
})

test('explica qué tiene de malo un DNI o un email que no son válidos', async ({ page }) => {
  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  const modal = page.getByRole('dialog', { name: 'Nuevo usuario' })
  const dni = modal.getByLabel('DNI')
  const email = modal.getByLabel('Email')
  const crear = modal.getByRole('button', { name: 'Crear usuario' })

  await modal.getByLabel('Nombre y apellido').fill('Con Errores')
  await modal.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
  await dni.fill('123')
  await email.fill('a@b')
  await expect(dni).toHaveAccessibleDescription('El DNI no es válido. Tiene que tener 7 u 8 números.')
  await email.blur()
  await expect(email).toHaveAccessibleDescription(/^El email no es válido/)
  await expect(crear).toBeDisabled()

  await dni.fill(String(dniUnico()))
  await email.fill('nombre@e2e.local')
  await expect(crear).toBeEnabled()
})

test('edita un usuario y valida el email duplicado', async ({ page }) => {
  const otro = await admin.crearUsuario({ nombre: `Otro ${sufijo()}`, rol: 'VECINO' })
  const editado = await admin.crearUsuario({ nombre: `Editable ${sufijo()}`, rol: 'VECINO' })
  await page.reload()

  await page.getByRole('row', { name: new RegExp(editado.nombre) }).getByRole('button', { name: 'Editar' }).click()
  const modal = page.getByRole('dialog', { name: `Editar · ${editado.nombre}` })

  // Email de otro usuario: mensaje claro, no el error SQL
  await modal.getByLabel('Email').fill(otro.email)
  await modal.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(modal).toContainText(`El email ya se encuentra registrado: ${otro.email}`)
  await expect(modal).not.toContainText('duplicate key')

  const nuevoNombre = `${editado.nombre} (editado)`
  await modal.getByLabel('Email').fill(editado.email)
  await modal.getByLabel('Nombre y apellido').fill(nuevoNombre)
  await modal.getByRole('button', { name: 'Guardar cambios' }).click()

  await expect(modal).toBeHidden()
  await expect(page.getByTestId('aviso')).toContainText(`Cambios de ${nuevoNombre} guardados.`)
  await expect(page.getByRole('row', { name: new RegExp(nuevoNombre.replace(/[()]/g, '\\$&')) })).toBeVisible()

  // Dejar la contraseña vacía no la cambia
  const sesion = await Api.login(editado.dni, PASSWORD_PRUEBA)
  await sesion.dispose()
})

test('busca y filtra por rol', async ({ page }) => {
  const marca = sufijo()
  const tecnico = await admin.crearUsuario({ nombre: `Buscable ${marca}`, rol: 'TECNICO' })
  await page.reload()

  await page.getByLabel('Buscar usuarios').fill(marca)
  await expect(page.getByRole('row')).toHaveCount(2) // encabezado + 1
  await expect(page.getByRole('row', { name: new RegExp(tecnico.nombre) })).toBeVisible()

  await page.getByLabel('Filtrar por rol').selectOption('VECINO')
  await expect(page.getByText('Ningún usuario coincide con el filtro.')).toBeVisible()

  await page.getByLabel('Buscar usuarios').fill(String(tecnico.dni))
  await page.getByLabel('Filtrar por rol').selectOption('TODOS')
  await expect(page.getByRole('row', { name: new RegExp(tecnico.nombre) })).toBeVisible()
})

test('da de baja un usuario previa confirmación', async ({ page }) => {
  const usuario = await admin.crearUsuario({ nombre: `Para baja ${sufijo()}`, rol: 'VECINO' })
  await page.reload()

  const fila = page.getByRole('row', { name: new RegExp(usuario.nombre) })
  await fila.getByRole('button', { name: 'Dar de baja' }).click()

  const confirmar = page.getByRole('dialog', { name: 'Dar de baja usuario' })
  await expect(confirmar).toContainText(usuario.nombre)
  await confirmar.getByRole('button', { name: 'Cancelar' }).click()
  await expect(fila).toBeVisible()

  await fila.getByRole('button', { name: 'Dar de baja' }).click()
  await confirmar.getByRole('button', { name: 'Dar de baja' }).click()

  await expect(page.getByTestId('aviso')).toContainText(`${usuario.nombre} fue dado de baja.`)
  await expect(fila).toBeHidden()
})

test('el administrador no puede darse de baja a sí mismo', async ({ page }) => {
  const fila = page.getByRole('row', { name: /\(vos\)/ })
  const baja = fila.getByRole('button', { name: 'Dar de baja' })
  await expect(baja).toBeDisabled()
  await expect(baja).toHaveAttribute('title', 'No podés darte de baja a vos mismo')
})
