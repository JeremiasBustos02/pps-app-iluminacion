import { Icono } from './Icono'

export function Paginacion({ pagina, totalPaginas, onCambiar, etiqueta = 'Páginas' }: {
  pagina: number
  totalPaginas: number
  onCambiar: (pagina: number) => void
  /** Para distinguirlas si hay más de una en la pantalla. */
  etiqueta?: string
}) {
  if (totalPaginas <= 1) return null
  return (
    <nav aria-label={etiqueta} className="mt-4 flex items-center justify-between gap-3">
      <button className="btn-secundario min-h-11" disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>
        <Icono nombre="flechaIzq" width={16} height={16} />
        Anterior
      </button>
      <span className="text-sm text-suave">
        Página {pagina} de {totalPaginas}
      </span>
      <button className="btn-secundario min-h-11" disabled={pagina >= totalPaginas} onClick={() => onCambiar(pagina + 1)}>
        Siguiente
        <Icono nombre="flechaDer" width={16} height={16} />
      </button>
    </nav>
  )
}
