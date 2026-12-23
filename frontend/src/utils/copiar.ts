/** Copia un texto. El portapapeles del navegador necesita HTTPS: sin él se usa el método viejo. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const previo = document.activeElement as HTMLElement | null
    const campo = document.createElement('textarea')
    campo.value = texto
    campo.readOnly = true // evita que se abra el teclado del celular
    campo.style.position = 'fixed'
    campo.style.opacity = '0'
    document.body.append(campo)
    campo.select()
    const copiado = document.execCommand('copy')
    campo.remove()
    previo?.focus({ preventScroll: true })
    return copiado
  }
}
