import { expect, test, type Page } from '@playwright/test'
import { Api, dniUnico, entrarCon, luminariaAlAzar, PASSWORD_PRUEBA } from './utils'

/** El vecino no pierde su reclamo por tener que ingresar, registrarse o volver a ingresar. */

const reportar = (page: Page) => page.getByRole('button', { name: /^(Reportar esta luz|Es otro problema)$/ })
const luzElegida = (page: Page, id: number) =>
  page.getByRole('region', { name: 'Luz elegida' }).getByText(`Luminaria #${id}`, { exact: true })
const ventanaIngreso = (page: Page) => page.getByRole('dialog', { name: 'Ingresar' })
const ventanaRegistro = (page: Page) => page.getByRole('dialog', { name: 'Crear cuenta' })
const pedido = (page: Page) => page.getByRole('dialog', { name: 'Ingresá para reportar' })

async function elegirLuz(page: Page, id: number) {
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Usar mi ubicación' })).toBeEnabled()
  const buscador = page.getByLabel('Buscar calle y altura, esquina o número de luminaria')
  await buscador.fill(String(id))
  await buscador.press('Enter')
  await expect(luzElegida(page, id)).toBeVisible()
}

async function ingresar(page: Page, dni: number) {
  await page.getByLabel('DNI').fill(String(dni))
  await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
  await page.getByRole('button', { name: 'Ingresar' }).click()
}

/** El servidor deja de aceptar la sesión, como cuando vence. */
const vencerSesion = (page: Page) => page.evaluate(() => localStorage.setItem('alumbrado.token', 'vencido'))

test.describe('Ingreso sin perder el reclamo', () => {
  let vecino: Api

  test.beforeAll(async () => {
    vecino = await Api.registrarVecino('Vecina Ingreso')
  })

  test.afterAll(async () => {
    await vecino?.dispose()
  })

  test('un link a un reclamo sin sesión abre el ingreso, explica por qué y vuelve al mismo paso @mobile', async ({ page }) => {
    const destino = `/vecino/reclamo/nuevo/${luminariaAlAzar()}?tipo=1`
    await page.goto(destino)

    // El formulario queda a la vista sin pasar por el inicio
    await expect(ventanaIngreso(page).getByLabel('DNI')).toBeFocused()
    await expect(page.getByRole('status').filter({ hasText: 'primero ingresá' })).toHaveText(
      'Para reportar la luz, primero ingresá. Después seguís con tu reclamo.',
    )

    await ingresar(page, vecino.sesion.dni)
    await expect(page).toHaveURL((url) => url.pathname + url.search === destino)
    await expect(page.getByRole('heading', { name: 'Contanos más' })).toBeVisible()
  })

  test('el destino se conserva al pasar por "Olvidé mi contraseña" y por el registro', async ({ page }) => {
    const id = luminariaAlAzar()
    const dni = dniUnico()
    await page.goto(`/vecino/reclamo/nuevo/${id}`)
    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click()
    await page.getByRole('link', { name: 'Volver al ingreso' }).click()
    // El de la guía, no el del formulario
    await page.getByRole('link', { name: 'Crear mi cuenta' }).click()

    await page.getByLabel('Nombre y apellido').fill('Vecina Nueva')
    // También si resulta que ya tenía cuenta
    await page.getByLabel('DNI').fill(String(vecino.sesion.dni))
    await page.getByLabel('Email').fill(`repetida.${dni}@e2e.local`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByLabel('Repetir contraseña').fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await page.getByRole('alert').getByRole('link', { name: 'Ingresar' }).click()
    await page.getByRole('link', { name: 'Crear mi cuenta' }).click()

    await page.getByLabel('Nombre y apellido').fill('Vecina Nueva')
    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Email').fill(`ingreso.${dni}@e2e.local`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByLabel('Repetir contraseña').fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()
    await expect(page.getByText('Cuenta creada. Ya podés ingresar.')).toBeVisible()

    await ingresar(page, dni)
    await expect(page).toHaveURL(new RegExp(`/vecino/reclamo/nuevo/${id}$`))
  })

  const cierres: [string, (page: Page) => Promise<unknown>][] = [
    ['la X', (page) => ventanaIngreso(page).getByRole('button', { name: 'Cerrar' }).click()],
    ['un toque afuera', (page) => page.mouse.click(5, 5)],
    ['Escape', (page) => page.keyboard.press('Escape')],
    ['el "Atrás" del celular', (page) => page.goBack()],
  ]
  for (const [nombre, cerrar] of cierres) {
    test(`cerrar el ingreso con ${nombre} vuelve al mapa con la luz elegida @mobile`, async ({ page }) => {
      const id = luminariaAlAzar()
      await elegirLuz(page, id)
      await reportar(page).click()
      await pedido(page).getByRole('link', { name: 'Ingresar' }).click()
      await expect(ventanaIngreso(page)).toBeVisible()

      await cerrar(page)
      await expect(page).toHaveURL(/\/$/)
      await expect(page.getByTestId('mapa')).toBeVisible()
      await expect(luzElegida(page, id)).toBeVisible()
      await expect(reportar(page)).toBeVisible()
    })
  }

  test('desde el "Ingresar" de arriba también se conserva la luz, al cerrar y al ingresar @mobile', async ({ page }) => {
    const id = luminariaAlAzar()
    await elegirLuz(page, id)
    const arriba = page.getByRole('navigation', { name: 'Acceso' }).getByRole('link', { name: 'Ingresar' })
    await arriba.click()
    await ventanaIngreso(page).getByRole('button', { name: 'Cerrar' }).click()
    await expect(luzElegida(page, id)).toBeVisible()

    await arriba.click()
    await ingresar(page, vecino.sesion.dni)
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
    await expect(luzElegida(page, id)).toBeVisible()
  })

  test('el registro ocupa toda la pantalla: ni un toque en el borde ni Escape borran lo cargado @mobile', async ({ page }) => {
    const id = luminariaAlAzar()
    await elegirLuz(page, id)
    await reportar(page).click()
    await pedido(page).getByRole('link', { name: 'Registrarse' }).click()
    const registro = ventanaRegistro(page)
    await registro.getByLabel('Nombre y apellido').fill('Vecina Apurada')
    await registro.getByLabel('Email').fill('apurada@e2e.local')

    const { width, height } = page.viewportSize()!
    expect(await registro.boundingBox()).toEqual({ x: 0, y: 0, width, height })
    for (const [x, y] of [[2, 2], [width - 2, height / 2], [2, height - 2]]) await page.mouse.click(x, y)
    await page.keyboard.press('Escape')
    await expect(registro.getByLabel('Nombre y apellido')).toHaveValue('Vecina Apurada')
    await expect(registro.getByLabel('Email')).toHaveValue('apurada@e2e.local')

    // Salir sigue siendo posible, a propósito, y no pierde la luz
    await registro.getByRole('button', { name: 'Cerrar' }).click()
    await expect(luzElegida(page, id)).toBeVisible()
  })
})

test.describe('Sesión vencida', () => {
  test('avisa que venció y, al ingresar, vuelve a la misma pantalla', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/vecino/mapa')
    await expect(page.getByTestId('mapa')).toBeVisible()
    await vencerSesion(page)
    await page.getByRole('link', { name: 'Mis reclamos' }).click()

    await expect(page).toHaveURL(/\/login\?formulario/)
    await expect(page.getByText('Tu sesión venció. Ingresá de nuevo.')).toBeVisible()
    await ingresar(page, vecino.sesion.dni)
    await expect(page).toHaveURL(/\/vecino\/reclamos$/)
    await expect(page.getByRole('heading', { name: 'Mis reclamos' })).toBeVisible()
    await vecino.dispose()
  })

  test('si vence justo al enviar, el reclamo sigue cargado después de ingresar @mobile', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, `/vecino/reclamo/nuevo/${luminariaAlAzar()}`)
    await page.getByRole('button', { name: 'Luz apagada o quemada', exact: true }).click()
    await page.getByLabel('¿Qué viste?').fill('Hace una semana que no prende')
    await vencerSesion(page)
    await page.getByRole('button', { name: 'Enviar', exact: true }).click()

    await expect(ventanaIngreso(page)).toContainText('Tu sesión venció. Ingresá de nuevo.')
    await ingresar(page, vecino.sesion.dni)
    await expect(page.getByLabel('¿Qué viste?')).toHaveValue('Hace una semana que no prende')
    await page.getByRole('button', { name: 'Enviar', exact: true }).click()
    await expect(page).toHaveURL(/\/vecino\/reclamo\/confirmacion$/)
    await vecino.dispose()
  })

  test('cerrar la sesión a propósito no dice que venció', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/vecino/perfil')
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByLabel('DNI')).toBeVisible()
    await expect(page.getByText(/venció|primero ingresá/)).toHaveCount(0)
    await vecino.dispose()
  })
})

test.describe('Mensajes de error propios', () => {
  const HTML = '<html><body><h1>502 Bad Gateway</h1></body></html>'
  const CAIDO = 'El servicio no está respondiendo. Probá de nuevo en un momento.'

  test('si el servidor no responde, un mensaje amable con "Reintentar"', async ({ page }) => {
    const fallas: [string, Parameters<Page['route']>[1]][] = [
      ['No pudimos conectarnos. Revisá tu conexión y probá de nuevo.', (r) => r.abort()],
      [CAIDO, (r) => r.fulfill({ status: 502, contentType: 'text/html', body: HTML })],
      [CAIDO, (r) => r.fulfill({ status: 500, json: { message: 'could not execute statement [ERROR: ...]' } })],
      // Un proxy mal configurado devuelve la página de la app con 200
      [CAIDO, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: HTML })],
    ]
    for (const [mensaje, falla] of fallas) {
      await page.route('**/api/luminarias/mapa', falla)
      await page.goto('/')
      await expect(page.getByText(mensaje, { exact: true })).toBeVisible()
      await expect(page.getByText(/Bad Gateway|could not execute|Unexpected token/)).toHaveCount(0)
      await page.unroute('**/api/luminarias/mapa')
    }

    await page.getByRole('button', { name: 'Reintentar' }).click()
    await expect(page.getByRole('button', { name: 'Usar mi ubicación' })).toBeEnabled()
  })

  test('el ingreso no muestra respuestas crudas', async ({ page }) => {
    await page.route('**/api/auth/login', (r) => r.fulfill({ status: 503, contentType: 'text/html', body: HTML }))
    await page.goto('/login')
    await ingresar(page, dniUnico())
    await expect(page.getByRole('alert')).toHaveText(CAIDO)
  })

  test('lo que no existe se explica según lo que se buscaba', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/vecino/reclamos')
    await page.getByLabel('Buscar por número de seguimiento').fill('REC-1999-00001')
    await page.getByRole('button', { name: 'Buscar' }).click()
    await expect(page.getByText('No encontramos un reclamo con ese número. Revisalo y probá de nuevo.')).toBeVisible()

    await page.goto('/vecino/reclamo/nuevo/99999999')
    await expect(page.getByText('No encontramos esa luz. Elegila en el mapa.')).toBeVisible()
    await vecino.dispose()
  })
})
