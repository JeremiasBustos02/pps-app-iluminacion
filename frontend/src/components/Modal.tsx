import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icono } from './Icono'

interface Props {
  titulo: string
  abierto: boolean
  onCerrar: () => void
  children: ReactNode
}

const ENFOCABLES = 'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])'

export function Modal({ titulo, abierto, onCerrar, children }: Props) {
  const idTitulo = useId()
  const cuerpo = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [abierto, onCerrar])

  // Al abrir, el foco va al primer campo; al cerrar, vuelve al control que abrió el modal
  useEffect(() => {
    if (!abierto) return
    const previo = document.activeElement as HTMLElement | null
    cuerpo.current?.querySelector<HTMLElement>(ENFOCABLES)?.focus()
    return () => previo?.focus?.()
  }, [abierto])

  if (!abierto) return null
  return (
    <div
      className="fixed inset-0 z-[1300] flex items-end justify-center bg-slate-900/40 p-4 backdrop-blur-sm sm:items-center"
      onClick={onCerrar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col rounded-2xl bg-superficie shadow-elevada"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-borde px-6 py-4">
          <h2 id={idTitulo} className="text-lg font-bold">{titulo}</h2>
          <button onClick={onCerrar} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-tinta" aria-label="Cerrar">
            <Icono nombre="cerrar" />
          </button>
        </div>
        <div ref={cuerpo} className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  )
}
