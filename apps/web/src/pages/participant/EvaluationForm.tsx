import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CRITERIA, SCALE_LABELS, type ScoreLevel } from '@app360/shared';
import ScoreSelector from '../../components/ScoreSelector';
import {
  getMyParticipant,
  getMyTeammates,
  submitEvaluation,
  type MyParticipant,
} from '../../lib/participant';

type Scores = Record<number, ScoreLevel | null>;

const EMPTY_SCORES: Scores = { 1: null, 2: null, 3: null, 4: null, 5: null, 6: null };

/**
 * G5 — Envío de evaluación: muestra los 6 criterios, exige los 6 completos y pide una
 * confirmación con el resumen y el promedio antes de insertar. Las reglas reales
 * (mismo equipo, sin duplicados, inmutabilidad) las garantiza PostgreSQL (PLAN §E).
 */
export default function EvaluationForm() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [participant, setParticipant] = useState<MyParticipant | null>(null);
  const [evaluatedName, setEvaluatedName] = useState('el compañero');
  const [scores, setScores] = useState<Scores>(EMPTY_SCORES);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const [me, teammates] = await Promise.all([getMyParticipant(), getMyTeammates()]);
        if (!mounted) return;
        setParticipant(me);
        const mate = teammates.find((t) => t.id === id);
        if (mate) {
          setEvaluatedName(mate.full_name);
        } else {
          setLoadError('El compañero seleccionado no pertenece a tu equipo.');
        }
      } catch (err) {
        if (mounted) {
          setLoadError(err instanceof Error ? err.message : 'No fue posible cargar la evaluación.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [id]);

  const completed = useMemo(() => CRITERIA.every((c) => scores[c.id] !== null), [scores]);

  const average = useMemo(() => {
    const sum = CRITERIA.reduce((acc, c) => acc + (scores[c.id] ?? 0), 0);
    return sum / CRITERIA.length;
  }, [scores]);

  const handleConfirm = async () => {
    if (!participant || !id || !completed) return;

    try {
      setSubmitting(true);
      setError(null);
      await submitEvaluation({
        evaluator_id: participant.id,
        evaluated_id: id,
        team_id: participant.team_id,
        score_1: scores[1] as ScoreLevel,
        score_2: scores[2] as ScoreLevel,
        score_3: scores[3] as ScoreLevel,
        score_4: scores[4] as ScoreLevel,
        score_5: scores[5] as ScoreLevel,
        score_6: scores[6] as ScoreLevel,
      });
      navigate('/equipo');
    } catch (err) {
      setConfirming(false);
      setError(err instanceof Error ? err.message : 'No fue posible enviar la evaluación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <header className="mx-auto mb-6 max-w-3xl border-b border-slate-200 pb-4">
        <Link to="/equipo" className="text-sm font-medium text-indigo-600 hover:text-indigo-700">
          ← Volver al equipo
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-800">Evaluar a {evaluatedName}</h1>
        <p className="text-sm text-slate-500">
          Califica los 6 criterios. Todos son obligatorios para enviar.
        </p>
      </header>

      <main className="mx-auto max-w-3xl space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {loadError}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Cargando evaluación...</p>
        ) : loadError ? null : (
          <>
            {CRITERIA.map((criterion) => (
              <ScoreSelector
                key={criterion.id}
                criterion={criterion}
                value={scores[criterion.id] ?? null}
                onChange={(level) => setScores((prev) => ({ ...prev, [criterion.id]: level }))}
              />
            ))}

            {confirming ? (
              <section
                aria-label="Confirmación de evaluación"
                className="rounded-xl border border-indigo-200 bg-indigo-50 p-4"
              >
                <h2 className="text-base font-semibold text-indigo-900">
                  Resumen de la evaluación
                </h2>
                <ul className="mt-2 space-y-1 text-sm text-indigo-900">
                  {CRITERIA.map((criterion) => {
                    const level = scores[criterion.id] as ScoreLevel;
                    return (
                      <li key={criterion.id} className="flex justify-between gap-3">
                        <span className="min-w-0 truncate">{criterion.name}</span>
                        <span className="shrink-0 font-medium">
                          {level} · {SCALE_LABELS[level]}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-3 text-sm font-semibold text-indigo-900">
                  Promedio: <span>{average.toFixed(2)}</span>
                </p>
                <p className="mt-1 text-xs text-indigo-700">
                  No podrás modificarla una vez enviada.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleConfirm()}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Confirmar y enviar
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setConfirming(false)}
                    className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-300 disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                </div>
              </section>
            ) : (
              <button
                type="button"
                disabled={!completed}
                onClick={() => setConfirming(true)}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300 sm:w-auto"
              >
                Enviar
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
