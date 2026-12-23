/**
 * Regla de las contraseñas nuevas. Repite la de ReglaPassword.java (que es la que decide):
 * si cambia una, cambiar la otra, incluidos los textos.
 */
export const LARGO_MINIMO = 8

const NOTA = 'Usá solo letras y números: no se aceptan símbolos ni espacios.'

export const TEXTO_REGLA = `Mínimo ${LARGO_MINIMO} caracteres y al menos una mayúscula. ${NOTA}`

export function requisitosPassword(password: string) {
  return [
    { texto: `mínimo ${LARGO_MINIMO} caracteres`, cumple: [...password].length >= LARGO_MINIMO },
    { texto: 'al menos una mayúscula', cumple: /\p{Lu}/u.test(password) },
    { texto: 'solo letras y números', cumple: /^[\p{L}0-9]*$/u.test(password) },
  ]
}

export const passwordValida = (password: string) => requisitosPassword(password).every((r) => r.cumple)

/** El mismo mensaje de error que devuelve el backend, o null si la contraseña cumple. */
export function errorPassword(password: string) {
  const faltantes = requisitosPassword(password).filter((r) => !r.cumple)
  return faltantes.length ? `La contraseña no cumple: ${faltantes.map((r) => r.texto).join(', ')}. ${NOTA}` : null
}
