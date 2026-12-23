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
  foco: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3Z',
  sol: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z M12 1.5v2 M12 20.5v2 M4.6 4.6 6 6 M18 18l1.4 1.4 M1.5 12h2 M20.5 12h2 M4.6 19.4 6 18 M18 6l1.4-1.4',
  luna: 'M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7Z',
  ojo: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  ojoTachado:
    'M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.6 3.5 M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6 M9.9 9.9a3 3 0 0 0 4.2 4.2 M3 3l18 18',
  focoApagado:
    'M9 18h6 M10 21h4 M8.4 13.8C6.9 12.7 6 10.9 6 9a6 6 0 0 1 .5-2.4 M9.2 3.7A6 6 0 0 1 18 9c0 1.900-.9 3.700-2.400 4.800 M3 3l18 18',
  parpadeo:
    'M9 18h6 M10 21h4 M12 5a5 5 0 0 0-3 9c.6.500 1 1.200 1 2h4c0-.800.400-1.500 1-2a5 5 0 0 0-3-9Z M3 10h1.500 M19.500 10H21 M4.500 3.500 6 5 M19.500 3.500 18 5',
  rama: 'M5 19C4 10 10 4 20 4c0 10-6 16-15 15Z M3 21 14 10',
  poste: 'M9 21 14 3 M7 8l12 3 M19 11v3 M3 21h14',
  rayo: 'M13 2 4 14h7l-1 8 9-12h-7l1-8Z',
  enchufe: 'M9 3v5 M15 3v5 M6 8h12v3a6 6 0 0 1-12 0V8Z M12 17v4',
  puntos: 'M5 12h.01 M12 12h.01 M19 12h.01',
  mira: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12Z M12 2v4 M12 18v4 M2 12h4 M18 12h4',
  ayuda: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M9.6 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1.1.8-1.1 1.7 M12 16.8h.01',
  camara: 'M4 8h3l2-3h6l2 3h3v11H4z M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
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
