import { defineConfig, devices } from '@playwright/test'

/**
 * Tests end-to-end contra el backend real.
 *
 * Requisitos antes de correrlos:
 *  - Backend corriendo (por defecto en http://localhost:8080, el proxy de Vite lo expone en /api).
 *  - Un usuario ADMINISTRADOR cuyas credenciales se pasan por E2E_ADMIN_DNI y E2E_ADMIN_PASSWORD.
 *
 * Cada test crea sus propios datos (DNIs, cuadrillas y materiales con sufijo único), así que se
 * pueden correr varias veces sobre la misma base.
 */
const PUERTO = Number(process.env.E2E_PORT ?? 5173)
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PUERTO}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: BASE_URL,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Usa el Chrome instalado en el sistema: no hace falta descargar navegadores
    channel: process.env.E2E_CHANNEL ?? 'chrome',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], channel: process.env.E2E_CHANNEL ?? 'chrome' },
      grepInvert: /@mobile/,
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'], channel: process.env.E2E_CHANNEL ?? 'chrome' },
      grep: /@mobile/,
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run dev -- --port ${PUERTO} --strictPort`,
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 60_000,
      },
})
