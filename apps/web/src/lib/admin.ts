import { supabase } from './supabase';

export interface Team {
  id: string;
  name: string;
}

export interface AdminParticipant {
  id: string;
  carnet: string;
  full_name: string;
  team_id: string;
  active: boolean;
  /** Relación `teams(name)`; Supabase puede devolver objeto o arreglo según el tipo. */
  teams: unknown;
}

/** Nombre del equipo de un participante, tolerante a la forma de la relación anidada. */
export function teamNameOf(participant: AdminParticipant): string {
  const teams = participant.teams;
  if (Array.isArray(teams)) {
    const first = teams[0] as { name?: string } | undefined;
    return first?.name ?? '';
  }
  if (teams && typeof teams === 'object' && 'name' in teams) {
    return String((teams as { name?: string }).name ?? '');
  }
  return '';
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
}

function toError(
  error: PostgrestErrorLike | null,
  fallback: string,
  uniqueFallback?: string
): Error {
  // 23505 = unique_violation (p. ej. nombre de equipo duplicado)
  if (error?.code === '23505' && uniqueFallback) {
    return new Error(uniqueFallback);
  }
  return new Error(error?.message || fallback);
}

export async function listTeams(): Promise<Team[]> {
  const { data, error } = await supabase.from('teams').select('id, name').order('name');
  if (error) throw toError(error, 'No fue posible cargar los equipos.');
  return (data ?? []) as Team[];
}

export async function createTeam(name: string): Promise<Team> {
  const { data, error } = await supabase.from('teams').insert({ name }).select('id, name').single();
  if (error)
    throw toError(error, 'No fue posible crear el equipo.', 'Ya existe un equipo con ese nombre.');
  return data as Team;
}

export async function renameTeam(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('teams').update({ name }).eq('id', id);
  if (error)
    throw toError(
      error,
      'No fue posible renombrar el equipo.',
      'Ya existe un equipo con ese nombre.'
    );
}

export async function deleteTeam(id: string): Promise<void> {
  const { error } = await supabase.from('teams').delete().eq('id', id);
  if (error) {
    if (error.code === '23503') {
      throw new Error('No se puede eliminar el equipo porque tiene participantes asignados.');
    }
    throw toError(error, 'No fue posible eliminar el equipo.');
  }
}

export async function listParticipants(): Promise<AdminParticipant[]> {
  const { data, error } = await supabase
    .from('participants')
    .select('id, carnet, full_name, team_id, active, teams(name)')
    .order('full_name');
  if (error) throw toError(error, 'No fue posible cargar los participantes.');
  return (data ?? []) as unknown as AdminParticipant[];
}

export async function setParticipantActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('participants').update({ active }).eq('id', id);
  if (error) throw toError(error, 'No fue posible actualizar el participante.');
}
