import { expect, test } from '@playwright/test'
import { Api, entrarCon, luminariaAlAzar } from './utils'

let admin: Api

test.beforeAll(async () => {
  admin = await Api.admin()
})

test.afterAll(async () => {
  await admin.dispose()
})

test.describe('Mapa de gestión', () => {
  test('carga todas las luminarias y el filtro por estado actualiza el contador', async ({ page }) => {
    // Garantiza al menos una luminaria con reclamo activo
    const vecino = await Api.registrarVecino()
    await vecino.crearReclamo(luminariaAlAzar(), 1)
    await vecino.dispose()

    await entrarCon(page, admin, '/admin/mapa')
    const contador = page.getByText(/luminarias en el sistema$/)
    await expect(contador).toBeVisible()
    const total = Number((await contador.textContent())!.replace(/\D/g, ''))
    expect(total).toBeGreaterThan(2000)

    await page.getByLabel('Filtrar por estado').selectOption('VERDE')
    await expect(page.getByText(/^[\d.]+ de [\d.]+ luminarias$/)).toBeVisible()

    await page.getByLabel('Filtrar por estado').selectOption('TODOS')
    await expect(page.getByText(/luminarias en el sistema$/)).toBeVisible()
  })
})

test.describe('Dashboard', () => {
  test('muestra los indicadores del período', async ({ page }) => {
    await entrarCon(page, admin, '/admin/dashboard')
    await expect(page.getByRole('heading', { name: 'Dashboard de reportes' })).toBeVisible()
    for (const indicador of ['Reclamos del período', 'Tiempo prom. resolución', 'Reparaciones completadas', 'Materiales consumidos']) {
      await expect(page.getByText(indicador, { exact: false }).first()).toBeVisible()
    }
  })
})

test.describe('Logo', () => {
  test('en el panel lleva al inicio del administrador', async ({ page }) => {
    await entrarCon(page, admin, '/admin/usuarios')
    await page.getByRole('link', { name: 'SIGAPM, ir al inicio' }).click()
    await expect(page).toHaveURL(/\/admin\/mapa$/)
  })

  test('para el vecino lleva a su mapa', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/vecino/reclamos')
    await page.getByRole('link', { name: 'Alumbrado de Lobería, ir al inicio' }).click()
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
    await vecino.dispose()
  })

  test('sin sesión vuelve al ingreso y ofrece el sitio oficial del municipio', async ({ page }) => {
    await page.goto('/registro')
    await page.getByRole('link', { name: /ir al inicio/ }).click()
    await expect(page).toHaveURL(/\/login$/)

    const sitio = page.getByRole('link', { name: /loberia\.gov\.ar/ })
    await expect(sitio).toHaveAttribute('href', 'https://www.loberia.gov.ar/')
    await expect(sitio).toHaveAttribute('target', '_blank')
  })
})

test.describe('Tema', () => {
  test('se puede pasar a oscuro y la elección se recuerda', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' })
    await entrarCon(page, admin, '/admin/dashboard')
    const html = page.locator('html')
    await expect(html).not.toHaveClass(/oscuro/)

    await page.getByRole('button', { name: 'Cambiar a tema oscuro' }).click()
    await expect(html).toHaveClass(/oscuro/)
    await page.reload()
    await expect(html).toHaveClass(/oscuro/)

    await page.getByRole('button', { name: 'Cambiar a tema claro' }).click()
    await expect(html).not.toHaveClass(/oscuro/)
  })

  test('sin elección previa sigue la preferencia del sistema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/login')
    await expect(page.locator('html')).toHaveClass(/oscuro/)
  })
})

test.describe('Navegación', () => {
  test('el menú lateral lleva a cada sección del administrador', async ({ page }) => {
    await entrarCon(page, admin, '/admin/mapa')
    const secciones: [string, RegExp, string][] = [
      ['Reclamos', /\/admin\/reclamos$/, 'Reclamos'],
      ['Hojas de ruta', /\/admin\/hojas-de-ruta\/nueva$/, 'Nueva hoja de ruta'],
      ['Stock de materiales', /\/admin\/stock$/, 'Gestión de stock'],
      ['Dashboard', /\/admin\/dashboard$/, 'Dashboard de reportes'],
      ['Usuarios', /\/admin\/usuarios$/, 'Usuarios'],
      ['Mapa de gestión', /\/admin\/mapa$/, 'Mapa de gestión'],
    ]
    for (const [link, url, titulo] of secciones) {
      await page.getByRole('link', { name: link }).click()
      await expect(page).toHaveURL(url)
      await expect(page.getByRole('heading', { name: titulo, level: 1 })).toBeVisible()
      await expect(page.getByRole('link', { name: link })).toHaveAttribute('aria-current', 'page')
    }
  })

  test('en el celular el menú se abre y navega a Usuarios @mobile', async ({ page }) => {
    await entrarCon(page, admin, '/admin/mapa')
    await page.getByRole('button', { name: 'Abrir menú' }).click()
    await page.getByRole('link', { name: 'Usuarios' }).click()
    await expect(page).toHaveURL(/\/admin\/usuarios$/)
    await expect(page.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByRole('button', { name: 'Nuevo usuario' })).toBeVisible()
  })

  test('en el celular el formulario de usuario entra en pantalla y se puede guardar @mobile', async ({ page }) => {
    await entrarCon(page, admin, '/admin/usuarios')
    await page.getByRole('button', { name: 'Nuevo usuario' }).click()
    const modal = page.getByRole('dialog', { name: 'Nuevo usuario' })
    const boton = modal.getByRole('button', { name: 'Crear usuario' })
    await boton.scrollIntoViewIfNeeded()
    await expect(boton).toBeInViewport()
    await expect(modal.getByRole('heading', { name: 'Nuevo usuario' })).toBeInViewport()
  })
})
