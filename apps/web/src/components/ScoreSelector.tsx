import { SCALE_LABELS, type Criterion, type ScoreLevel } from '@app360/shared';

const LEVELS: readonly ScoreLevel[] = [1, 2, 3, 4, 5];

export interface ScoreSelectorProps {
  /** Criterio a evaluar (nombre + descripciones literales de cada nivel). */
  criterion: Criterion;
  /** Nivel seleccionado o `null` si aún está pendiente. */
  value: ScoreLevel | null;
  /** Notifica el nivel elegido. */
  onChange: (level: ScoreLevel) => void;
}

/**
 * Selector de puntuación para un criterio: 5 opciones con la etiqueta de escala y la
 * descripción literal del nivel. Las opciones se apilan verticalmente para no requerir
 * scroll horizontal en pantallas desde 360 px.
 */
export default function ScoreSelector({ criterion, value, onChange }: ScoreSelectorProps) {
  return (
    <fieldset className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <legend className="px-1 text-sm font-semibold text-slate-800">{criterion.name}</legend>

      <p className="mt-1">
        {value === null ? (
          <span className="inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
            Pendiente
          </span>
        ) : (
          <span className="inline-block rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
            {value} · {SCALE_LABELS[value]}
          </span>
        )}
      </p>

      <div role="radiogroup" aria-label={criterion.name} className="mt-3 flex flex-col gap-2">
        {LEVELS.map((level) => (
          <label
            key={level}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 transition-colors hover:border-indigo-300 has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-50"
          >
            <input
              type="radio"
              name={`criterion-${criterion.id}`}
              value={level}
              checked={value === level}
              onChange={() => onChange(level)}
              aria-label={`${criterion.name}: ${level} ${SCALE_LABELS[level]}`}
              className="mt-1 h-4 w-4 shrink-0 accent-indigo-600"
            />
            <span className="min-w-0">
              <span className="block text-sm font-medium text-slate-800">
                {SCALE_LABELS[level]}
              </span>
              <span className="block text-xs text-slate-500">{criterion.levels[level]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
