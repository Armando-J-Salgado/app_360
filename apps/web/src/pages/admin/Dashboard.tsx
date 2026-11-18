import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listParticipants, listTeams } from '../../lib/admin';

interface Summary {
  teams: number;
  participants: number;
}

const sections = [
  { to: '/admin/equipos', title: 'Equipos', description: 'Crear, renombrar y eliminar equipos.' },
  {
    to: '/admin/participantes',
    title: 'Participantes',
    description:
      'Ver participantes, filtrar por equipo, activar/desactivar y restablecer contraseñas.',
  },
  {
    to: '/admin/importar',
    title: 'Importar',
    description: 'Cargar participantes desde un archivo Excel con vista previa.',
  },
  {
    to: '/admin/resultados',
    title: 'Resultados',
    description: 'Promedios por participante, avance y exportación a Excel.',
  },
];

/** Índice del panel de administración: resumen y accesos a cada sección. */
export default function Dashboard() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const [teams, participants] = await Promise.all([listTeams(), listParticipants()]);
        if (mounted) setSummary({ teams: teams.length, participants: participants.length });
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'No fue posible cargar el resumen.');
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-slate-800">Resumen</h2>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Equipos</p>
          <p className="text-2xl font-bold text-slate-800">{summary ? summary.teams : '—'}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-sm text-slate-500">Participantes</p>
          <p className="text-2xl font-bold text-slate-800">
            {summary ? summary.participants : '—'}
          </p>
        </div>
      </div>

      <ul className="grid gap-4 sm:grid-cols-3">
        {sections.map((section) => (
          <li key={section.to}>
            <Link
              to={section.to}
              className="block h-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-indigo-300 hover:bg-indigo-50"
            >
              <span className="block font-semibold text-slate-800">{section.title}</span>
              <span className="mt-1 block text-sm text-slate-500">{section.description}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
