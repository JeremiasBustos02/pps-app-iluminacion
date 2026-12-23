import type { Avisos } from '../utils/avisos'
import { ERROR_CELULAR, normalizarCelular } from '../utils/telefono'

export function CampoCelular({ valor, onCambio }: { valor: string; onCambio: (celular: string) => void }) {
  const invalido = normalizarCelular(valor) === null
  return (
    <div>
      <label className="etiqueta" htmlFor="celular">Celular (opcional)</label>
      <input
        id="celular"
        className="campo"
        type="tel"
        autoComplete="tel"
        placeholder="2262 15-123456"
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        aria-invalid={invalido}
        aria-describedby={invalido ? 'error-celular' : undefined}
      />
      {invalido && (
        <p id="error-celular" className="mt-1 text-xs text-red-600">
          {ERROR_CELULAR}
        </p>
      )}
    </div>
  )
}

/** Consentimiento para recibir avisos (RF-12): siempre arranca sin marcar, lo elige el vecino. */
export function CasillasAvisos({ avisos, onCambio }: { avisos: Avisos; onCambio: (cambio: Partial<Avisos>) => void }) {
  const conCelular = !!normalizarCelular(avisos.celular)
  return (
    <fieldset>
      <legend className="etiqueta">Avisos sobre tus reclamos (opcional)</legend>
      <div className="space-y-2 text-sm">
        <label className="flex items-start gap-2.5">
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-marca-700"
            checked={avisos.avisosEmail}
            onChange={(e) => onCambio({ avisosEmail: e.target.checked })}
          />
          Acepto recibir avisos por mail
        </label>
        <label className={`flex items-start gap-2.5 ${conCelular ? '' : 'text-suave'}`}>
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-marca-700"
            checked={avisos.avisosWhatsapp && conCelular}
            disabled={!conCelular}
            onChange={(e) => onCambio({ avisosWhatsapp: e.target.checked })}
          />
          <span>
            Acepto recibir avisos por WhatsApp
            {!conCelular && <span className="block text-xs">Para elegirlo, cargá tu celular.</span>}
          </span>
        </label>
      </div>
      <p className="mt-2 text-xs text-suave">
        Te escribimos solo por novedades de tus reclamos: número de seguimiento y estado. Podés darte de baja cuando
        quieras desde tu perfil.
      </p>
    </fieldset>
  )
}
