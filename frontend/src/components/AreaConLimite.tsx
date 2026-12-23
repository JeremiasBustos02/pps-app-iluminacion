import type { ComponentProps } from 'react'

/** Texto largo con tope de caracteres y contador a la vista. */
export function AreaConLimite({ id, value, maxLength, ...resto }: ComponentProps<'textarea'> & {
  id: string
  value: string
  maxLength: number
}) {
  const lleno = value.length >= maxLength
  return (
    <>
      <textarea id={id} value={value} maxLength={maxLength} aria-describedby={`${id}-contador`} {...resto} />
      <p id={`${id}-contador`} className={`mt-1 text-right text-xs ${lleno ? 'font-semibold text-amber-800' : 'text-suave'}`}>
        {value.length} de {maxLength} caracteres
      </p>
      {/* El contador no se anuncia en cada tecla; llegar al tope, sí */}
      <p role="status" className="sr-only">
        {lleno ? 'Llegaste al máximo de caracteres.' : ''}
      </p>
    </>
  )
}
