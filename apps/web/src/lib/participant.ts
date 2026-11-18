import { evaluationInputSchema, type EvaluationInput } from '@app360/shared';
import { supabase } from './supabase';

export interface Teammate {
  id: string;
  full_name: string;
  already_evaluated: boolean;
}

export interface MyParticipant {
  id: string;
  team_id: string;
  full_name: string;
}

interface PostgrestErrorLike {
  code?: string;
  message?: string;
}

/**
 * Traduce los códigos de error de PostgreSQL a mensajes legibles para el usuario.
 * La restricción real la aplica la base de datos (PLAN §E); aquí solo se informa.
 */
export function evaluationErrorMessage(error: PostgrestErrorLike | null): string {
  switch (error?.code) {
    case '23505':
      return 'Ya evaluaste a esta persona.';
    case '23503':
    case '42501':
      return 'No autorizado para enviar esta evaluación.';
    default:
      return error?.message || 'No fue posible enviar la evaluación. Intente nuevamente.';
  }
}

/** Compañeros activos del mismo equipo (RPC `get_my_teammates`), excluyéndose a sí mismo. */
export async function getMyTeammates(): Promise<Teammate[]> {
  const { data, error } = await supabase.rpc('get_my_teammates');
  if (error) throw new Error(error.message || 'No fue posible cargar los compañeros.');
  return (data ?? []) as Teammate[];
}

/** Fila del propio participante (RLS: solo puede leer la suya). */
export async function getMyParticipant(): Promise<MyParticipant> {
  const { data, error } = await supabase
    .from('participants')
    .select('id, team_id, full_name')
    .single();
  if (error) throw new Error(error.message || 'No fue posible cargar tus datos.');
  return data as MyParticipant;
}

/**
 * Envía una evaluación. Valida el formato antes de insertar; las reglas de negocio
 * (mismo equipo, no autoevaluación, sin duplicados, inmutabilidad) las garantiza la BD.
 */
export async function submitEvaluation(input: EvaluationInput): Promise<void> {
  const parsed = evaluationInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? 'La evaluación no es válida.');
  }

  const { error } = await supabase.from('evaluations').insert(parsed.data);
  if (error) throw new Error(evaluationErrorMessage(error));
}
