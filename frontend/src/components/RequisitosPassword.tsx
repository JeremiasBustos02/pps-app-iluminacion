import { errorPassword, requisitosPassword, TEXTO_REGLA } from '../utils/password'

/** Regla de contraseña con tildes que se marcan a medida que se escribe. */
export function RequisitosPassword({ id, password }: { id: string; password: string }) {
  const escribiendo = password.length > 0
  const error = escribiendo ? errorPassword(password) : null

  return (
    <div id={id} className="mt-1 text-xs">
      <p className={error ? 'text-red-600' : 'text-suave'}>{error ?? TEXTO_REGLA}</p>
      <ul className="mt-1 space-y-0.5" aria-label="Requisitos de la contraseña">
        {requisitosPassword(password).map((r) => {
          const cumplido = escribiendo && r.cumple
          return (
            <li key={r.texto} data-cumplido={cumplido} className={cumplido ? 'text-green-700' : 'text-suave'}>
              <span aria-hidden="true">{cumplido ? '✓' : '○'} </span>
              {r.texto}
              <span className="sr-only">{cumplido ? ' (cumplido)' : ' (pendiente)'}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
