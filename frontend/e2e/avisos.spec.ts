import { expect, test, type Page } from '@playwright/test'
import { Api, dniUnico, entrarCon, PASSWORD_PRUEBA } from './utils'

const mail = (page: Page) => page.getByLabel('Acepto recibir avisos por mail')
const whatsapp = (page: Page) => page.getByLabel('Acepto recibir avisos por WhatsApp')
const celular = (page: Page) => page.getByLabel('Celular (opcional)')

test.describe('Avisos al vecino (RF-12)', () => {
  test('en el registro el consentimiento arranca sin marcar y WhatsApp pide un celular válido', async ({ page }) => {
    const dni = dniUnico()
    await page.goto('/registro')
    await expect(mail(page)).not.toBeChecked()
    await expect(whatsapp(page)).not.toBeChecked()
    await expect(whatsapp(page)).toBeDisabled()

    await page.getByLabel('Nombre y apellido').fill('Vecina con Avisos')
    await page.getByLabel('DNI').fill(String(dni))
    await page.getByLabel('Email').fill(`avisos.${dni}@e2e.local`)
    await page.getByLabel('Contraseña', { exact: true }).fill(PASSWORD_PRUEBA)
    await page.getByLabel('Repetir contraseña').fill(PASSWORD_PRUEBA)

    const crear = page.getByRole('button', { name: 'Crear cuenta' })
    await celular(page).fill('15-123456')
    await expect(celular(page)).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Escribilo con código de área')).toBeVisible()
    await expect(whatsapp(page)).toBeDisabled()
    await crear.click()
    await expect(celular(page)).toBeFocused()

    await celular(page).fill('02262 15-123456')
    await whatsapp(page).check()
    await crear.click()
    await expect(page.getByText('Cuenta creada. Ya podés ingresar.')).toBeVisible()

    const vecino = await Api.login(dni, PASSWORD_PRUEBA)
    const guardado = await vecino.get<Record<string, unknown>>('perfil/notificaciones')
    expect(guardado).toMatchObject({ celular: '+5492262123456', avisosWhatsapp: true, avisosEmail: false })
    await vecino.dispose()
  })

  test('desde el perfil se activan los avisos y se dan de baja @mobile', async ({ page }) => {
    const vecino = await Api.registrarVecino()
    await entrarCon(page, vecino, '/vecino/perfil')

    await celular(page).fill('2262 123456')
    await mail(page).check()
    await whatsapp(page).check()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Guardamos tus preferencias de avisos.')).toBeVisible()
    await expect(celular(page)).toHaveValue('+5492262123456')

    await page.reload()
    await expect(whatsapp(page)).toBeChecked()
    await whatsapp(page).uncheck()
    await page.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Guardamos tus preferencias de avisos.')).toBeVisible()

    const guardado = await vecino.get<Record<string, unknown>>('perfil/notificaciones')
    expect(guardado).toMatchObject({ avisosEmail: true, avisosWhatsapp: false, avisosWhatsappFecha: null })
    await vecino.dispose()
  })
})
