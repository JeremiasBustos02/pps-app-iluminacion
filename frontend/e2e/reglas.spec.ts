import { expect, test } from '@playwright/test'
import { errorDni, errorEmail } from '../src/utils/datosPersonales'
import { vencimiento } from '../src/utils/format'

/** Unitarios: no usan navegador ni backend. Los casos de DNI y email son los de ReglaDatosPersonalesTest.java. */

test('DNI: 7 u 8 números', () => {
  for (const dni of ['1000000', '5123456', '30111222', '99999999']) expect(errorDni(dni), dni).toBeNull()
  for (const dni of ['0', '999999', '00000001', '100000000', '20301112223', '30.111.222', '3011122a', '1e7'])
    expect(errorDni(dni), dni).toContain('7 u 8 números')
  expect(errorDni('')).toBe('Falta el DNI.')
})

test('email: formato razonable', () => {
  for (const email of ['juana@gmail.com', 'Juana.Perez+luz@loberia.gob.ar', "o'brien_1@sub.mi-dominio.com.ar", 'a@b.co', ' juana@gmail.com '])
    expect(errorEmail(email), email).toBeNull()
  const malos = ['a@b', 'juana', 'juana@', '@gmail.com', 'juana@gmail', 'juana@gmail.', 'juana@gmail.c', 'juana@gmail,com',
    'juana@@gmail.com', 'juana@gmail..com', 'juana..perez@gmail.com', '.juana@gmail.com', 'juana.@gmail.com',
    'juana perez@gmail.com', 'juana@-gmail.com', 'juana@gmail.com, otra@gmail.com', `${'a'.repeat(141)}@gmail.com`]
  for (const email of malos) expect(errorEmail(email), email).toContain('no es válido')
  expect(errorEmail('  ')).toBe('Falta el email.')
})

test('vencimiento: vencido, vence hoy o todavía falta', () => {
  const ahora = new Date(2026, 11, 23, 15, 0)
  expect(vencimiento('2026-12-22T23:59:00', ahora)).toBe('Vencido')
  expect(vencimiento('2026-12-23T14:59:59', ahora)).toBe('Vencido')
  expect(vencimiento('2026-12-23T15:00:00', ahora)).toBe('Vence hoy')
  expect(vencimiento('2026-12-23T23:59:59', ahora)).toBe('Vence hoy')
  expect(vencimiento('2026-12-24T00:00:00', ahora)).toBeNull()
  expect(vencimiento(null, ahora)).toBeNull()
})
