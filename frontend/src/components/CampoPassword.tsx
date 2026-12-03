import { useState, type InputHTMLAttributes } from 'react'
import { Icono } from './Icono'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { id: string }

/** Campo de contraseña con botón para mostrar u ocultar lo que se escribe. */
export function CampoPassword({ className = '', ...props }: Props) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={`campo pr-11 ${className}`} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-marca-500"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        aria-controls={props.id}
        title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      >
        <Icono nombre={visible ? 'ojoTachado' : 'ojo'} width={18} height={18} />
      </button>
    </div>
  )
}
