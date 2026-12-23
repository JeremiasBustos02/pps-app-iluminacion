/** Qué le falta o qué está mal en un campo. El campo lo nombra con aria-describedby. */
export function ErrorCampo({ id, mensaje }: { id: string; mensaje: string | null }) {
  if (!mensaje) return null
  return (
    <p id={id} className="mt-1 text-xs text-red-600">
      {mensaje}
    </p>
  )
}
