import { useEffect, useRef, useState } from 'react'
import { Icono } from './Icono'

/** Campo de búsqueda: avisa un rato después de que se deja de tipear, no con cada letra. */
export function Buscador({ valor, etiqueta, placeholder, onBuscar }: {
  /** La búsqueda aplicada. Si cambia desde afuera, el campo la sigue. */
  valor: string
  etiqueta: string
  placeholder: string
  onBuscar: (texto: string) => void
}) {
  const [texto, setTexto] = useState(valor)
  const avisado = useRef(valor)

  // Se llama a la versión de ese momento, no a la que había al escribir: si no, pisaría un filtro cambiado en el medio
  const buscarActual = useRef(onBuscar)
  useEffect(() => {
    buscarActual.current = onBuscar
  })

  useEffect(() => {
    if (valor === avisado.current) return
    avisado.current = valor
    setTexto(valor)
  }, [valor])

  useEffect(() => {
    const limpio = texto.trim()
    if (limpio === avisado.current) return
    const espera = setTimeout(() => {
      avisado.current = limpio
      buscarActual.current(limpio)
    }, 350)
    return () => clearTimeout(espera)
  }, [texto])

  return (
    <div className="relative flex-1">
      <Icono
        nombre="buscar"
        width={16}
        height={16}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-suave"
      />
      <input
        type="search"
        className="campo min-h-11 pl-9"
        placeholder={placeholder}
        aria-label={etiqueta}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
    </div>
  )
}
