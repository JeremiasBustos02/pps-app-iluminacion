import { useTema } from '../utils/tema'
import { Icono } from './Icono'

/** Alterna entre tema claro y oscuro. `sobreColor` para usarlo encima de las barras azules. */
export function BotonTema({
  sobreColor,
  conTexto,
  className = '',
}: {
  sobreColor?: boolean
  conTexto?: boolean
  className?: string
}) {
  const { tema, alternar } = useTema()
  const oscuro = tema === 'oscuro'
  const etiqueta = oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'
  const estilo = sobreColor
    ? 'text-white/75 hover:bg-white/10 hover:text-white'
    : 'border border-borde bg-superficie text-slate-600 shadow-suave hover:bg-slate-50 hover:text-tinta'
  return (
    <button
      type="button"
      onClick={alternar}
      className={`inline-flex items-center gap-2 rounded-lg p-2 text-sm font-medium transition ${estilo} ${className}`}
      aria-label={etiqueta}
      aria-pressed={oscuro}
      title={etiqueta}
    >
      <Icono nombre={oscuro ? 'sol' : 'luna'} width={18} height={18} />
      {conTexto && <span className="pr-1">{oscuro ? 'Tema claro' : 'Tema oscuro'}</span>}
    </button>
  )
}
