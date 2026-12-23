import { expect, test } from '@playwright/test'
import { Api, credencialesAdmin, dniUnico, entrarCon, PASSWORD_PRUEBA } from './utils'

test.describe('Ingreso', () => {
  test('rechaza credenciales incorrectas con un mensaje claro', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('DNI').fill('1')
    await page.getByLabel('Contraseña', { exact: true }).fill('incorrecta')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page.getByRole('alert')).toContainText('DNI o contraseña incorrectos')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('el botón del ojo muestra y oculta la contraseña', async ({ page }) => {
    await page.goto('/login')
    const campo = page.getByLabel('Contraseña', { exact: true })
    await campo.fill('secreta')
    await expect(campo).toHaveAttribute('type', 'password')

    await page.getByRole('button', { name: 'Mostrar contraseña' }).click()
    await expect(campo).toHaveAttribute('type', 'text')
    await expect(campo).toHaveValue('secreta')

    await page.getByRole('button', { name: 'Ocultar contraseña' }).click()
    await expect(campo).toHaveAttribute('type', 'password')
  })

  test('el DNI solo admite números y no se envía el formulario vacío', async ({ page }) => {
    await page.goto('/login')
    // El botón queda habilitado para que funcione con el autocompletado del navegador
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL(/\/login$/)
    expect(await page.getByLabel('DNI').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)

    await page.getByLabel('DNI').fill('12.345.678')
    await expect(page.getByLabel('DNI')).toHaveValue('12345678')
  })

  test('el administrador ingresa al panel y puede cerrar sesión', async ({ page }) => {
    const { dni, password } = credencialesAdmin()
    await page.goto('/login')
    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Contraseña', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page).toHaveURL(/\/admin\/mapa$/)
    await expect(page.getByRole('heading', { name: 'Mapa de gestión' })).toBeVisible()

    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('sin sesión, una ruta protegida redirige al login', async ({ page }) => {
    await page.goto('/admin/usuarios')
    await expect(page).toHaveURL(/\/login\?formulario/)
    await expect(page.getByText('Para ver esa pantalla, primero ingresá.')).toBeVisible()
  })
})

test.describe('Registro de vecinos', () => {
  test('la guía de la pantalla de inicio explica los pasos y lleva al registro', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: '¿Cómo gestionar tu reclamo?' })).toBeVisible()
    const pasos = page.getByRole('listitem').filter({ hasText: /Paso \d:/ })
    await expect(pasos).toHaveCount(4)

    await page.getByRole('link', { name: 'Crear mi cuenta' }).click()
    await expect(page).toHaveURL(/\/registro$/)
    await expect(page.getByRole('heading', { name: 'Crear cuenta' })).toBeVisible()
    // En el registro no se repite el botón
    await expect(page.getByRole('link', { name: 'Crear mi cuenta' })).toHaveCount(0)
  })


  test('valida las contraseñas en el momento y crea la cuenta', async ({ page }) => {
    const dni = dniUnico()
    await page.goto('/registro')

    // Aviso de privacidad: qué se guarda y para qué
    const privacidad = page.getByRole('region', { name: 'Qué hacemos con tus datos' })
    await expect(privacidad).toContainText('Guardamos tu nombre, DNI y email')
    await expect(privacidad).toContainText('Los usamos para')

    await page.getByLabel('Nombre y apellido').fill('Vecina de Prueba')
    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Email').fill(`registro.${dni}@e2e.local`)

    const crear = page.getByRole('button', { name: 'Crear cuenta' })
    const password = page.getByLabel('Contraseña', { exact: true })
    const repetir = page.getByLabel('Repetir contraseña')

    const requisitos = page.getByRole('list', { name: 'Requisitos de la contraseña' }).getByRole('listitem')
    await password.fill('123')
    await expect(password).toHaveAttribute('aria-invalid', 'true')
    await expect(crear).toBeDisabled()

    // Larga pero sin mayúscula: se marcan los requisitos cumplidos y el botón sigue deshabilitado
    await password.fill('prueba123')
    await repetir.fill('prueba123')
    await expect(requisitos.filter({ hasText: 'caracteres' })).toHaveAttribute('data-cumplido', 'true')
    await expect(requisitos.filter({ hasText: 'mayúscula' })).toHaveAttribute('data-cumplido', 'false')
    await expect(crear).toBeDisabled()

    await password.fill(PASSWORD_PRUEBA)
    await repetir.fill('otra-cosa')
    await expect(page.getByText('Las contraseñas no coinciden.')).toBeVisible()
    await expect(crear).toBeDisabled()

    // Los dos campos tienen su propio ojo
    await expect(page.getByRole('button', { name: 'Mostrar contraseña' })).toHaveCount(2)

    await repetir.fill(PASSWORD_PRUEBA)
    await expect(page.getByText('Las contraseñas no coinciden.')).toBeHidden()
    await crear.click()

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByText('Cuenta creada. Ya podés ingresar.')).toBeVisible()

    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
  })

  test('no permite registrar un DNI repetido', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await page.goto('/registro')
    await page.getByLabel('Nombre y apellido').fill('Otra Persona')
    await page.getByLabel('DNI').fill(String(vecino.sesion.dni))
    await page.getByLabel('Email').fill(`otro.${dniUnico()}@e2e.local`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByLabel('Repetir contraseña').fill(PASSWORD_PRUEBA)
    await page.getByRole('button', { name: 'Crear cuenta' }).click()

    await expect(page.getByRole('alert')).toContainText('DNI ya se encuentra registrado')
    await vecino.dispose()
  })
})

test.describe('Permisos por rol', () => {
  test('un vecino que intenta entrar al panel de administración vuelve a su inicio', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/admin/usuarios')
    await expect(page).toHaveURL(/\/vecino\/mapa$/)
    await vecino.dispose()
  })

  test('un técnico no puede abrir la gestión de stock', async ({ page }) => {
    const admin = await Api.admin()
    const tecnico = await admin.crearUsuario({ nombre: 'Técnico Permisos', rol: 'TECNICO' })
    const sesionTecnico = await Api.login(tecnico.dni, PASSWORD_PRUEBA)

    await entrarCon(page, sesionTecnico, '/admin/stock')
    await expect(page).toHaveURL(/\/tecnico\/hoja-de-ruta$/)

    await sesionTecnico.dispose()
    await admin.dispose()
  })
})

test.describe('Inicio en el celular', () => {
  test('Ingresar abre el formulario en una ventana sobre el inicio desenfocado @mobile', async ({ page }) => {
    await page.goto('/login')
    await expect(page.getByLabel('DNI')).toBeHidden()
    await expect(page.getByRole('heading', { name: '¿Cómo gestionar tu reclamo?' })).toBeVisible()

    await page.getByRole('link', { name: 'Ingresar' }).click()
    const ventana = page.getByRole('dialog', { name: 'Ingresar' })
    await expect(ventana).toBeVisible()
    await expect(page).toHaveURL(/\/login\?formulario/)
    await expect(ventana.getByLabel('DNI')).toBeFocused()
    // El inicio sigue detrás (desenfocado), no se reemplaza la página
    await expect(page.getByRole('heading', { name: '¿Cómo gestionar tu reclamo?' })).toBeAttached()

    // Se cierra con la X…
    await ventana.getByRole('button', { name: 'Cerrar' }).click()
    await expect(ventana).toBeHidden()
    await expect(page).toHaveURL(/\/login$/)

    // …con Escape…
    await page.getByRole('link', { name: 'Ingresar' }).click()
    await expect(ventana).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(ventana).toBeHidden()

    // …y con el botón atrás del celular
    await page.getByRole('link', { name: 'Ingresar' }).click()
    await expect(ventana).toBeVisible()
    await page.goBack()
    await expect(ventana).toBeHidden()
  })

  test('Crear mi cuenta abre el registro y desde ahí se vuelve al ingreso @mobile', async ({ page }) => {
    await page.goto('/login')
    // El de la banda principal (al final de la guía hay otro igual)
    await page.getByRole('link', { name: 'Crear mi cuenta' }).first().click()
    const registro = page.getByRole('dialog', { name: 'Crear cuenta' })
    await expect(registro).toBeVisible()
    await expect(registro.getByLabel('Nombre y apellido')).toBeFocused()

    await registro.getByRole('link', { name: 'Ingresá' }).click()
    await expect(page.getByRole('dialog', { name: 'Ingresar' })).toBeVisible()
  })

  test('el administrador ingresa desde el celular @mobile', async ({ page }) => {
    const { dni, password } = credencialesAdmin()
    await page.goto('/login')
    await page.getByRole('link', { name: 'Ingresar' }).click()
    const ventana = page.getByRole('dialog', { name: 'Ingresar' })
    await ventana.getByLabel('DNI').fill(String(dni))
    await ventana.getByLabel('Contraseña', { exact: true }).fill(password)
    await ventana.getByRole('button', { name: 'Ingresar' }).click()
    await expect(page).toHaveURL(/\/admin\/mapa$/)
  })
})
