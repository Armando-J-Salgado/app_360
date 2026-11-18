import { useState, type ChangeEvent } from 'react';
import {
  importParticipantsFile,
  type ImportReport,
  type ImportSummary,
  type RowStatus,
} from '../../lib/api';
import { supabase } from '../../lib/supabase';

const STATUS_LABELS: Record<RowStatus, string> = {
  new: 'Nuevo',
  update: 'Actualización',
  unchanged: 'Sin cambios',
  error: 'Error',
};

const STATUS_STYLES: Record<RowStatus, string> = {
  new: 'bg-green-100 text-green-700',
  update: 'bg-blue-100 text-blue-700',
  unchanged: 'bg-slate-200 text-slate-600',
  error: 'bg-red-100 text-red-700',
};

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function missingColumnsOf(err: unknown): string[] {
  const value = (err as { missingColumns?: unknown } | null)?.missingColumns;
  return Array.isArray(value) ? (value as string[]) : [];
}

function SummaryBlock({ summary }: { summary: ImportSummary }) {
  return (
    <section
      aria-label="Resumen de la importación"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <h3 className="mb-2 font-semibold text-slate-800">Resumen</h3>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-slate-600 sm:grid-cols-3">
        <li>Total: {summary.total}</li>
        <li>Nuevos: {summary.new}</li>
        <li>Actualizaciones: {summary.update}</li>
        <li>Sin cambios: {summary.unchanged}</li>
        <li>Errores: {summary.errors}</li>
        <li>Equipos: {summary.teams}</li>
      </ul>
    </section>
  );
}

function RowsTable({ report }: { report: ImportReport }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
      <table className="w-full min-w-[640px] text-left text-sm">
        <caption className="sr-only">Filas del archivo de importación</caption>
        <thead className="bg-slate-100 text-slate-600">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium">
              Fila
            </th>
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
              Estado
            </th>
            <th scope="col" className="px-3 py-2 font-medium">
              Mensajes
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {report.rows.map((row) => (
            <tr key={row.row}>
              <td className="px-3 py-2 text-slate-500">{row.row}</td>
              <td className="px-3 py-2 text-slate-600">{row.carnet}</td>
              <td className="px-3 py-2 text-slate-800">{row.name}</td>
              <td className="px-3 py-2 text-slate-600">Equipo {row.team || '—'}</td>
              <td className="px-3 py-2">
                <span
                  className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[row.status]}`}
                >
                  {STATUS_LABELS[row.status]}
                </span>
              </td>
              <td className="px-3 py-2 text-slate-600">{row.messages.join(' · ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Flujo G1: vista previa (dry run) y confirmación de la importación de participantes. */
export default function Import() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportReport | null>(null);
  const [result, setResult] = useState<ImportReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missingColumns, setMissingColumns] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const getToken = async (): Promise<string | null> => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setFile(e.target.files?.[0] ?? null);
    setPreview(null);
    setResult(null);
    setError(null);
    setMissingColumns([]);
  };

  const handlePreview = async () => {
    if (!file) {
      setError('Seleccione un archivo Excel (.xlsx).');
      return;
    }

    setLoading(true);
    setError(null);
    setMissingColumns([]);

    try {
      const token = await getToken();
      if (!token) throw new Error('No hay sesión activa. Inicie sesión nuevamente.');
      const report = await importParticipantsFile(file, token, { dryRun: true });
      setPreview(report);
      setResult(null);
    } catch (err) {
      setError(errorMessage(err, 'No fue posible generar la vista previa.'));
      setMissingColumns(missingColumnsOf(err));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!file) {
      setError('Seleccione un archivo Excel (.xlsx).');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = await getToken();
      if (!token) throw new Error('No hay sesión activa. Inicie sesión nuevamente.');
      const report = await importParticipantsFile(file, token, { dryRun: false });
      setResult(report);
    } catch (err) {
      setError(errorMessage(err, 'No fue posible importar el archivo.'));
      setMissingColumns(missingColumnsOf(err));
    } finally {
      setLoading(false);
    }
  };

  const shownReport = result ?? preview;

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-slate-800">Importar participantes</h2>

      <p className="text-sm text-slate-600">
        Suba el archivo Excel (.xlsx) con las columnas Nombre, Carnet y Equipo. Primero genere una
        vista previa y, si todo está correcto, confirme la importación.
      </p>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <p>{error}</p>
          {missingColumns.length > 0 && (
            <p className="mt-1">Faltan columnas: {missingColumns.join(', ')}</p>
          )}
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label htmlFor="import-file" className="mb-1 block text-sm font-medium text-slate-700">
            Archivo de participantes (.xlsx)
          </label>
          <input
            id="import-file"
            type="file"
            accept=".xlsx"
            onChange={handleFileChange}
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100"
          />
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => void handlePreview()}
            disabled={loading}
            className="rounded-lg bg-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-300 disabled:opacity-50"
          >
            Vista previa
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!preview || loading}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            Confirmar importación
          </button>
        </div>
      </div>

      {shownReport && (
        <div className="space-y-4">
          {result ? (
            <h3 className="font-semibold text-slate-800">Resultado de la importación</h3>
          ) : (
            <h3 className="font-semibold text-slate-800">Vista previa</h3>
          )}
          <SummaryBlock summary={shownReport.summary} />
          <RowsTable report={shownReport} />
        </div>
      )}
    </div>
  );
}
