/**
 * Regla del DNI y el email de las cuentas. Repite la de ReglaDatosPersonales.java (que es la que decide):
 * si cambia una, cambiar la otra, incluidos los textos.
 */
const EMAIL_LARGO_MAXIMO = 150

const EMAIL =
  /^[A-Za-z0-9_%+&'-]+(\.[A-Za-z0-9_%+&'-]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/

/** Qué está mal en el DNI, o null si está bien. */
export function errorDni(dni: string): string | null {
  if (!dni) return 'Falta el DNI.'
  const numero = Number(dni)
  return /^\d+$/.test(dni) && numero >= 1_000_000 && numero <= 99_999_999
    ? null
    : 'El DNI no es válido. Tiene que tener 7 u 8 números.'
}

/** Qué está mal en el email, o null si está bien. */
export function errorEmail(email: string): string | null {
  const texto = email.trim()
  if (!texto) return 'Falta el email.'
  return texto.length <= EMAIL_LARGO_MAXIMO && EMAIL.test(texto)
    ? null
    : 'El email no es válido. Escribilo completo, por ejemplo nombre@gmail.com.'
}
