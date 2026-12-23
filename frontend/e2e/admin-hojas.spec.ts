import { expect, test, type Page } from '@playwright/test'
import { Api, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA, sufijo } from './utils'

let admin: Api
let cuadrilla: { id: number; nombre: string }

test.beforeAll(async () => {
  admin = await Api.admin()
})
// Cada test mira solo las hojas de su cuadrilla
test.beforeEach(async () => {
  cuadrilla = await admin.crearCuadrilla()
})
test.afterAll(() => admin?.dispose())

const aviso = (page: Page, texto: string) => page.getByTestId('aviso').filter({ hasText: texto })
const cantidad = (page: Page) => page.getByRole('main').getByRole('status')
const seleccionados = (page: Page) => page.getByRole('region', { name: /^Reclamos seleccionados/ })
const casilla = (page: Page, numero: string) => page.getByRole('checkbox', { name: new RegExp(`Seleccionar ${numero}`) })
const confirmar = (page: Page) => page.getByRole('button', { name: 'Confirmar hoja de ruta' })
const dia = (dias: number) => {
  const d = new Date()
  d.setDate(d.getDate() + dias)
  return d.toLocaleDateString('sv-SE') // AAAA-MM-DD en hora local
}

/** Un vecino con nombre único, para encontrar solo sus reclamos. */
async function vecinoCon(reclamos: number) {
  const nombre = `Vecina ${sufijo()}`
  const vecino = await Api.registrarVecino(nombre)
  const creados: { id: number; numeroSeguimiento: string }[] = []
  for (let i = 0; i < reclamos; i++) creados.push(await vecino.crearReclamo(luminariaAlAzar()))
  await vecino.dispose()
  return { nombre, reclamos: creados }
}

const crearHoja = (reclamoIds: number[], fecha = dia(0)) =>
  admin.post<{ id: number }>('hojas-de-ruta/con-reclamos', { cuadrillaId: cuadrilla.id, fecha, reclamoIds })

test('del listado a la hoja, de ahí al reclamo, y vuelve conservando los filtros', async ({ page }) => {
  const { reclamos: [resuelto, pendiente] } = await vecinoCon(2)
  const hoja = await crearHoja([resuelto.id, pendiente.id])
  await admin.cambiarEstado(resuelto.id, 'ESPERA_EDEA')
  await admin.post(`reclamos/${resuelto.id}/respuesta-edea`, { resuelto: true })
  await admin.post('hojas-de-ruta', { cuadrilla: { id: cuadrilla.id }, fecha: `${dia(-4)}T08:00:00` })

  await entrarCon(page, admin, '/admin/mapa')
  await page.getByRole('link', { name: 'Hojas de ruta' }).click()
  await page.getByLabel('Cuadrilla').selectOption({ label: cuadrilla.nombre })
  await expect(cantidad(page)).toHaveText('2 hojas de ruta')
  // Primero la más nueva
  const primera = page.getByRole('row').nth(1)
  await expect(primera).toContainText(`Hoja #${hoja.id}`)
  await expect(primera).toContainText('Vigente')
  await expect(primera).toContainText('1 sin terminar')

  const deHoy = page.getByRole('button', { name: 'De hoy en adelante' })
  await deHoy.click()
  await expect(deHoy).toHaveAttribute('aria-pressed', 'true')
  await expect(cantidad(page)).toHaveText('1 hoja de ruta')

  await page.getByRole('link', { name: `Hoja #${hoja.id}` }).click()
  await expect(page.getByRole('heading', { name: `Hoja de ruta #${hoja.id}`, level: 1 })).toBeVisible()
  await expect(page.getByText('2 reclamos · 1 sin terminar')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: resuelto.numeroSeguimiento })).toContainText('Resuelto')

  await page.getByRole('link', { name: pendiente.numeroSeguimiento }).click()
  await expect(page.getByRole('heading', { name: 'Qué se puede hacer' })).toBeVisible()
  await page.getByRole('link', { name: `Volver a la hoja #${hoja.id}` }).click()
  await expect(page).toHaveURL(new RegExp(`/admin/hojas-de-ruta/${hoja.id}$`))

  await page.goBack()
  await page.goBack()
  await page.getByRole('link', { name: 'Volver a hojas de ruta' }).click()
  await expect(page.getByLabel('Cuadrilla')).toHaveValue(String(cuadrilla.id))
  await expect(cantidad(page)).toHaveText('1 hoja de ruta')
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page.getByLabel('Cuadrilla')).toHaveValue('')
})

test('el listado avanza de página y avisa cuando no hay nada', async ({ page }) => {
  for (let i = 0; i < 21; i++) await admin.post('hojas-de-ruta', { cuadrilla: { id: cuadrilla.id }, fecha: `${dia(-i)}T08:00:00` })
  await entrarCon(page, admin, `/admin/hojas-de-ruta?cuadrilla=${cuadrilla.id}`)
  await expect(cantidad(page)).toHaveText('21 hojas de ruta')
  await expect(page.getByRole('row')).toHaveCount(1 + 20)
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText('Página 2 de 2')).toBeVisible()
  await expect(page.getByRole('row')).toHaveCount(1 + 1)

  await page.getByLabel('Desde').fill(dia(30))
  await expect(page.getByText('Ninguna hoja de ruta coincide con los filtros.')).toBeVisible()
})

test('arma una hoja eligiendo reclamos de distintas páginas y búsquedas', async ({ page }) => {
  const { nombre, reclamos } = await vecinoCon(21)
  const otra = await vecinoCon(1)
  await entrarCon(page, admin, '/admin/hojas-de-ruta/nueva')
  const buscar = page.getByLabel('Buscar reclamos')
  await buscar.fill(nombre)
  await expect(page.getByRole('heading', { name: 'Reclamos para asignar (21)' })).toBeVisible()

  await casilla(page, reclamos[0].numeroSeguimiento).check()
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await casilla(page, reclamos[20].numeroSeguimiento).check()
  await buscar.fill(otra.nombre)
  await casilla(page, otra.reclamos[0].numeroSeguimiento).check()

  // Lo elegido en las otras páginas sigue elegido, y se puede quitar sin volver a buscarlo
  await expect(seleccionados(page)).toContainText('Reclamos seleccionados (3)')
  await expect(seleccionados(page)).toContainText('2 no están en la página que ves.')
  await page.getByRole('button', { name: `Quitar ${reclamos[20].numeroSeguimiento}` }).click()
  await expect(confirmar(page)).toBeDisabled()
  await page.getByLabel('Cuadrilla asignada').selectOption({ label: cuadrilla.nombre })
  await page.getByLabel('Fecha programada').fill(dia(2))
  await confirmar(page).click()

  await expect(aviso(page, `para ${cuadrilla.nombre} con 2 reclamos.`)).toBeVisible()
  await expect(page).toHaveURL(/\/admin\/hojas-de-ruta\/\d+$/)
  await expect(page.getByRole('row')).toHaveCount(1 + 2)
  for (const r of [reclamos[0], otra.reclamos[0]]) {
    await expect(page.getByRole('row').filter({ hasText: r.numeroSeguimiento })).toContainText('Asignado')
  }
})

test('"Seleccionar todos" marca y desmarca solo la página que se ve', async ({ page }) => {
  const { nombre } = await vecinoCon(21)
  await entrarCon(page, admin, '/admin/hojas-de-ruta/nueva')
  await page.getByLabel('Buscar reclamos').fill(nombre)
  await expect(page.getByRole('heading', { name: 'Reclamos para asignar (21)' })).toBeVisible()
  const todos = page.getByLabel('Seleccionar todos los de esta página')
  await todos.check()
  await expect(seleccionados(page)).toContainText('Reclamos seleccionados (20)')
  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(todos).not.toBeChecked()
  await todos.check()
  await expect(seleccionados(page)).toContainText('Reclamos seleccionados (21)')
  await todos.uncheck()
  await expect(seleccionados(page)).toContainText('Reclamos seleccionados (20)')
})

test('si otra persona asignó el reclamo antes, dice cuál y no crea la hoja', async ({ page }) => {
  const { nombre, reclamos: [libre, ganado] } = await vecinoCon(2)
  await entrarCon(page, admin, '/admin/hojas-de-ruta/nueva')
  await page.getByLabel('Buscar reclamos').fill(nombre)
  await casilla(page, libre.numeroSeguimiento).check()
  await casilla(page, ganado.numeroSeguimiento).check()
  await page.getByLabel('Cuadrilla asignada').selectOption({ label: cuadrilla.nombre })
  const { id: deOtro } = await admin.post<{ id: number }>('hojas-de-ruta/con-reclamos', {
    cuadrillaId: (await admin.crearCuadrilla()).id,
    fecha: dia(0),
    reclamoIds: [ganado.id],
  })

  await confirmar(page).click()
  await expect(page.getByText(`No se creó la hoja: ${ganado.numeroSeguimiento} ya está en otra hoja vigente`)).toBeVisible()
  await expect(casilla(page, ganado.numeroSeguimiento)).toHaveCount(0)
  const { total } = await admin.get<{ total: number }>(`hojas-de-ruta?cuadrillaId=${cuadrilla.id}`)
  expect(total).toBe(0)

  // Sin ese, sale; y la hoja del otro sigue como estaba
  await page.getByRole('button', { name: `Quitar ${ganado.numeroSeguimiento}` }).click()
  await confirmar(page).click()
  await expect(aviso(page, 'con 1 reclamo.')).toBeVisible()
  const { hoja } = await admin.get<{ hoja: { reclamos: number } }>(`hojas-de-ruta/${deOtro}`)
  expect(hoja.reclamos).toBe(1)
})

test('un reclamo que ya no se puede asignar no queda elegido al llegar desde otra pantalla', async ({ page }) => {
  const { reclamos: [r] } = await vecinoCon(1)
  await crearHoja([r.id])
  await entrarCon(page, admin, `/admin/hojas-de-ruta/nueva?reclamo=${r.id}`)
  await expect(aviso(page, `${r.numeroSeguimiento} no se puede asignar`)).toBeVisible()
  await expect(seleccionados(page)).toContainText('Reclamos seleccionados (0)')
})

test('una hoja vieja muestra a cuál pasó cada reclamo y cuál quedó sin atender', async ({ page }) => {
  const { reclamos: [reasignado, olvidado] } = await vecinoCon(2)
  await admin.asignarHoy(cuadrilla.id, reasignado.id, 3)
  await admin.asignarHoy(cuadrilla.id, olvidado.id, 3)
  const nueva = await crearHoja([reasignado.id])

  await entrarCon(page, admin, `/admin/reclamos/${reasignado.id}`)
  await page.getByRole('region', { name: 'Hojas de ruta' }).getByRole('link').last().click()
  const fila = page.getByRole('row').filter({ hasText: reasignado.numeroSeguimiento })
  await expect(fila).toContainText('Pasó a la hoja #' + nueva.id)
  await expect(page.getByText('1 reclamo · No queda nada pendiente')).toBeVisible()
  await fila.getByRole('link', { name: `hoja #${nueva.id}` }).click()
  await expect(page.getByRole('heading', { name: `Hoja de ruta #${nueva.id}`, level: 1 })).toBeVisible()
  await expect(page.getByText('1 reclamo · 1 sin terminar')).toBeVisible()

  await page.goto(`/admin/hojas-de-ruta?cuadrilla=${cuadrilla.id}&hasta=${dia(-1)}`)
  await expect(page.getByRole('row').filter({ hasText: 'Completa' })).toHaveCount(1)
  await page.getByRole('row').filter({ hasText: '1 sin terminar' }).getByRole('link').click()
  await expect(page.getByRole('row').filter({ hasText: olvidado.numeroSeguimiento })).toContainText('Sin atender')
})

test('al devolver un reclamo y dárselo a otra cuadrilla, queda solo en la hoja nueva', async ({ page }) => {
  const { reclamos: [r, companero] } = await vecinoCon(2)
  const otra = await admin.crearCuadrilla()
  const vieja = await crearHoja([r.id, companero.id])

  await entrarCon(page, admin, `/admin/hojas-de-ruta/${vieja.id}`)
  await page.getByRole('link', { name: r.numeroSeguimiento }).click()
  await page.getByRole('button', { name: 'Devolver a pendientes' }).click()
  const ventana = page.getByRole('dialog', { name: 'Devolver a pendientes' })
  await ventana.getByLabel('Motivo').fill('Lo toma otra cuadrilla')
  await ventana.getByRole('button', { name: 'Devolver a pendientes' }).click()
  await expect(aviso(page, 'El reclamo volvió a pendientes.')).toBeVisible()
  await expect(page.getByText('Lo toma otra cuadrilla')).toBeVisible()
  await expect(page.getByText(`Quitado de la hoja de ruta #${vieja.id}`)).toBeVisible()
  await expect(page.getByText('Todavía no estuvo en ninguna.')).toBeVisible()

  await page.getByRole('link', { name: 'Asignar a una hoja de ruta' }).click()
  await page.getByLabel('Cuadrilla asignada').selectOption({ label: otra.nombre })
  await confirmar(page).click()
  await expect(aviso(page, `para ${otra.nombre} con 1 reclamo.`)).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: r.numeroSeguimiento })).toContainText('Asignado')

  await page.goto(`/admin/hojas-de-ruta/${vieja.id}`)
  await expect(page.getByText('1 reclamo · 1 sin terminar')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: companero.numeroSeguimiento })).toBeVisible()
  await expect(page.getByText(r.numeroSeguimiento)).toHaveCount(0)

  // Lo mismo ve cada técnico en su hoja de hoy
  for (const [c, suyo, ajeno] of [[cuadrilla, companero, r], [otra, r, companero]] as const) {
    const { dni } = await admin.crearUsuario({ nombre: `Técnico ${sufijo()}`, rol: 'TECNICO', cuadrillaId: c.id })
    const tecnico = await Api.login(dni, PASSWORD_PRUEBA)
    const contexto = await page.context().browser()!.newContext()
    const pantalla = await contexto.newPage()
    await entrarCon(pantalla, tecnico, new URL('/tecnico/hoja-de-ruta', page.url()).href)
    await expect(pantalla.getByRole('article').filter({ hasText: suyo.numeroSeguimiento })).toBeVisible()
    await expect(pantalla.getByRole('article').filter({ hasText: ajeno.numeroSeguimiento })).toHaveCount(0)
    await contexto.close()
    await tecnico.dispose()
  }
})

test('una hoja inexistente avisa y deja volver', async ({ page }) => {
  await entrarCon(page, admin, '/admin/hojas-de-ruta/999999999')
  await expect(page.getByText('No encontramos esa hoja de ruta')).toBeVisible()
  await page.getByRole('link', { name: 'Volver a hojas de ruta' }).click()
  await expect(page.getByRole('heading', { name: 'Hojas de ruta', level: 1 })).toBeVisible()
})

test('en el celular se ven tarjetas, sin desbordar, y se arma una hoja @mobile', async ({ page }) => {
  const { nombre, reclamos: [r] } = await vecinoCon(1)
  const sinDesborde = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  await entrarCon(page, admin, '/admin/hojas-de-ruta')
  await page.getByRole('link', { name: 'Nueva hoja' }).click()
  await page.getByLabel('Buscar reclamos').fill(nombre)
  await casilla(page, r.numeroSeguimiento).check()
  await page.getByLabel('Cuadrilla asignada').selectOption({ label: cuadrilla.nombre })
  expect(await sinDesborde()).toBe(true)
  for (const control of [confirmar(page), page.getByRole('button', { name: `Quitar ${r.numeroSeguimiento}` })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  await confirmar(page).click()

  await expect(page.getByText('1 reclamo · 1 sin terminar')).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
  await expect(page.getByRole('listitem').filter({ hasText: r.numeroSeguimiento })).toContainText('Asignado')
  expect(await sinDesborde()).toBe(true)

  await page.goto(`/admin/hojas-de-ruta?cuadrilla=${cuadrilla.id}`)
  const tarjeta = page.getByRole('listitem').filter({ hasText: cuadrilla.nombre })
  await expect(tarjeta).toContainText('Vigente')
  expect(await sinDesborde()).toBe(true)
  // Toda la tarjeta se puede tocar
  await tarjeta.click({ position: { x: 20, y: 15 } })
  await expect(page).toHaveURL(/\/admin\/hojas-de-ruta\/\d+$/)
})
