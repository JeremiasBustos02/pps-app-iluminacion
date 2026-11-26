import type { SVGProps } from 'react'

const RUTAS = {
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  ruta: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z M8 17h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16',
  caja: 'M21 8 12 3 3 8v8l9 5 9-5V8Z M3 8l9 5 9-5 M12 13v8',
  grafico: 'M5 20V12 M12 20V5 M19 20v-6',
  campana: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z M10 20a2 2 0 0 0 4 0',
  portapapeles: 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M9 12h6 M9 16h6',
  usuario: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M4 21a8 8 0 0 1 16 0',
  buscar: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z M20 20l-4-4',
  flechaIzq: 'M19 12H5 M11 6l-6 6 6 6',
  flechaDer: 'M9 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  checkCirculo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M8 12.5l2.8 2.8L16.5 9.5',
  mas: 'M12 5v14 M5 12h14',
  cerrar: 'M6 6l12 12 M18 6 6 18',
  salir: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10',
  llave: 'M14.5 9.5a4.5 4.5 0 1 1-1.3-3.2L21 14v3h-3v2h-2v2h-3l-1.2-1.2 M8.5 9.5h.01',
  alerta: 'M12 3 2 20h20L12 3Z M12 10v4 M12 17h.01',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2',
} as const

export type NombreIcono = keyof typeof RUTAS

export function Icono({ nombre, ...props }: { nombre: NombreIcono } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      width={18}
      height={18}
      {...props}
    >
      <path d={RUTAS[nombre]} />
    </svg>
  )
}
