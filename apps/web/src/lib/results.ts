import { supabase } from './supabase';

const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/** Fila de la vista `v_results`: promedios por criterio y promedio final por participante. */
export interface ResultRow {
  participant_id: string;
  carnet: string;
  full_name: string;
  team_name: string;
  received_count: number;
  avg_c1: number | null;
  avg_c2: number | null;
  avg_c3: number | null;
  avg_c4: number | null;
  avg_c5: number | null;
  avg_c6: number | null;
  final_average: number | null;
}

/** Fila de la vista `v_progress`: evaluaciones enviadas vs. esperadas por participante. */
export interface ProgressRow {
  participant_id: string;
  carnet: string;
  full_name: string;
  team_name: string;
  done_count: number;
  expected_count: number;
}

/** Fila de la vista `v_evaluation_detail`: una evaluación recibida con sus 6 puntajes. */
export interface DetailRow {
  id: string;
  evaluator_id: string;
  evaluator_name: string;
  evaluator_carnet: string;
  evaluated_id: string;
  evaluated_name: string;
  evaluated_carnet: string;
  score_1: number;
  score_2: number;
  score_3: number;
  score_4: number;
  score_5: number;
  score_6: number;
  average: number;
  submitted_at: string;
}

interface PostgrestErrorLike {
  message?: string;
}

function toError(error: PostgrestErrorLike | null, fallback: string): Error {
  return new Error(error?.message || fallback);
}

/** Formatea un promedio a 2 decimales; `—` cuando es nulo o no numérico. */
export function formatAverage(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const num = Number(value);
  if (Number.isNaN(num)) return '—';
  return num.toFixed(2);
}

/** Mensaje legible a partir de un error desconocido. */
export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

export interface ParticipantTeamInfo {
  active: boolean;
  team_id: string;
}

/**
 * Total de evaluaciones esperadas: por cada participante activo, el resto de
 * activos de su equipo. Ignora a los inactivos (evita inflar el total).
 */
export function expectedEvaluations(participants: ParticipantTeamInfo[]): number {
  const active = participants.filter((p) => p.active);
  const perTeam = new Map<string, number>();
  for (const p of active) perTeam.set(p.team_id, (perTeam.get(p.team_id) ?? 0) + 1);
  return active.reduce((acc, p) => acc + Math.max((perTeam.get(p.team_id) ?? 1) - 1, 0), 0);
}

/** Resultados agregados por participante (vista `v_results`, solo admin por RLS). */
export async function listResults(): Promise<ResultRow[]> {
  const { data, error } = await supabase.from('v_results').select('*');
  if (error) throw toError(error, 'No fue posible cargar los resultados.');
  return (data ?? []) as ResultRow[];
}

/** Avance de evaluaciones por participante (vista `v_progress`, solo admin por RLS). */
export async function listProgress(): Promise<ProgressRow[]> {
  const { data, error } = await supabase.from('v_progress').select('*');
  if (error) throw toError(error, 'No fue posible cargar el avance.');
  return (data ?? []) as ProgressRow[];
}

/** Evaluaciones recibidas por un participante, más recientes primero (vista `v_evaluation_detail`). */
export async function listEvaluationDetail(evaluatedId: string): Promise<DetailRow[]> {
  const { data, error } = await supabase
    .from('v_evaluation_detail')
    .select('*')
    .eq('evaluated_id', evaluatedId)
    .order('submitted_at', { ascending: false });
  if (error) throw toError(error, 'No fue posible cargar el detalle de evaluaciones.');
  return (data ?? []) as DetailRow[];
}

/**
 * Descarga el `.xlsx` con las 3 hojas desde la API. El token de admin se envía
 * únicamente en la cabecera Authorization (nunca en la URL ni en el cuerpo).
 */
export async function downloadResults(token: string, apiUrl?: string): Promise<Blob> {
  const baseUrl = apiUrl ?? DEFAULT_API_URL;
  const res = await fetch(`${baseUrl}/api/admin/export`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: { message?: string } | string;
    };
    let message = 'No fue posible exportar los resultados.';
    if (typeof data.error === 'object' && data.error?.message) {
      message = data.error.message;
    } else if (typeof data.error === 'string') {
      message = data.error;
    } else if (data.message) {
      message = data.message;
    }
    throw new Error(message);
  }

  const contentType = res.headers?.get?.('content-type') ?? '';
  if (!contentType.includes('spreadsheetml') && !contentType.includes('application/vnd.ms-excel')) {
    throw new Error('La respuesta del servidor no es un archivo Excel válido.');
  }

  return res.blob();
}
