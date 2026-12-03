import { createContext, useContext } from 'react'

export type TipoAviso = 'exito' | 'error'

export const AvisoContext = createContext<{ avisar: (texto: string, tipo?: TipoAviso) => void } | null>(null)

export function useAviso() {
  const ctx = useContext(AvisoContext)
  if (!ctx) throw new Error('useAviso debe usarse dentro de AvisoProvider')
  return ctx.avisar
}
