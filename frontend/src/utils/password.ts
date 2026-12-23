/**
 * Regla de las contraseñas nuevas. Repite la de ReglaPassword.java (que es la que decide):
 * si cambia una, cambiar la otra.
 */
export const LARGO_MINIMO = 8

export function requisitosPassword(password: string) {
  return [
    { texto: `Mínimo ${LARGO_MINIMO} caracteres`, cumple: [...password].length >= LARGO_MINIMO },
    { texto: 'Al menos una mayúscula', cumple: /\p{Lu}/u.test(password) },
    { texto: 'Solo letras y números, sin símbolos ni espacios', cumple: /^[\p{L}0-9]*$/u.test(password) },
  ]
}

export const passwordValida = (password: string) => requisitosPassword(password).every((r) => r.cumple)
