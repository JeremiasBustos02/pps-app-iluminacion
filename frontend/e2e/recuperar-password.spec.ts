import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { Api, dniUnico, entrarCon, PASSWORD_PRUEBA } from './utils'

/**
 * El link se lee del log del backend, que lo muestra solo con el perfil dev y el mail apagado.
 * Hay que correr el backend con SPRING_PROFILES_ACTIVE=dev y pasar en E2E_BACKEND_LOG el archivo del log.
 */
const LOG = process.env.E2E_BACKEND_LOG
const PASSWORD_NUEVA = 'Nueva4567'

const links = () => [...readFileSync(LOG!, 'latin1').matchAll(/\/restablecer#token=[\w-]{43}/g)].map((m) => m[0])

async function pedirLink(page: Page, dni: number) {
  // El login también tiene un campo DNI: se espera a que cambie la pantalla
  await expect(page.getByRole('heading', { name: 'Recuperar contraseña' })).toBeVisible()
  const antes = links().length
  await page.getByLabel('DNI').fill(String(dni))
  await page.getByRole('button', { name: 'Enviar link' }).click()
  await expect(page.getByText('Si ese DNI tiene una cuenta con mail')).toBeVisible()
  await expect.poll(() => links().length, { timeout: 35_000 }).toBe(antes + 1)
  return links()[antes]
}

async function elegir(page: Page, password: string) {
  await page.getByLabel('Contraseña nueva', { exact: true }).fill(password)
  await page.getByLabel('Repetir contraseña').fill(password)
}

test.describe('Recuperar contraseña', () => {
  test('sin cuenta responde lo mismo, y un link incompleto o inválido ofrece pedir otro', async ({ page }) => {
    await page.goto('/recuperar')
    await page.getByLabel('DNI').fill(String(dniUnico()))
    await page.getByRole('button', { name: 'Enviar link' }).click()
    await expect(page.getByText('Si ese DNI tiene una cuenta con mail')).toBeVisible()

    await page.goto('/restablecer')
    await expect(page.getByRole('alert')).toContainText('El link no está completo')

    // Mismo documento, solo cambia el fragmento: la página tiene que tomar el token igual
    await page.goto('/restablecer#token=no-existe')
    await elegir(page, PASSWORD_NUEVA)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()
    await expect(page.getByRole('alert')).toContainText('no es válido')
    await page.getByRole('link', { name: 'Pedir un link nuevo' }).click()
    await expect(page).toHaveURL(/\/recuperar$/)
  })

  test('del login al cambio: el token sale de la URL, la sesión vieja se cierra y el link no se reutiliza', async ({
    page,
    browser,
  }) => {
    test.skip(!LOG, 'Definí E2E_BACKEND_LOG (backend con el perfil dev)')
    const vecino = await Api.registrarVecino()
    const { dni } = vecino.sesion

    // Otro navegador con la sesión abierta de antes
    const otro = await browser.newContext()
    const paginaVieja = await otro.newPage()
    await entrarCon(paginaVieja, vecino, '/vecino/perfil')
    await expect(paginaVieja).toHaveURL(/\/vecino\/perfil$/)

    await page.goto('/login')
    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click()
    const link = await pedirLink(page, dni)

    // El token no viaja en ninguna URL ni en el Referer: solo en el cuerpo del pedido a la API
    const token = link.split('=')[1]
    const filtraciones: string[] = []
    page.on('request', (r) => {
      const [sinFragmento] = r.url().split('#') // el fragmento no se envía
      if (sinFragmento.includes(token) || (r.headers().referer ?? '').includes(token)) filtraciones.push(r.url())
    })

    await page.goto(link)
    await expect(page).toHaveURL(/\/restablecer$/)
    const guardado = await page.evaluate(() =>
      JSON.stringify([history.state, { ...localStorage }, { ...sessionStorage }]),
    )
    expect(guardado).not.toContain(token)

    const guardar = page.getByRole('button', { name: 'Guardar contraseña' })
    await elegir(page, 'nueva4567')
    await expect(guardar).toBeDisabled()
    await elegir(page, PASSWORD_NUEVA)
    await guardar.click()
    await expect(page.getByText('Cambiaste tu contraseña. Ingresá con la nueva.')).toBeVisible()

    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page.getByRole('alert')).toContainText('DNI o contraseña incorrectos')
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_NUEVA)
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL(/\/vecino\/mapa$/)

    await paginaVieja.reload()
    await expect(paginaVieja).toHaveURL(/\/login\?formulario/)
    await expect(paginaVieja.getByText('Tu sesión venció. Ingresá de nuevo.')).toBeVisible()

    await page.goto(link)
    await elegir(page, 'Otra45678')
    await guardar.click()
    await expect(page.getByRole('alert')).toContainText('ya se usó')

    expect(filtraciones).toEqual([])
    await otro.close()
    await vecino.dispose()
  })

  test('se puede pedir y usar desde el celular @mobile', async ({ page }) => {
    test.skip(!LOG, 'Definí E2E_BACKEND_LOG (backend con el perfil dev)')
    const vecino = await Api.registrarVecino()
    await page.goto('/login?formulario')
    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click()
    await expect(page.getByRole('dialog', { name: 'Recuperar contraseña' })).toBeVisible()

    await page.goto(await pedirLink(page, vecino.sesion.dni))
    await expect(page.getByRole('dialog', { name: 'Elegir contraseña nueva' })).toBeVisible()
    await elegir(page, PASSWORD_NUEVA)
    await page.getByRole('button', { name: 'Guardar contraseña' }).click()
    await expect(page.getByRole('dialog', { name: 'Ingresar' })).toContainText('Cambiaste tu contraseña')
    await vecino.dispose()
  })
})
