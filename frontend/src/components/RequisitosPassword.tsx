import { requisitosPassword } from '../utils/password'

/** Regla de contraseña: se dice una sola vez y cada parte se marca a medida que se escribe. */
export function RequisitosPassword({ id, password }: { id: string; password: string }) {
  const escribiendo = password.length > 0
  return (
    <ul id={id} className="mt-1 space-y-0.5 text-xs" aria-label="Requisitos de la contraseña">
      {requisitosPassword(password).map((r) => {
        const cumplido = escribiendo && r.cumple
        const color = cumplido ? 'text-green-700' : escribiendo ? 'text-red-600' : 'text-suave'
        return (
          <li key={r.texto} data-cumplido={cumplido} className={color}>
            <span aria-hidden="true">{cumplido ? '✓' : '○'} </span>
            {r.texto}
            <span className="sr-only">{cumplido ? ' (cumplido)' : ' (pendiente)'}</span>
          </li>
        )
      })}
    </ul>
  )
}
