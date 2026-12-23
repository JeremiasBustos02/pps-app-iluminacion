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

test('"Cómo llegar" abre el mapa en la luminaria y no manda nada más @mobile', async ({ page }) => {
  const cuadrilla = await admin.crearCuadrilla()
  const { dni } = await admin.crearUsuario({ nombre: 'Técnico Mapa', rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  const tecnico = await Api.login(dni, PASSWORD_PRUEBA)
  const luminariaId = luminariaAlAzar()
  const reclamo = await admin.crearReclamo(luminariaId)
  await admin.asignarHoy(cuadrilla.id, reclamo.id)
  const { latitud, longitud } = await tecnico.get<{ latitud: number; longitud: number }>(`luminarias/${luminariaId}/detalle`)

  // Abrir el detalle no avisa a nadie: el mapa recién se entera si se toca el botón
  const externos: string[] = []
  page.on('request', (r) => /google/.test(new URL(r.url()).hostname) && externos.push(r.url()))
  await entrarCon(page, tecnico, `/tecnico/reclamo/${reclamo.id}`)
  const comoLlegar = page.getByRole('link', { name: 'Cómo llegar' })
  await expect(comoLlegar).toHaveAttribute(
    'href',
    `https://www.google.com/maps/dir/?api=1&destination=${latitud}%2C${longitud}`,
  )
  await expect(comoLlegar).toHaveAttribute('target', '_blank')
  await expect(comoLlegar).toHaveAttribute('rel', 'noopener noreferrer')
  expect((await comoLlegar.boundingBox())!.height).toBeGreaterThanOrEqual(48)
  expect(externos).toEqual([])
  await tecnico.dispose()
})

test('la hoja de ruta separa lo escalado con su estado y marca lo que vence @mobile', async ({ page }) => {
  const cuadrilla = await admin.crearCuadrilla()
  const { dni } = await admin.crearUsuario({ nombre: 'Técnico Hoja', rol: 'TECNICO', cuadrillaId: cuadrilla.id })
  const tecnico = await Api.login(dni, PASSWORD_PRUEBA)
  const reclamos: { id: number; numeroSeguimiento: string }[] = []
  for (let i = 0; i < 3; i++) {
    const r = await admin.crearReclamo(luminariaAlAzar())
    await admin.asignarHoy(cuadrilla.id, r.id)
    reclamos.push(r)
  }
  const [pendiente, enEspera, reagendado] = reclamos
  const grupo = (nombre: string) => page.getByRole('region', { name: nombre })
  const tarjeta = (r: { numeroSeguimiento: string }) => page.getByRole('article').filter({ hasText: r.numeroSeguimiento })

  await entrarCon(page, tecnico, '/tecnico/hoja-de-ruta')
  await expect(grupo('Pendientes').getByRole('article')).toHaveCount(3)
  await expect(grupo('Escalados')).toHaveCount(0)
  // El plazo más corto es de 24 horas: recién creados, ninguno vence hoy
  await expect(page.getByText(/^(Vence hoy|Vencido)$/)).toHaveCount(0)

  // Se escalan desde la pantalla, como lo hace el técnico
  for (const [r, opcion] of [[enEspera, /EDEA/], [reagendado, /Reagendar/]] as const) {
    await tarjeta(r).getByRole('link', { name: 'Ver detalle' }).click()
    await page.getByRole('button', { name: 'Escalar / Reagendar' }).click()
    const ventana = page.getByRole('dialog', { name: 'Escalar / Reagendar' })
    await ventana.getByLabel(opcion).check()
    await ventana.getByLabel('Motivo').fill('Prueba E2E')
    await ventana.getByRole('button', { name: 'Confirmar' }).click()
    await expect(ventana).toBeHidden()
    await page.getByRole('link', { name: 'Volver a hoja de ruta' }).click()
  }

  await expect(grupo('Pendientes').getByRole('article')).toHaveCount(1)
  await expect(grupo('Pendientes')).toContainText(pendiente.numeroSeguimiento)
  await expect(grupo('Escalados').getByRole('article')).toHaveCount(2)
  await expect(tarjeta(enEspera)).toContainText('Espera EDEA')
  await expect(tarjeta(reagendado)).toContainText('Reagendado')

  // Se adelanta el reloj del navegador hasta el plazo que calculó el backend
  const hojas = await tecnico.get<{ reclamos: { id: number; fechaLimite: string }[] }[]>('hojas-de-ruta/mi-hoja-del-dia')
  const limite = new Date(hojas.flatMap((h) => h.reclamos).find((r) => r.id === pendiente.id)!.fechaLimite)
  await page.clock.setFixedTime(new Date(limite).setHours(0, 0, 0, 0))
  await page.reload()
  await expect(tarjeta(pendiente)).toContainText('Vence hoy')
  await page.clock.setFixedTime(limite.getTime() + 60_000)
  await page.reload()
  await expect(tarjeta(pendiente)).toContainText('Vencido')
  await expect(tarjeta(reagendado)).toContainText('Vencido')
  // En espera de EDEA el plazo está en pausa
  await expect(tarjeta(enEspera)).toBeVisible()
  await expect(tarjeta(enEspera)).not.toContainText('Vencido')
  await tecnico.dispose()
})
