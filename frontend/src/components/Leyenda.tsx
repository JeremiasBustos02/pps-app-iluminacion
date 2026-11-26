import { COLOR_HEX, COLOR_TEXTO } from '../utils/format'

const ORDEN = ['VERDE', 'AMARILLO', 'ROJO', 'GRIS'] as const

export function Punto({ color }: { color: keyof typeof COLOR_HEX }) {
  return (
    <span
      className="inline-block size-2.5 shrink-0 rounded-full"
      style={{ backgroundColor: COLOR_HEX[color] }}
    />
  )
}

export function Leyenda({ compacta = false }: { compacta?: boolean }) {
  return (
    <ul className={compacta ? 'flex flex-wrap gap-x-5 gap-y-1' : 'grid grid-cols-2 gap-x-4 gap-y-2'}>
      {ORDEN.map((c) => (
        <li key={c} className={`flex items-center gap-2 ${compacta ? 'text-[11px]' : 'text-xs'} text-suave`}>
          <Punto color={c} />
          {COLOR_TEXTO[c]}
        </li>
      ))}
    </ul>
  )
}
