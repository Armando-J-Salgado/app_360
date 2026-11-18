import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  downloadResults,
  errorMessage,
  expectedEvaluations,
  formatAverage,
  listProgress,
  listResults,
  type ProgressRow,
  type ResultRow,
} from '../../lib/results';
import { listParticipants, type AdminParticipant } from '../../lib/admin';
import { supabase } from '../../lib/supabase';

/** Pantalla Resultados: tabla de promedios por participante, avance y exportación a Excel. */
export default function Results() {
  const [results, setResults] = useState<ResultRow[]>([]);
  const [progress, setProgress] = useState<ProgressRow[]>([]);
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [teamFilter, setTeamFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const [resultsData, progressData, participantsData] = await Promise.all([
          listResults(),
          listProgress(),
          listParticipants(),
        ]);
        if (mounted) {
          setResults(resultsData);
          setProgress(progressData);
          setParticipants(participantsData);
        }
      } catch (err) {
        if (mounted) setError(errorMessage(err, 'No fue posible cargar los resultados.'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const teams = useMemo(
    () => Array.from(new Set(results.map((r) => r.team_name))).sort((a, b) => a.localeCompare(b)),
    [results]
  );

  const visible = useMemo(() => {
    const filtered =
      teamFilter === 'all' ? results : results.filter((r) => r.team_name === teamFilter);
    return [...filtered].sort((a, b) => {
      const av = a.final_average;
      const bv = b.final_average;
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      return bv - av;
    });
  }, [results, teamFilter]);

  const summary = useMemo(
    () => ({
      sent: progress.reduce((acc, p) => acc + Number(p.done_count || 0), 0),
      expected: expectedEvaluations(participants),
    }),
    [progress, participants]
  );

  const handleExport = async () => {
    try {
      setExporting(true);
      setError(null);
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setError('No hay sesión activa. Inicie sesión nuevamente.');
        return;
      }

      const blob = await downloadResults(token);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'resultados-360.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice('Exportación lista. Revise sus descargas.');
    } catch (err) {
      setError(errorMessage(err, 'No fue posible exportar los resultados.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-800">Resultados</h2>
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting}
          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          {exporting ? 'Exportando...' : 'Exportar a Excel'}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
        >
          {notice}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Evaluaciones enviadas</p>
          <p className="text-2xl font-bold text-slate-800">{summary.sent}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Evaluaciones esperadas</p>
          <p className="text-2xl font-bold text-slate-800">{summary.expected}</p>
        </div>
      </div>

      <div className="max-w-xs">
        <label
          htmlFor="results-team-filter"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          Filtrar por equipo
        </label>
        <select
          id="results-team-filter"
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
        >
          <option value="all">Todos los equipos</option>
          {teams.map((team) => (
            <option key={team} value={team}>
              Equipo {team}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Cargando resultados...</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-slate-500">No hay resultados para mostrar.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Carnet
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Nombre
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Equipo
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Recibidas
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Promedio final
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Detalle
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((row) => (
                <tr key={row.participant_id}>
                  <td className="px-3 py-2 text-slate-600">{row.carnet}</td>
                  <td className="px-3 py-2 font-medium text-slate-800">{row.full_name}</td>
                  <td className="px-3 py-2 text-slate-600">Equipo {row.team_name}</td>
                  <td className="px-3 py-2 text-slate-600">{row.received_count}</td>
                  <td className="px-3 py-2 font-medium text-slate-800">
                    {formatAverage(row.final_average)}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      to={`/admin/resultados/${row.participant_id}`}
                      className="font-medium text-indigo-600 hover:text-indigo-800"
                    >
                      Ver detalle
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
