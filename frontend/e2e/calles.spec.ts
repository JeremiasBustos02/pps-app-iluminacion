import { expect, test } from '@playwright/test'
import { readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import {
  buscarCalles,
  buscarLugar,
  cercaDe,
  metrosEntre,
  normalizar,
  prepararCalles,
  type ArchivoCalles,
  type Lugar,
} from '../src/utils/calles'

/** Unitarios de la búsqueda sobre el archivo real de calles: no usan navegador ni backend. */
const RUTA = 'src/datos/calles-loberia.json'
const texto = readFileSync(RUTA, 'utf8')
const archivo = JSON.parse(texto) as ArchivoCalles & { fuente: string; licencia: string }
const calles = prepararCalles(archivo)

const lugares = (escrito: string): Lugar[] => {
  const r = buscarLugar(calles, escrito)
  expect(r.tipo, escrito).toBe('lugares')
  return r.tipo === 'lugares' ? r.lugares : []
}
const nombres = (escrito: string) => lugares(escrito).map((l) => l.nombre)

test.describe('Archivo de calles (unitario)', () => {
  test('es liviano y lleva la fuente y la licencia', () => {
    expect(statSync(RUTA).size).toBeLessThan(60 * 1024)
    expect(gzipSync(texto).length).toBeLessThan(16 * 1024)
    expect(archivo.fuente).toContain('OpenStreetMap')
    expect(archivo.licencia).toContain('ODbL')
  })

  test('todas las calles tienen trazado y sus alturas van de menor a mayor', () => {
    expect(calles.length).toBeGreaterThan(120)
    expect(calles.filter((c) => !c.trazado.length).map((c) => c.nombre)).toEqual([])
    const desordenadas = calles.filter((c) => c.alturas.some((a, i) => i > 0 && a.numero <= c.alturas[i - 1].numero))
    expect(desordenadas.map((c) => c.nombre)).toEqual([])
  })
})

test.describe('Normalización (unitario)', () => {
  test('saca mayúsculas, tildes y signos, y completa las abreviaturas', () => {
    for (const [escrito, esperado] of [
      ['  ESPAÑA ', 'espana'],
      ['Av. San Martín', 'avenida san martin'],
      ['Avda San Martin', 'avenida san martin'],
      ['Gral. Paz', 'general paz'],
      ['Bv. Mitre', 'boulevard mitre'],
      ['Dr. Schang', 'doctor schang'],
      ["D'Onofrio", 'donofrio'],
      ['1º de Mayo', '1 de mayo'],
      ['RP 227', 'ruta provincial 227'],
    ]) {
      expect(normalizar(escrito), escrito).toBe(esperado)
    }
  })
})

test.describe('Búsqueda por calle y altura (unitario)', () => {
  test('encuentra la altura aunque cambien las mayúsculas, las tildes o la forma de escribirla', () => {
    const [{ punto }] = lugares('España 202')
    for (const escrito of ['espana 202', 'ESPAÑA 202', 'España al 202', 'España, 202', 'calle España Nº 202', 'España nro. 202']) {
      const [lugar, ...otros] = lugares(escrito)
      expect(otros, escrito).toEqual([])
      expect(lugar.nombre, escrito).toBe('España 202')
      expect(lugar.punto, escrito).toEqual(punto)
    }
  })

  test('una altura que no está cargada se estima entre las dos vecinas', () => {
    const [a, medio, b] = ['España 202', 'España 250', 'España 300'].map((t) => lugares(t)[0].punto)
    expect(metrosEntre(a, medio) + metrosEntre(medio, b)).toBeCloseTo(metrosEntre(a, b), 0)
    expect(metrosEntre(a, medio)).toBeGreaterThan(30)
  })

  test('acepta abreviaturas', () => {
    expect(nombres('Av. San Martín 500')).toEqual(['Avenida San Martín 500'])
    expect(nombres('Avda Campos 200')).toEqual(['Avenida Campos 200'])
    expect(nombres('Bv Mitre 100')).toEqual(['Avenida Mitre 100'])
    expect(nombres('Gral San Martín')).toEqual(['Libertador General San Martín'])
    expect(nombres('J. J. Paso 100')).toEqual(['Juan José Paso 100'])
  })

  test('perdona errores chicos de tipeo, pero no inventa calles', () => {
    expect(nombres('Pueyredon 150')).toEqual(['Pueyrredón 150'])
    expect(nombres('Irigoyen 300')).toEqual(['Hipólito Yrigoyen 300'])
    expect(nombres('Saens Peña 200')).toEqual(['Roque Sáenz Peña 200'])
    expect(nombres('jose maria pas 100')).toEqual(['José María Paz 100'])
    expect(nombres('sarmineto 200')).toEqual(['Avenida Sarmiento 200'])
    for (const escrito of ['Siempreviva 742', 'Calle Falsa 123', 'avenida', 'a 100', '???', '']) {
      expect(buscarLugar(calles, escrito), escrito).toEqual({ tipo: 'nada' })
    }
  })

  test('el número que es parte del nombre no se toma como altura ni se corrige', () => {
    expect(nombres('9 de Julio 250')).toEqual(['9 de Julio 250'])
    expect(lugares('25 de mayo')[0]).toMatchObject({ nombre: '25 de Mayo', tipo: 'calle' })
    expect(nombres('Ruta 227 Pieres')).toEqual(['Ruta Provincial 227, Pieres'])
    expect(buscarLugar(calles, '8 de Julio')).toEqual({ tipo: 'nada' })
  })

  test('el nombre exacto gana, y si varias se llaman igual las trae todas', () => {
    expect(nombres('España')).toEqual(['España'])
    expect(nombres('san martin').sort()).toEqual(['Avenida San Martín', 'Libertador General San Martín', 'San Martín'])
    // Una sola llega a esa altura: no hace falta preguntar
    expect(nombres('san martin 500')).toEqual(['Avenida San Martín 500'])
    expect(nombres('ruta 227')).toHaveLength(3)
  })

  test('distingue la calle sin alturas de la altura que no existe', () => {
    for (const escrito of ['Palavecino 100', 'Acceso a Lobería 100', 'Ruta 55 300']) {
      expect(lugares(escrito)[0], escrito).toMatchObject({ tipo: 'calle', detalle: 'calle-sin-alturas' })
    }
    expect(lugares('España 5000')[0]).toMatchObject({ tipo: 'calle', detalle: 'altura-desconocida' })
    expect(lugares('España')[0]).toMatchObject({ tipo: 'calle', detalle: 'falta-altura' })
  })

  test('un número solo es una luminaria', () => {
    for (const escrito of ['756', '#756', 'Nº 756', 'luminaria 756', 'Luminaria #756']) {
      expect(buscarLugar(calles, escrito), escrito).toEqual({ tipo: 'luminaria', id: 756 })
    }
  })
})

test.describe('Búsqueda por esquina (unitario)', () => {
  test('encuentra el cruce, en cualquier orden y con distintos separadores', () => {
    const [{ punto }] = lugares('España y Campos')
    // Las dos calles empiezan a numerarse cerca de ese cruce
    expect(metrosEntre(punto, lugares('España 1')[0].punto)).toBeLessThan(40)
    for (const escrito of ['campos y españa', 'España esq. Campos', 'esquina España y Av. Campos', 'España / Campos']) {
      const [lugar] = lugares(escrito)
      expect(lugar.tipo, escrito).toBe('esquina')
      expect(metrosEntre(lugar.punto, punto), escrito).toBeLessThan(1)
    }
  })

  test('de las que se llaman igual, trae solo la que cruza', () => {
    expect(nombres('San Martín y Alberdi')).toEqual(['Avenida San Martín y Alberdi'])
  })

  test('avisa si no se cruzan o si una no existe', () => {
    expect(buscarLugar(calles, 'España y Belgrano')).toEqual({ tipo: 'no-se-cruzan' })
    expect(buscarLugar(calles, 'España y Siempreviva')).toEqual({ tipo: 'nada' })
  })
})

test.describe('"Cerca de…" (unitario)', () => {
  const luz = ([latitud, longitud]: [number, number]) => ({ latitud, longitud })

  test('con alturas cerca da la calle y el número', () => {
    expect(cercaDe(calles, luz(lugares('España 250')[0].punto))).toBe('España 250')
  })

  test('donde no hay alturas da solo la calle', () => {
    const [palavecino] = buscarCalles(calles, 'Palavecino')
    expect(cercaDe(calles, luz(palavecino.trazado[0][0]))).toMatch(/, Tamangueyú$/)
  })

  test('sin ninguna calle cerca no dice nada', () => {
    expect(cercaDe(calles, { latitud: -38.3, longitud: -58.9 })).toBeNull()
  })
})
