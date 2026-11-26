export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-10 text-sm text-suave">
      <span className="size-4 animate-spin rounded-full border-2 border-marca-200 border-t-marca-700" />
      {texto}
    </div>
  )
}

export function MensajeError({ mensaje, onReintentar }: { mensaje: string; onReintentar?: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <p>{mensaje}</p>
      {onReintentar && (
        <button onClick={onReintentar} className="mt-2 font-semibold underline underline-offset-2">
          Reintentar
        </button>
      )}
    </div>
  )
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-center text-sm text-suave">{children}</p>
}
