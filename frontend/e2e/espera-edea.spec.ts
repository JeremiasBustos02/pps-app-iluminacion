import { expect, test, type Page } from '@playwright/test'
import { Api, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA } from './utils'

const PAUSADO = 'En espera de conexión EDEA — plazo pausado'

let admin: Api
let vecino: Api
let tecnico: Api
let cuadrilla: { id: number; nombre: string }

test.beforeAll(async () => {
  admin = await Api.admin()
  vecino = await Api.registrarVecino('Vecina EDEA')
  cuadrilla = await admin.crearCuadrilla()
  const { dni } = await admin.crearUsuario({ nombre: 'Técnico EDEA', rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  tecnico = await Api.login(dni, PASSWORD_PRUEBA)
})

test.afterAll(async () => {
  await Promise.all([admin, vecino, tecnico].map((a) => a?.dispose()))
})

/** Puede haber más de un aviso a la vista: se busca por su texto. */
const aviso = (page: Page, texto: string) => page.getByTestId('aviso').filter({ hasText: texto })

/** Reclamo del vecino en una hoja de ruta de hace `haceDias`, ya escalado a EDEA. */
async function escalado(haceDias = 0) {
  const luminariaId = luminariaAlAzar()
  const reclamo = await vecino.crearReclamo(luminariaId)
  await admin.asignarHoy(cuadrilla.id, reclamo.id, haceDias)
  await admin.cambiarEstado(reclamo.id, 'ESPERA_EDEA')
  return { ...reclamo, luminariaId }
}

/** El vecino mira Mis reclamos en su propia sesión del navegador. */
async function loQueVeElVecino(page: Page, numero: string, textos: (string | RegExp)[]) {
  const contexto = await page.context().browser()!.newContext()
  const suya = await contexto.newPage()
  await entrarCon(suya, vecino, new URL('/vecino/reclamos', page.url()).href)
  const tarjeta = suya.getByRole('listitem').filter({ hasText: numero })
  for (const t of textos) await expect(tarjeta).toContainText(t)
  await contexto.close()
}

test('el técnico escala a EDEA y mientras espera solo puede registrar la respuesta', async ({ page }) => {
  const reclamo = await vecino.crearReclamo(luminariaAlAzar())
  await admin.asignarHoy(cuadrilla.id, reclamo.id)
  await entrarCon(page, tecnico, `/tecnico/reclamo/${reclamo.id}`)
  await page.getByRole('button', { name: 'Escalar / Reagendar' }).click()
  const escalar = page.getByRole('dialog', { name: 'Escalar / Reagendar' })
  await escalar.getByLabel('Motivo').fill('Sin tensión en la línea')
  await escalar.getByRole('button', { name: 'Confirmar' }).click()

  await expect(page.getByText(/^Esperando a EDEA desde \d{2}\/\d{2}\/\d{4}/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cerrar reparación' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Escalar / Reagendar' })).toHaveCount(0)
  await expect(page.getByLabel('Observaciones')).toHaveCount(0)
  await loQueVeElVecino(page, reclamo.numeroSeguimiento, ['Espera EDEA', PAUSADO])

  await page.getByRole('button', { name: /^EDEA ya lo resolvió/ }).click()
  await page.getByRole('dialog', { name: 'EDEA ya lo resolvió' }).getByRole('button', { name: 'Confirmar' }).click()
  await expect(aviso(page, 'El reclamo quedó resuelto.')).toBeVisible()
  await expect(page.getByText('Este reclamo ya fue atendido.')).toBeVisible()
  await expect(page.getByRole('list').filter({ hasText: 'EDEA lo resolvió' })).toBeVisible()
  await loQueVeElVecino(page, reclamo.numeroSeguimiento, ['Resuelto'])
})

test('si EDEA no lo resolvió vuelve al técnico, que lo puede cerrar @mobile', async ({ page }) => {
  const reclamo = await escalado()
  await entrarCon(page, tecnico, `/tecnico/reclamo/${reclamo.id}`)
  await page.getByRole('button', { name: /^EDEA no lo resolvió/ }).click()
  const ventana = page.getByRole('dialog', { name: 'EDEA no lo resolvió' })
  const confirmar = ventana.getByRole('button', { name: 'Confirmar' })
  await expect(confirmar).toBeDisabled()
  await ventana.getByLabel('¿Qué respondió EDEA?').fill('La falla es del artefacto')
  await confirmar.click()

  await expect(aviso(page, 'El reclamo volvió a la hoja de ruta de la cuadrilla.')).toBeVisible()
  await expect(page.getByText('EDEA no lo resolvió: La falla es del artefacto')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Escalar / Reagendar' })).toBeVisible()
  await loQueVeElVecino(page, reclamo.numeroSeguimiento, ['Asignado', /Resolución estimada: \d{2}\/\d{2}\/\d{4}/])

  await page.getByLabel('Observaciones').fill('Se cambió el artefacto. Prueba E2E.')
  await page.getByRole('button', { name: 'Cerrar reparación' }).click()
  await expect(page.getByText('Reparación cerrada. El reclamo quedó resuelto.')).toBeVisible()
})

test('el administrador destraba uno de una hoja vieja y lo suma a otra', async ({ page }) => {
  const reclamo = await escalado(3)
  await entrarCon(page, admin, '/admin/hojas-de-ruta/nueva')
  const espera = page.getByRole('region', { name: /^En espera de EDEA/ })
  const fila = espera.getByRole('listitem').filter({ hasText: reclamo.numeroSeguimiento })
  await expect(fila).toContainText(/Espera desde el \d{2}\/\d{2}\/\d{4}/)
  const casilla = page.getByRole('checkbox', { name: new RegExp(`Seleccionar ${reclamo.numeroSeguimiento}`) })
  await page.getByLabel('Buscar reclamos').fill(reclamo.numeroSeguimiento)
  await expect(page.getByText('Ningún reclamo coincide con los filtros.')).toBeVisible()
  await expect(casilla).toHaveCount(0)

  await fila.getByRole('button', { name: /^EDEA no lo resolvió/ }).click()
  const ventana = page.getByRole('dialog', { name: 'EDEA no lo resolvió' })
  await ventana.getByLabel('¿Qué respondió EDEA?').fill('No es de la red')
  await ventana.getByRole('button', { name: 'Confirmar' }).click()
  await expect(aviso(page, 'volvió a pendientes')).toBeVisible()
  await expect(fila).toHaveCount(0)
  await loQueVeElVecino(page, reclamo.numeroSeguimiento, ['Pendiente', /Resolución estimada: \d{2}\/\d{2}\/\d{4}/])

  await casilla.check()
  await page.getByLabel('Cuadrilla asignada').selectOption({ label: cuadrilla.nombre })
  await page.getByRole('button', { name: 'Confirmar hoja de ruta' }).click()
  await expect(aviso(page, 'con 1 reclamo.')).toBeVisible()
  await page.goto('/admin/mapa')
  await loQueVeElVecino(page, reclamo.numeroSeguimiento, ['Asignado'])
})

test('el administrador también puede registrar la respuesta desde el panel del mapa', async ({ page }) => {
  const reclamo = await escalado(3)
  // Se deja solo esa luz, en el centro del mapa, para poder tocarla
  await page.route('**/api/luminarias/mapa*', async (route) => {
    const respuesta = await route.fetch()
    const luces = (await respuesta.json()) as { id: number }[]
    const luz = luces.find((l) => l.id === reclamo.luminariaId)
    await route.fulfill({ response: respuesta, json: [{ ...luz, latitud: -38.164, longitud: -58.781 }] })
  })
  await entrarCon(page, admin, '/admin/mapa')
  await expect(page.getByText('1 luminarias en el sistema')).toBeVisible()
  await page.getByTestId('mapa').click()

  const boton = page.getByRole('button', { name: `EDEA ya lo resolvió (${reclamo.numeroSeguimiento})` })
  await boton.click()
  const ventana = page.getByRole('dialog', { name: 'EDEA ya lo resolvió' })
  await ventana.getByLabel('Detalle (opcional)').fill('Repusieron la fase')
  await ventana.getByRole('button', { name: 'Confirmar' }).click()
  await expect(aviso(page, 'El reclamo quedó resuelto.')).toBeVisible()
  await expect(boton).toHaveCount(0)
  await loQueVeElVecino(page, reclamo.numeroSeguimiento, ['Resuelto'])
})

test('si otra persona ya registró la respuesta, avisa y muestra cómo quedó', async ({ page }) => {
  const reclamo = await escalado(3)
  await entrarCon(page, admin, '/admin/hojas-de-ruta/nueva')
  const fila = page.getByRole('region', { name: /^En espera de EDEA/ }).getByRole('listitem').filter({ hasText: reclamo.numeroSeguimiento })
  await fila.getByRole('button', { name: /^EDEA ya lo resolvió/ }).click()
  await admin.post(`reclamos/${reclamo.id}/respuesta-edea`, { resuelto: true })
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar' }).click()
  await expect(aviso(page, 'El reclamo ya no está esperando a EDEA')).toBeVisible()
  await expect(fila).toHaveCount(0)
})

test('"Escalar / Reagendar" solo aparece en lo asignado', async ({ page }) => {
  await entrarCon(page, tecnico, '/tecnico/hoja-de-ruta')
  for (const estado of ['PENDIENTE', 'ESPERA_MATERIAL']) {
    const reclamo = await vecino.crearReclamo(luminariaAlAzar())
    await admin.asignarHoy(cuadrilla.id, reclamo.id)
    await page.goto(`/tecnico/reclamo/${reclamo.id}`)
    await expect(page.getByRole('button', { name: 'Escalar / Reagendar' })).toBeVisible()
    await admin.cambiarEstado(reclamo.id, estado)
    await page.reload()
    if (estado === 'PENDIENTE') {
      // Devuelto a pendientes sale de la hoja: ya no es de esta cuadrilla
      await expect(page.getByText('Este reclamo no está en la hoja de ruta de hoy de tu cuadrilla.')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Cerrar reparación' })).toHaveCount(0)
    } else {
      await expect(page.getByRole('button', { name: 'Cerrar reparación' })).toBeVisible()
    }
    await expect(page.getByRole('button', { name: 'Escalar / Reagendar' })).toHaveCount(0)
  }
})
