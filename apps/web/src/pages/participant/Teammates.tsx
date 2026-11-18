import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { getMyTeammates, type Teammate } from '../../lib/participant';

/**
 * G4 — Selección de compañero: lista los compañeros del equipo con su estado
 * ("Pendiente" / "Enviada ✓") y un contador de avance. Los ya evaluados quedan
 * deshabilitados.
 */
export default function Teammates() {
  const { user, logout } = useAuth();
  const [teammates, setTeammates] = useState<Teammate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const data = await getMyTeammates();
        if (mounted) setTeammates(data);
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'No fue posible cargar los compañeros.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const total = teammates.length;
  const done = teammates.filter((t) => t.already_evaluated).length;

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <header className="mx-auto mb-6 flex max-w-4xl items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800">Vista de Equipo</h1>
          <p className="truncate text-sm text-slate-500">Sesión iniciada como: {user?.email}</p>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          className="shrink-0 rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-300"
        >
          Cerrar Sesión
        </button>
      </header>

      <main className="mx-auto max-w-4xl space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-base font-semibold text-slate-800">Compañeros de equipo</h2>
          <p className="mt-1 text-sm text-slate-600" role="status">
            {done} de {total} evaluaciones enviadas
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-slate-500">Cargando compañeros...</p>
        ) : total === 0 ? (
          <p className="text-sm text-slate-500">No hay compañeros para evaluar.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {teammates.map((teammate) => (
              <li
                key={teammate.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">{teammate.full_name}</p>
                  <p
                    className={`mt-1 text-xs font-medium ${
                      teammate.already_evaluated ? 'text-green-600' : 'text-amber-600'
                    }`}
                  >
                    {teammate.already_evaluated ? 'Enviada ✓' : 'Pendiente'}
                  </p>
                </div>

                {teammate.already_evaluated ? (
                  <button
                    type="button"
                    disabled
                    aria-label={`Evaluar a ${teammate.full_name}`}
                    className="shrink-0 cursor-not-allowed rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-400"
                  >
                    Evaluar
                  </button>
                ) : (
                  <Link
                    to={`/evaluar/${teammate.id}`}
                    aria-label={`Evaluar a ${teammate.full_name}`}
                    className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700"
                  >
                    Evaluar
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
