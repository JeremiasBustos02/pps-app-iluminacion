import { expect, test, type Locator, type Page } from '@playwright/test'
import { createServer, type ViteDevServer } from 'vite'
import { enlaceWhatsapp, esNumeroWhatsapp, MENSAJE_WHATSAPP } from '../src/utils/whatsapp'

/**
 * Las variables de Vite se fijan al levantar el servidor: cada grupo levanta el suyo con las que necesita, así no
 * dependen del .env.local de quien corre los tests. La API se simula: estos tests no necesitan el backend.
 */
const NUMERO = '5492262123456'
const MENSAJE = 'Hola, ¿cómo están? Luz & poste #5'

async function levantar(numero: string, mensaje: string): Promise<ViteDevServer> {
  // Las del entorno les ganan a las de los archivos .env, aunque estén vacías
  const previas = { numero: process.env.VITE_WHATSAPP_NUMERO, mensaje: process.env.VITE_WHATSAPP_MENSAJE }
  process.env.VITE_WHATSAPP_NUMERO = numero
  process.env.VITE_WHATSAPP_MENSAJE = mensaje
  try {
    const servidor = await createServer({
      cacheDir: 'node_modules/.vite-e2e-whatsapp',
      logLevel: 'error',
      server: { port: 5190, watch: null },
    })
    return await servidor.listen()
  } finally {
    restaurar('VITE_WHATSAPP_NUMERO', previas.numero)
    restaurar('VITE_WHATSAPP_MENSAJE', previas.mensaje)
  }
}

function restaurar(variable: string, valor: string | undefined) {
  if (valor === undefined) delete process.env[variable]
  else process.env[variable] = valor
}

const LUMINARIA = { id: 1, latitud: -38.164, longitud: -58.781, zonaId: 1, zonaNombre: 'Lobería' }
const RESPUESTAS: Record<string, unknown> = {
  '/api/luminarias/mapa': [{ ...LUMINARIA, color: 'VERDE', marcaGris: false }],
  '/api/luminarias/1': { ...LUMINARIA, tipo: 'LED', potencia: '100W', columna: null, estado: 'Funciona' },
  '/api/luminarias/1/reclamos-activos': [
    { numeroSeguimiento: 'REC-2026-00001', estado: 'PENDIENTE', fecha: '2026-12-20T10:00:00', tipoReclamoNombre: 'Otro' },
  ],
  '/api/reclamos/mis-reclamos': Array.from({ length: 9 }, (_, i) => ({
    id: i + 1,
    numeroSeguimiento: `REC-2026-0000${i + 1}`,
    estado: 'PENDIENTE',
    fecha: `2026-12-${20 - i}T10:00:00`,
    tiempoEstimado: 72,
    slaPausado: false,
    fechaEstimadaResolucion: '2026-12-23T10:00:00',
    luminariaId: 1,
    tipoReclamoId: 1,
    tipoReclamoNombre: 'Luminaria apagada',
  })),
  '/api/tc': [
    'Luminaria apagada',
    'Parpadeo intermitente',
    'Caída de rama',
    'Poste dañado o caído',
    'Cableado expuesto',
    'Corte de luz general',
    'Otro',
  ].map((nombre, i) => ({ id: i + 1, nombre, prioridad: nombre === 'Cableado expuesto' ? 3 : 2, descripcion: 'Descripción del problema.' })),
  '/api/perfil/notificaciones': {
    email: 'vecino@e2e.local',
    celular: null,
    avisosEmail: false,
    avisosEmailFecha: null,
    avisosWhatsapp: false,
    avisosWhatsappFecha: null,
  },
}

async function abrir(page: Page, servidor: ViteDevServer, ruta: string, rol?: 'VECINO' | 'TECNICO' | 'ADMINISTRADOR') {
  await page.route(
    (url) => url.pathname.startsWith('/api/'),
    (r) => r.fulfill({ json: RESPUESTAS[new URL(r.request().url()).pathname] ?? [] }),
  )
  // El mapa de fondo no hace falta: sin él los tests no dependen de internet
  await page.route(/tile\.openstreetmap\.org/, (r) => r.abort())
  if (rol) {
    await page.addInitScript((usuario) => {
      localStorage.setItem('alumbrado.token', 'token-de-prueba')
      localStorage.setItem('alumbrado.usuario', usuario)
    }, JSON.stringify({ id: 1, nombre: 'Persona de Prueba', dni: 90000001, rol }))
  }
  await page.goto(new URL(ruta, servidor.resolvedUrls!.local[0]).href)
}

const boton = (page: Page) => page.getByRole('link', { name: 'Consultar por WhatsApp' })

/** El botón y el elemento se ven enteros y no se pisan. */
async function noTapa(page: Page, elemento: Locator) {
  await expect(elemento).toBeInViewport({ ratio: 1 })
  await expect(boton(page)).toBeInViewport({ ratio: 1 })
  const a = (await boton(page).boundingBox())!
  const b = (await elemento.boundingBox())!
  const separados = a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height
  expect(separados, `el botón ${JSON.stringify(a)} pisa a ${elemento} ${JSON.stringify(b)}`).toBe(true)
}

test.describe('Número de WhatsApp (unitario)', () => {
  test('acepta celulares y líneas fijas en formato internacional', () => {
    for (const n of ['5492262123456', '5491123456789', '5493415123456', '542262123456']) {
      expect(esNumeroWhatsapp(n), n).toBe(true)
    }
  })

  test('rechaza vacíos, el ejemplo sin completar, símbolos, largos incorrectos y otros países', () => {
    const invalidos = [
      '',
      '5492262XXXXXX',
      '+5492262123456',
      '549 2262 123456',
      '549-2262-123456',
      '2262123456',
      '549226212345',
      '54922621234567',
      '5490262123456',
      '59899123456',
      '5492262123456\n',
      '5492262123456?text=x',
    ]
    for (const n of invalidos) expect(esNumeroWhatsapp(n), JSON.stringify(n)).toBe(false)
  })

  test('arma el link con el mensaje codificado, o null si el número no sirve', () => {
    expect(enlaceWhatsapp(undefined, 'Hola')).toBeNull()
    expect(enlaceWhatsapp('123', 'Hola')).toBeNull()
    expect(enlaceWhatsapp(` ${NUMERO} `, 'a & b #1')).toBe(`https://wa.me/${NUMERO}?text=a%20%26%20b%20%231`)
    for (const vacio of [undefined, '', '  ']) {
      expect(enlaceWhatsapp(NUMERO, vacio)).toBe(`https://wa.me/${NUMERO}?text=${encodeURIComponent(MENSAJE_WHATSAPP)}`)
    }
  })
})

test.describe('Sin número configurado', () => {
  let servidor: ViteDevServer
  test.beforeAll(async () => {
    servidor = await levantar('', '')
  })
  test.afterAll(() => servidor?.close())

  test('el botón no se muestra', async ({ page }) => {
    await abrir(page, servidor, '/')
    await expect(page.getByRole('button', { name: 'Colores' })).toBeVisible()
    await expect(boton(page)).toHaveCount(0)
    await abrir(page, servidor, '/login')
    await expect(page.getByLabel('DNI')).toBeVisible()
    await expect(boton(page)).toHaveCount(0)
    await abrir(page, servidor, '/vecino/reclamos', 'VECINO')
    await expect(page.getByRole('heading', { name: 'Mis reclamos' })).toBeVisible()
    await expect(boton(page)).toHaveCount(0)
  })
})

test.describe('Con número configurado', () => {
  let servidor: ViteDevServer
  test.beforeAll(async () => {
    servidor = await levantar(NUMERO, MENSAJE)
  })
  test.afterAll(() => servidor?.close())

  test('abre el chat con el número y el mensaje codificado, en otra pestaña', async ({ page }) => {
    await abrir(page, servidor, '/')
    await expect(boton(page)).toHaveAttribute(
      'href',
      `https://wa.me/${NUMERO}?text=Hola%2C%20%C2%BFc%C3%B3mo%20est%C3%A1n%3F%20Luz%20%26%20poste%20%235`,
    )
    await expect(boton(page)).toHaveAttribute('target', '_blank')
    await expect(boton(page)).toHaveAttribute('rel', 'noopener noreferrer')
  })

  test('está en las pantallas públicas, en el mapa y en Mis reclamos, pero no en los pasos del reclamo', async ({ page }) => {
    for (const ruta of ['/', '/login', '/registro', '/recuperar']) {
      await abrir(page, servidor, ruta)
      await expect(boton(page), ruta).toBeVisible()
    }
    for (const ruta of ['/vecino/mapa', '/vecino/reclamos']) {
      await abrir(page, servidor, ruta, 'VECINO')
      await expect(boton(page), ruta).toBeVisible()
    }
    await abrir(page, servidor, '/vecino/reclamo/nuevo/1', 'VECINO')
    await page.getByRole('button', { name: 'Cables sueltos' }).click()
    await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeVisible()
    await expect(boton(page)).toHaveCount(0)
    await abrir(page, servidor, '/vecino/perfil', 'VECINO')
    await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
    await expect(boton(page)).toHaveCount(0)
  })

  for (const [rol, ruta] of [['ADMINISTRADOR', '/admin/mapa'], ['TECNICO', '/tecnico/hoja-de-ruta']] as const) {
    test(`no está en el panel de ${rol}`, async ({ page }) => {
      await abrir(page, servidor, ruta, rol)
      await expect(page.getByRole('heading').first()).toBeVisible()
      await expect(page).toHaveURL(new RegExp(`${ruta}$`))
      await expect(boton(page)).toHaveCount(0)
    })
  }

  for (const [width, height] of [[768, 1024], [1024, 900], [1280, 720], [1920, 1080]]) {
    test(`no tapa nada en ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      // Sin sesión primero: con sesión, /login redirige al inicio
      await abrir(page, servidor, '/login')
      const pie = page.getByRole('link', { name: /loberia\.gov\.ar/ })
      await pie.scrollIntoViewIfNeeded()
      await noTapa(page, pie)

      await abrir(page, servidor, '/vecino/mapa', 'VECINO')
      await noTapa(page, page.getByRole('button', { name: 'Colores' }))
      await noTapa(page, page.getByRole('search'))
      await noTapa(page, page.locator('.leaflet-control-zoom'))
      await noTapa(page, page.locator('.leaflet-control-attribution'))

      await page.getByLabel('Buscar calle y altura, esquina o número de luminaria').fill('1')
      await page.keyboard.press('Enter')
      await noTapa(page, page.getByRole('button', { name: 'Reportar esta luz' }))

      await noTapaElUltimoReclamo(page)
    })
  }

  /** Con la lista desplazada hasta el final, el último reclamo queda entero por encima del botón. */
  async function noTapaElUltimoReclamo(page: Page) {
    await abrir(page, servidor, '/vecino/reclamos', 'VECINO')
    const ultimo = page.getByRole('listitem').filter({ hasText: 'REC-2026-00009' })
    await ultimo.evaluate((el) => {
      let n: HTMLElement | null = el.parentElement
      while (n && getComputedStyle(n).overflowY !== 'auto') n = n.parentElement
      n!.scrollTo({ top: n!.scrollHeight, behavior: 'instant' })
    })
    await noTapa(page, ultimo)
    const separacion = (await boton(page).boundingBox())!.y - (await ultimo.boundingBox().then((c) => c!.y + c!.height))
    expect(separacion).toBeGreaterThanOrEqual(16)
  }

  for (const [width, height] of [[360, 640], [412, 839]]) {
    test(`en el celular no tapa el buscador, los colores, la navegación ni las acciones (${width}x${height}) @mobile`, async ({ page }) => {
      await page.setViewportSize({ width, height })
      const colores = page.getByRole('button', { name: 'Colores' })
      const buscador = page.getByRole('search')
      const creditos = page.locator('.leaflet-control-attribution')

      await abrir(page, servidor, '/')
      await noTapa(page, colores)
      await noTapa(page, buscador)
      await noTapa(page, creditos)

      await abrir(page, servidor, '/vecino/mapa', 'VECINO')
      await noTapa(page, colores)
      await noTapa(page, buscador)
      await noTapa(page, creditos)
      await noTapa(page, page.getByRole('navigation', { name: 'Secciones' }))
      await page.getByLabel('Buscar calle y altura, esquina o número de luminaria').fill('1')
      await page.keyboard.press('Enter')
      await noTapa(page, page.getByRole('button', { name: 'Reportar esta luz' }))
      await noTapa(page, creditos)

      await abrir(page, servidor, '/vecino/reclamos', 'VECINO')
      await noTapa(page, page.getByRole('button', { name: 'Buscar' }))
      await noTapa(page, page.getByRole('navigation', { name: 'Secciones' }))
      await noTapaElUltimoReclamo(page)
    })
  }

  test('queda por debajo de los modales @mobile', async ({ page }) => {
    const loTapaElModal = () =>
      boton(page).evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        const encima = document.elementFromPoint(x + width / 2, y + height / 2)
        return !!encima && !el.contains(encima)
      })

    await abrir(page, servidor, '/')
    await expect(page.getByText('Tocá la luz que no anda')).toBeVisible()
    expect(await loTapaElModal()).toBe(false)
    await page.getByLabel('Buscar calle y altura, esquina o número de luminaria').fill('1')
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: 'Reportar esta luz' }).click()
    await expect(page.getByRole('dialog', { name: 'Ingresá para reportar' })).toBeVisible()
    expect(await loTapaElModal()).toBe(true)

    await abrir(page, servidor, '/login?formulario')
    await expect(page.getByRole('dialog', { name: 'Ingresar' })).toBeVisible()
    expect(await loTapaElModal()).toBe(true)
  })
})
