import { Icono } from './Icono'

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-sm text-suave">
      <span className="size-4 animate-spin rounded-full border-2 border-marca-200 border-t-marca-700" />
      {texto}
    </div>
  )
}

interface MensajeErrorProps {
  mensaje: string
  onReintentar?: () => void
  /** Qué se puede hacer, debajo del mensaje. */
  children?: React.ReactNode
}

export function MensajeError({ mensaje, onReintentar, children }: MensajeErrorProps) {
  return (
    <div className="flex gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <Icono nombre="alerta" width={18} height={18} className="mt-px shrink-0" />
      <div>
      <p>{mensaje}</p>
      {onReintentar && (
        <button onClick={onReintentar} className="mt-2 font-semibold underline underline-offset-2">
          Reintentar
        </button>
      )}
      {children}
      </div>
    </div>
  )
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-2xl bg-fondo text-slate-400" aria-hidden="true">
        <Icono nombre="buscar" width={20} height={20} />
      </span>
      <p className="max-w-sm text-sm text-suave">{children}</p>
    </div>
  )
}
