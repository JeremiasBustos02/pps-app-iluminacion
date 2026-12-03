import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AvisoContext, type TipoAviso } from './avisoContexto'
import { Icono } from './Icono'

interface Aviso {
  id: number
  texto: string
  tipo: TipoAviso
}

const DURACION_MS = 4000

/** Avisos breves (toasts) para confirmar que una acción se realizó. */
export function AvisoProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([])

  const quitar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), [])
  const avisar = useCallback((texto: string, tipo: TipoAviso = 'exito') => {
    setAvisos((a) => [...a, { id: Date.now() + Math.random(), texto, tipo }])
  }, [])
  const valor = useMemo(() => ({ avisar }), [avisar])

  return (
    <AvisoContext.Provider value={valor}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[1400] flex flex-col items-center gap-2 px-4 md:inset-x-auto md:right-6 md:items-end"
        role="status"
        aria-live="polite"
      >
        {avisos.map((a) => (
          <ItemAviso key={a.id} aviso={a} onCerrar={() => quitar(a.id)} />
        ))}
      </div>
    </AvisoContext.Provider>
  )
}

function ItemAviso({ aviso, onCerrar }: { aviso: Aviso; onCerrar: () => void }) {
  useEffect(() => {
    const t = setTimeout(onCerrar, DURACION_MS)
    return () => clearTimeout(t)
  }, [onCerrar])

  const estilo = aviso.tipo === 'exito' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'
  return (
    <div
      data-testid="aviso"
      className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-lg ${estilo}`}
    >
      <Icono nombre={aviso.tipo === 'exito' ? 'checkCirculo' : 'alerta'} width={18} height={18} className="mt-px shrink-0" />
      <p className="flex-1">{aviso.texto}</p>
      <button onClick={onCerrar} aria-label="Cerrar aviso" className="opacity-60 hover:opacity-100">
        <Icono nombre="cerrar" width={14} height={14} />
      </button>
    </div>
  )
}
