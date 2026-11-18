import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CRITERIA } from '@app360/shared';
import {
  errorMessage,
  formatAverage,
  listEvaluationDetail,
  listResults,
  type DetailRow,
  type ResultRow,
} from '../../lib/results';

/** Detalle de resultados de una persona: promedios por criterio y evaluaciones recibidas. */
export default function ResultDetail() {
  const { id } = useParams<{ id: string }>();
  const [result, setResult] = useState<ResultRow | null>(null);
  const [details, setDetails] = useState<DetailRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    if (!id) {
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const [resultsData, detailData] = await Promise.all([
          listResults(),
          listEvaluationDetail(id),
        ]);
        if (mounted) {
          setResult(resultsData.find((r) => r.participant_id === id) ?? null);
          setDetails(detailData);
        }
      } catch (err) {
        if (mounted) setError(errorMessage(err, 'No fue posible cargar el detalle.'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [id]);

  const hasPerson = Boolean(result) || details.length > 0;
  const personName = result?.full_name ?? details[0]?.evaluated_name ?? '';
  const personCarnet = result?.carnet ?? details[0]?.evaluated_carnet ?? '';
  const criterionAverages = result
    ? [result.avg_c1, result.avg_c2, result.avg_c3, result.avg_c4, result.avg_c5, result.avg_c6]
    : [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link
          to="/admin/resultados"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
        >
          ← Volver a resultados
        </Link>
        <h2 className="text-lg font-semibold text-slate-800">Detalle de resultados</h2>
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
        <p className="text-sm text-slate-500">Cargando detalle...</p>
      ) : !hasPerson ? (
        <p className="text-sm text-slate-500">No se encontró el participante.</p>
      ) : (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-base font-semibold text-slate-800">{personName}</p>
            <p className="text-sm text-slate-500">Carnet: {personCarnet}</p>
            <p className="text-sm text-slate-500">
              Equipo: {result ? `Equipo ${result.team_name}` : '—'}
            </p>
            <p className="text-sm text-slate-500">
              Promedio final: {formatAverage(result?.final_average ?? null)}
            </p>
          </div>

          <section aria-labelledby="criteria-heading" className="space-y-2">
            <h3 id="criteria-heading" className="text-base font-semibold text-slate-800">
              Promedios por criterio
            </h3>
            <ul className="grid gap-2 sm:grid-cols-2">
              {CRITERIA.map((criterion, index) => (
                <li
                  key={criterion.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  <span className="text-slate-700">{criterion.name}</span>
                  <span className="font-semibold text-slate-800">
                    {formatAverage(criterionAverages[index])}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="evaluations-heading" className="space-y-2">
            <h3 id="evaluations-heading" className="text-base font-semibold text-slate-800">
              Evaluaciones recibidas
            </h3>
            {details.length === 0 ? (
              <p className="text-sm text-slate-500">Aún no ha recibido evaluaciones.</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Evaluador
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Carnet
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Fecha
                      </th>
                      {CRITERIA.map((criterion) => (
                        <th scope="col" key={criterion.id} className="px-3 py-2 font-medium">
                          C{criterion.id}
                        </th>
                      ))}
                      <th scope="col" className="px-3 py-2 font-medium">
                        Promedio
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {details.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {row.evaluator_name}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.evaluator_carnet}</td>
                        <td className="px-3 py-2 text-slate-600">
                          {new Date(row.submitted_at).toLocaleDateString()}
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.score_1}</td>
                        <td className="px-3 py-2 text-slate-600">{row.score_2}</td>
                        <td className="px-3 py-2 text-slate-600">{row.score_3}</td>
                        <td className="px-3 py-2 text-slate-600">{row.score_4}</td>
                        <td className="px-3 py-2 text-slate-600">{row.score_5}</td>
                        <td className="px-3 py-2 text-slate-600">{row.score_6}</td>
                        <td className="px-3 py-2 font-medium text-slate-800">
                          {formatAverage(row.average)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
