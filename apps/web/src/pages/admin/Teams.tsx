import { useEffect, useState, type FormEvent } from 'react';
import { createTeam, deleteTeam, listTeams, renameTeam, type Team } from '../../lib/admin';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/** CRUD de equipos: listar, crear, renombrar y eliminar. */
export default function Teams() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [newName, setNewName] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    listTeams()
      .then((data) => {
        if (mounted) setTeams(data);
      })
      .catch((err: unknown) => {
        if (mounted) setError(errorMessage(err, 'No fue posible cargar los equipos.'));
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) {
      setError('El nombre del equipo no puede estar vacío.');
      return;
    }

    try {
      const team = await createTeam(name);
      setTeams((prev) => [...prev, team]);
      setNewName('');
      setError(null);
      setNotice('Equipo creado correctamente.');
    } catch (err) {
      setError(errorMessage(err, 'No fue posible crear el equipo.'));
    }
  };

  const handleRename = async (team: Team) => {
    const name = (drafts[team.id] ?? team.name).trim();
    if (!name) {
      setError('El nombre del equipo no puede estar vacío.');
      return;
    }
    if (name === team.name) return;

    try {
      await renameTeam(team.id, name);
      setTeams((prev) => prev.map((t) => (t.id === team.id ? { ...t, name } : t)));
      setError(null);
      setNotice('Equipo renombrado correctamente.');
    } catch (err) {
      setError(errorMessage(err, 'No fue posible renombrar el equipo.'));
    }
  };

  const handleDelete = async (team: Team) => {
    try {
      await deleteTeam(team.id);
      setTeams((prev) => prev.filter((t) => t.id !== team.id));
      setError(null);
      setNotice('Equipo eliminado correctamente.');
    } catch (err) {
      // Si el equipo tiene participantes la BD responde 23503 y muestra un mensaje legible.
      setError(errorMessage(err, 'No fue posible eliminar el equipo.'));
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-slate-800">Equipos</h2>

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

      <form
        onSubmit={handleCreate}
        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label htmlFor="team-name" className="mb-1 block text-sm font-medium text-slate-700">
            Nombre del equipo
          </label>
          <input
            id="team-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Ej.: 4"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
        >
          Crear equipo
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-slate-500">Cargando equipos...</p>
      ) : teams.length === 0 ? (
        <p className="text-sm text-slate-500">Aún no hay equipos registrados.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-sm">
          {teams.map((team) => (
            <li
              key={team.id}
              className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="font-medium text-slate-800">Equipo {team.name}</span>
              <div className="flex items-center gap-2">
                <label htmlFor={`rename-${team.id}`} className="sr-only">
                  Nuevo nombre para equipo {team.name}
                </label>
                <input
                  id={`rename-${team.id}`}
                  value={drafts[team.id] ?? team.name}
                  onChange={(e) => setDrafts((prev) => ({ ...prev, [team.id]: e.target.value }))}
                  className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
                <button
                  type="button"
                  onClick={() => void handleRename(team)}
                  className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-300"
                >
                  Renombrar
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(team)}
                  aria-label={`Eliminar equipo ${team.name}`}
                  className="rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-100"
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
