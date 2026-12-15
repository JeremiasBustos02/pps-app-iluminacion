import { expect, test, type Page } from '@playwright/test'
import { Api, entrarCon } from './utils'

let admin: Api

test.beforeAll(async () => {
  admin = await Api.admin()
})

test.afterAll(async () => {
  await admin.dispose()
})

interface PuntoMapa {
  id: number
  latitud: number
  longitud: number
  zonaNombre: string | null
}

async function abrirMapa(page: Page) {
  await entrarCon(page, admin, '/admin/mapa')
  await expect(page.getByRole('heading', { name: 'Mapa de gestión' })).toBeVisible()
  await expect(page.getByText(/luminarias en el sistema$/)).toBeVisible()
}

/** Activa el modo alta y hace clic en el mapa; devuelve el diálogo ya abierto. */
async function elegirPuntoEnMapa(page: Page) {
  await page.getByRole('button', { name: 'Agregar luminaria' }).click()
  await expect(page.getByText('Hacé clic en el mapa donde va la nueva luminaria.')).toBeVisible()
  await page.getByTestId('mapa').click({ position: { x: 120, y: 120 } })
  const modal = page.getByRole('dialog', { name: 'Nueva luminaria' })
  await expect(modal).toBeVisible()
  return modal
}

test('da de alta una luminaria haciendo clic en el mapa, con confirmación previa', async ({ page }) => {
  const zonas = await admin.get<{ id: number; nombre: string }[]>('zonas')
  const zona = zonas[0]
  await abrirMapa(page)

  const modal = await elegirPuntoEnMapa(page)
  const posicion = (await modal.getByText(/^Posición elegida: /).textContent())!.replace('Posición elegida: ', '')
  const [lat, lng] = posicion.split(',').map((n) => Number(n.trim()))

  // Zona obligatoria: sin elegirla no se puede revisar
  await expect(modal.getByRole('button', { name: 'Revisar' })).toBeDisabled()
  await modal.getByLabel('Zona').selectOption(String(zona.id))
  await modal.getByLabel('Tecnología').selectOption('Halógeno')
  await modal.getByLabel('Potencia (opcional)').fill('150W')
  await modal.getByRole('button', { name: 'Revisar' }).click()

  // Resumen de confirmación: todavía no se guardó nada
  const resumen = modal.getByTestId('resumen-alta')
  await expect(resumen).toContainText(zona.nombre)
  await expect(resumen).toContainText('Halógeno')
  await expect(resumen).toContainText('150W')

  // Volver conserva el formulario
  await modal.getByRole('button', { name: 'Volver' }).click()
  await expect(modal.getByLabel('Potencia (opcional)')).toHaveValue('150W')
  await modal.getByRole('button', { name: 'Revisar' }).click()

  const antes = await admin.get<PuntoMapa[]>('luminarias/mapa')
  await modal.getByRole('button', { name: 'Confirmar y guardar' }).click()
  await expect(modal).toBeHidden()

  const aviso = page.getByTestId('aviso')
  await expect(aviso).toContainText(/Luminaria #\d+ dada de alta\./)
  const id = Number((await aviso.textContent())!.match(/#(\d+)/)![1])

  // Quedó en el mapa (RF-05) en la posición elegida y con la zona indicada
  const despues = await admin.get<PuntoMapa[]>('luminarias/mapa')
  expect(despues.length).toBe(antes.length + 1)
  const nueva = despues.find((p) => p.id === id)!
  expect(nueva.zonaNombre).toBe(zona.nombre)
  expect(nueva.latitud).toBeCloseTo(lat, 5)
  expect(nueva.longitud).toBeCloseTo(lng, 5)

  const detalle = await admin.get<{ tecnologia: string; potencia: string }>(`luminarias/${id}/detalle`)
  expect(detalle.tecnologia).toBe('Halógeno')
  expect(detalle.potencia).toBe('150W')
})

test('cancelar en cualquier paso no crea la luminaria', async ({ page }) => {
  const zonas = await admin.get<{ id: number }[]>('zonas')
  const antes = (await admin.get<PuntoMapa[]>('luminarias/mapa')).length
  let posts = 0
  await page.route('**/api/luminarias', (ruta) => {
    if (ruta.request().method() === 'POST') posts++
    return ruta.continue()
  })
  await abrirMapa(page)

  const modal = await elegirPuntoEnMapa(page)
  await modal.getByLabel('Zona').selectOption(String(zonas[0].id))
  await modal.getByRole('button', { name: 'Revisar' }).click()
  await expect(modal.getByTestId('resumen-alta')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(modal).toBeHidden()

  expect(posts).toBe(0)
  expect((await admin.get<PuntoMapa[]>('luminarias/mapa')).length).toBe(antes)
})

test('muestra el error del servidor y permite corregir y reintentar', async ({ page }) => {
  const zonas = await admin.get<{ id: number }[]>('zonas')
  const mensaje = 'Zona no encontrada con ID: 999999'
  await page.route('**/api/luminarias', (ruta) =>
    ruta.request().method() === 'POST'
      ? ruta.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: mensaje }) })
      : ruta.continue(),
  )
  await abrirMapa(page)

  const modal = await elegirPuntoEnMapa(page)
  await modal.getByLabel('Zona').selectOption(String(zonas[0].id))
  await modal.getByRole('button', { name: 'Revisar' }).click()
  await modal.getByRole('button', { name: 'Confirmar y guardar' }).click()

  // El diálogo sigue abierto con el mensaje del servidor
  await expect(modal.getByText(mensaje)).toBeVisible()
  await expect(page.getByTestId('aviso')).toBeHidden()

  // Se puede volver a editar sin perder lo cargado
  await modal.getByRole('button', { name: 'Volver' }).click()
  await expect(modal.getByLabel('Zona')).toHaveValue(String(zonas[0].id))
})
