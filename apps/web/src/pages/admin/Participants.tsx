import { useEffect, useMemo, useState } from 'react';
import {
  listParticipants,
  listTeams,
  setParticipantActive,
  teamNameOf,
  type AdminParticipant,
  type Team,
} from '../../lib/admin';
import { resetParticipantPassword } from '../../lib/api';
import { supabase } from '../../lib/supabase';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/** Lista de participantes con filtro por equipo, estado y acciones de administración. */
export default function Participants() {
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamFilter, setTeamFilter] = useState('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      try {
        const [teamsData, participantsData] = await Promise.all([listTeams(), listParticipants()]);
        if (mounted) {
          setTeams(teamsData);
          setParticipants(participantsData);
        }
      } catch (err) {
        if (mounted) setError(errorMessage(err, 'No fue posible cargar los participantes.'));
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const filtered = useMemo(
    () =>
      teamFilter === 'all' ? participants : participants.filter((p) => p.team_id === teamFilter),
    [participants, teamFilter]
  );

  const handleToggleActive = async (participant: AdminParticipant) => {
    try {
      setBusyId(participant.id);
      await setParticipantActive(participant.id, !participant.active);
      setParticipants((prev) =>
        prev.map((p) => (p.id === participant.id ? { ...p, active: !p.active } : p))
      );
      setError(null);
      setNotice(`Participante ${!participant.active ? 'activado' : 'desactivado'} correctamente.`);
    } catch (err) {
      setError(errorMessage(err, 'No fue posible actualizar el participante.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (participant: AdminParticipant) => {
    try {
      setBusyId(participant.id);
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) {
        setError('No hay sesión activa. Inicie sesión nuevamente.');
        return;
      }

      const res = await resetParticipantPassword(participant.id, token);
      setError(null);
      setNotice(res.message || 'Contraseña restablecida.');
    } catch (err) {
      setError(errorMessage(err, 'No fue posible restablecer la contraseña.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-lg font-semibold text-slate-800">Participantes</h2>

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

      <div className="max-w-xs">
        <label htmlFor="team-filter" className="mb-1 block text-sm font-medium text-slate-700">
          Filtrar por equipo
        </label>
        <select
          id="team-filter"
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
        >
          <option value="all">Todos los equipos</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              Equipo {team.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Cargando participantes...</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-slate-500">No hay participantes para mostrar.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-100 text-slate-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  Nombre
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Carnet
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Equipo
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Estado
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((participant) => (
                <tr key={participant.id}>
                  <td className="px-3 py-2 font-medium text-slate-800">{participant.full_name}</td>
                  <td className="px-3 py-2 text-slate-600">{participant.carnet}</td>
                  <td className="px-3 py-2 text-slate-600">
                    Equipo {teamNameOf(participant) || '—'}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        participant.active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {participant.active ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === participant.id}
                        onClick={() => void handleToggleActive(participant)}
                        aria-label={`${participant.active ? 'Desactivar' : 'Activar'} ${participant.full_name}`}
                        className="rounded-lg bg-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-300 disabled:opacity-50"
                      >
                        {participant.active ? 'Desactivar' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === participant.id}
                        onClick={() => void handleResetPassword(participant)}
                        aria-label={`Restablecer contraseña de ${participant.full_name}`}
                        className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-50"
                      >
                        Restablecer contraseña
                      </button>
                    </div>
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
