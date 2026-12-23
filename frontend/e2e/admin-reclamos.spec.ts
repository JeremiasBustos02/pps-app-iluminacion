import { expect, test, type Page } from '@playwright/test'
import { archivoJpg, fotoDePrueba } from './fotos'
import { Api, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA, sufijo } from './utils'

let admin: Api
let tecnico: Api
let cuadrilla: { id: number; nombre: string }

test.beforeAll(async () => {
  admin = await Api.admin()
  cuadrilla = await admin.crearCuadrilla()
  const { dni } = await admin.crearUsuario({ nombre: 'Técnico Reclamos', rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  tecnico = await Api.login(dni, PASSWORD_PRUEBA)
})

test.afterAll(async () => {
  await Promise.all([admin, tecnico].map((a) => a?.dispose()))
})

const aviso = (page: Page, texto: string) => page.getByTestId('aviso').filter({ hasText: texto })
const buscador = (page: Page) => page.getByLabel('Buscar reclamos')
const cantidad = (page: Page) => page.getByRole('main').getByRole('status')
const fila = (page: Page, numero: string) => page.getByRole('row').filter({ hasText: numero })

/** Un vecino con nombre único, para encontrar solo sus reclamos en la lista. */
async function vecinoCon(reclamos: number) {
  const nombre = `Vecina ${sufijo()}`
  const vecino = await Api.registrarVecino(nombre)
  const creados: { id: number; numeroSeguimiento: string }[] = []
  for (let i = 0; i < reclamos; i++) creados.push(await vecino.crearReclamo(luminariaAlAzar(), 1, 'Frente a la escuela'))
  await vecino.dispose()
  return { nombre, reclamos: creados }
}

async function abrirDetalle(page: Page, id: number) {
  await entrarCon(page, admin, `/admin/reclamos/${id}`)
  await expect(page.getByRole('heading', { name: 'Qué se puede hacer' })).toBeVisible()
}

test('busca, filtra por estado y al volver del detalle conserva los filtros', async ({ page }) => {
  const { nombre, reclamos: [abierto, rechazado] } = await vecinoCon(2)
  await admin.cambiarEstado(rechazado.id, 'RECHAZADO')

  await entrarCon(page, admin, '/admin/mapa')
  await page.getByRole('link', { name: 'Reclamos', exact: true }).click()
  await buscador(page).fill(nombre.toUpperCase())
  await expect(page).toHaveURL(/texto=VECINA/) // se busca un rato después de tipear
  // Al entrar solo se ven los abiertos
  await expect(cantidad(page)).toHaveText('1 reclamo')
  await expect(fila(page, abierto.numeroSeguimiento)).toContainText('Pendiente')

  await page.getByLabel('Estado').selectOption('TODOS')
  await expect(cantidad(page)).toHaveText('2 reclamos')
  await page.getByLabel('Estado').selectOption('RECHAZADO')
  await expect(cantidad(page)).toHaveText('1 reclamo')

  await page.getByRole('link', { name: rechazado.numeroSeguimiento }).click()
  await expect(page.getByText('El reclamo está terminado')).toBeVisible()
  await page.getByRole('link', { name: 'Volver a reclamos' }).click()
  await expect(buscador(page)).toHaveValue(nombre.toUpperCase())
  await expect(page.getByLabel('Estado')).toHaveValue('RECHAZADO')
  await expect(cantidad(page)).toHaveText('1 reclamo')

  await page.getByLabel('Cargados desde').fill('2020-01-01')
  await page.getByLabel('Hasta').fill('2020-01-02')
  await expect(page.getByText('Ningún reclamo coincide con los filtros.')).toBeVisible()
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(buscador(page)).toHaveValue('')
  await expect(page.getByLabel('Estado')).toHaveValue('ABIERTOS')
})

test('cambiar un filtro enseguida después de escribir conserva los dos', async ({ page }) => {
  const { nombre } = await vecinoCon(1)
  await entrarCon(page, admin, '/admin/reclamos')
  await expect(cantidad(page)).toHaveText(/reclamos?$/)
  await buscador(page).fill(nombre)
  await page.getByLabel('Estado').selectOption('TODOS')
  await expect(page).toHaveURL(/texto=Vecina/)
  await expect(page).toHaveURL(/estado=TODOS/)
  await expect(page.getByLabel('Estado')).toHaveValue('TODOS')
  await expect(cantidad(page)).toHaveText('1 reclamo')
})

test('avanza de página sin repetir reclamos', async ({ page }) => {
  const { nombre, reclamos } = await vecinoCon(21)
  await entrarCon(page, admin, `/admin/reclamos?texto=${encodeURIComponent(nombre)}`)
  await expect(cantidad(page)).toHaveText('21 reclamos')
  await expect(page.getByRole('row')).toHaveCount(1 + 20)
  // Primero los más antiguos
  await expect(page.getByRole('row').nth(1)).toContainText(reclamos[0].numeroSeguimiento)
  await expect(page.getByRole('button', { name: 'Anterior' })).toBeDisabled()

  await page.getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByText('Página 2 de 2')).toBeVisible()
  await expect(page.getByRole('row')).toHaveCount(1 + 1)
  await expect(fila(page, reclamos[20].numeroSeguimiento)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Siguiente' })).toBeDisabled()
})

test('el detalle muestra la foto, la observación y permite rechazar solo con motivo', async ({ page }) => {
  const nombre = `Vecina ${sufijo()}`
  const vecino = await Api.registrarVecino(nombre)
  const luminariaId = luminariaAlAzar()
  await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaId}`)
  await page.getByRole('button', { name: 'Luz apagada o quemada', exact: true }).click()
  await page.getByLabel('¿Qué viste?').fill('Hay un nido en el farol')
  await page.getByLabel('Elegir de la galería').setInputFiles(archivoJpg(await fotoDePrueba(page)))
  await page.getByRole('button', { name: 'Enviar', exact: true }).click()
  await expect(page).toHaveURL(/\/confirmacion$/)
  const [{ id }] = await vecino.get<{ id: number }[]>('reclamos/mis-reclamos')

  await abrirDetalle(page, id)
  await expect(page.getByText('Hay un nido en el farol')).toBeVisible()
  await expect(page.getByText(nombre)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Foto 1 del reclamo' })).toHaveJSProperty('naturalWidth', 320)
  await expect(page.getByRole('link', { name: 'Asignar a una hoja de ruta' })).toBeVisible()

  await page.getByRole('button', { name: 'Rechazar reclamo' }).click()
  const ventana = page.getByRole('dialog', { name: 'Rechazar reclamo' })
  const confirmar = ventana.getByRole('button', { name: 'Rechazar reclamo' })
  await expect(confirmar).toBeDisabled()
  await ventana.getByLabel('Motivo').fill('No es una luz municipal')
  await confirmar.click()

  await expect(aviso(page, 'El reclamo quedó rechazado.')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'No es una luz municipal' })).toContainText('Pendiente → Rechazado')
  await expect(page.getByRole('button', { name: 'Rechazar reclamo' })).toHaveCount(0)
  await vecino.dispose()
})

test('un asignado se devuelve a pendientes antes de poder rechazarlo', async ({ page }) => {
  const { reclamos: [r] } = await vecinoCon(1)
  await admin.asignarHoy(cuadrilla.id, r.id)
  await abrirDetalle(page, r.id)
  await expect(page.getByText('Sin atender', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rechazar reclamo' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Devolver a pendientes' }).click()
  const ventana = page.getByRole('dialog', { name: 'Devolver a pendientes' })
  await ventana.getByLabel('Motivo').fill('Lo toma otra cuadrilla')
  await ventana.getByRole('button', { name: 'Devolver a pendientes' }).click()
  await expect(aviso(page, 'El reclamo volvió a pendientes.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rechazar reclamo' })).toBeVisible()
})

test('cierra un reclamo resuelto', async ({ page }) => {
  const { reclamos: [r] } = await vecinoCon(1)
  await admin.asignarHoy(cuadrilla.id, r.id)
  await tecnico.post(`hojas-de-ruta/mi-hoja-del-dia/reclamos/${r.id}/atender`, { observacion: 'Se cambió la lámpara' })

  await abrirDetalle(page, r.id)
  await expect(page.getByText('Se cambió la lámpara')).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar reclamo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar reclamo' }).click()
  await expect(aviso(page, 'El reclamo quedó cerrado.')).toBeVisible()
  await expect(page.getByText('El reclamo está terminado')).toBeVisible()
})

test('uno sin atender queda a la vista y se reasigna hasta que lo ve el técnico', async ({ page }) => {
  const { nombre, reclamos: [olvidado, alDia] } = await vecinoCon(2)
  await admin.asignarHoy(cuadrilla.id, olvidado.id, 2)
  await admin.asignarHoy(cuadrilla.id, alDia.id)

  await entrarCon(page, admin, '/admin/reclamos')
  const atajo = page.getByRole('button', { name: /Sin atender/ })
  await expect(atajo).toContainText(/[1-9]\d*/)
  await atajo.click()
  await expect(atajo).toHaveAttribute('aria-pressed', 'true')
  await buscador(page).fill(nombre)
  await expect(cantidad(page)).toHaveText('1 reclamo')
  await expect(fila(page, olvidado.numeroSeguimiento)).toContainText('Sin atender')
  await expect(fila(page, olvidado.numeroSeguimiento)).toContainText(cuadrilla.nombre)

  await page.getByRole('link', { name: olvidado.numeroSeguimiento }).click()
  await expect(page.getByText(/ningún técnico lo ve ahora/)).toBeVisible()
  await page.getByRole('link', { name: 'Reasignar a otra hoja de ruta' }).click()

  // Viene elegido aunque no esté en la primera página
  await expect(page.getByRole('button', { name: `Quitar ${olvidado.numeroSeguimiento}` })).toBeVisible()
  await buscador(page).fill(nombre)
  await expect(page.getByRole('checkbox', { name: new RegExp(`Seleccionar ${olvidado.numeroSeguimiento}`) })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: new RegExp(`Seleccionar ${alDia.numeroSeguimiento}`) })).toHaveCount(0)
  await page.getByLabel('Cuadrilla asignada').selectOption({ label: cuadrilla.nombre })
  await page.getByRole('button', { name: 'Confirmar hoja de ruta' }).click()
  await expect(aviso(page, 'con 1 reclamo.')).toBeVisible()

  await page.goto(`/admin/reclamos/${olvidado.id}`)
  await expect(page.getByText(/Reasignado a la hoja de ruta #\d+/)).toBeVisible()
  await expect(page.getByText('Sin atender', { exact: true })).toHaveCount(0)

  const suya = await page.context().browser()!.newContext()
  const pantalla = await suya.newPage()
  await entrarCon(pantalla, tecnico, new URL('/tecnico/hoja-de-ruta', page.url()).href)
  await expect(pantalla.getByRole('article').filter({ hasText: olvidado.numeroSeguimiento })).toBeVisible()
  await suya.close()
})

test('destraba uno en espera de EDEA desde el detalle', async ({ page }) => {
  const { nombre, reclamos: [r] } = await vecinoCon(1)
  await admin.asignarHoy(cuadrilla.id, r.id, 2)
  await admin.cambiarEstado(r.id, 'ESPERA_EDEA')

  await entrarCon(page, admin, `/admin/reclamos?texto=${encodeURIComponent(nombre)}`)
  await page.getByRole('button', { name: /Esperan a EDEA/ }).click()
  await expect(fila(page, r.numeroSeguimiento)).toContainText(/En pausa desde el \d{2}\/\d{2}\/\d{4}/)
  await page.getByRole('link', { name: r.numeroSeguimiento }).click()
  await page.getByRole('button', { name: /^EDEA no lo resolvió/ }).click()
  const ventana = page.getByRole('dialog')
  await ventana.getByLabel('¿Qué respondió EDEA?').fill('Es del artefacto')
  await ventana.getByRole('button', { name: 'Confirmar' }).click()
  await expect(aviso(page, 'volvió a pendientes')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Asignar a una hoja de ruta' })).toBeVisible()
})

test('un técnico no entra a la pantalla de reclamos', async ({ page }) => {
  await entrarCon(page, tecnico, '/admin/reclamos')
  await expect(page).toHaveURL(/\/tecnico\/hoja-de-ruta$/)
})

test('si no se puede cargar, lo dice y deja reintentar; un reclamo inexistente también avisa', async ({ page }) => {
  await page.route('**/api/reclamos?*', (route) => route.abort())
  await entrarCon(page, admin, '/admin/reclamos')
  await expect(page.getByText('No pudimos conectarnos.')).toBeVisible()
  await page.unroute('**/api/reclamos?*')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('table')).toBeVisible()

  await page.goto('/admin/reclamos/999999999')
  await expect(page.getByText('Reclamo no encontrado')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Volver a reclamos' })).toBeVisible()
})

test('en el celular se ve en tarjetas, sin desbordar, y se puede actuar @mobile', async ({ page }) => {
  const { nombre, reclamos: [r] } = await vecinoCon(1)
  await admin.asignarHoy(cuadrilla.id, r.id, 2)
  await entrarCon(page, admin, '/admin/reclamos')
  await expect(page.getByRole('table')).toHaveCount(0)
  await expect(page.getByLabel('Estado')).toBeHidden()
  await page.getByRole('button', { name: 'Más filtros' }).click()
  await page.getByLabel('Estado').selectOption('ASIGNADO')
  await buscador(page).fill(nombre)

  const tarjeta = page.getByRole('listitem').filter({ hasText: r.numeroSeguimiento })
  await expect(tarjeta).toContainText('Sin atender')
  const sinDesborde = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  expect(await sinDesborde()).toBe(true)

  // Toda la tarjeta se puede tocar
  await tarjeta.click({ position: { x: 20, y: 100 } })
  await expect(page).toHaveURL(new RegExp(`/admin/reclamos/${r.id}$`))
  const reasignar = page.getByRole('link', { name: 'Reasignar a otra hoja de ruta' })
  await expect(reasignar).toBeInViewport()
  for (const control of [reasignar, page.getByRole('button', { name: 'Devolver a pendientes' }), page.getByRole('link', { name: 'Volver a reclamos' })]) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  expect(await sinDesborde()).toBe(true)
})
