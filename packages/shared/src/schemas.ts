import { z } from 'zod';
import { normalizeName } from './credentials.js';

/**
 * Esquema para validar un número de carnet de estudiante (exactamente 8 dígitos).
 */
export const carnetSchema = z
  .string()
  .trim()
  .regex(/^[0-9]{8}$/, 'El carnet debe contener exactamente 8 dígitos numéricos');

/**
 * Esquema de fila para importación de participantes desde Excel.
 */
export const importRowSchema = z.object({
  carnet: carnetSchema,
  full_name: z
    .string()
    .transform((val) => normalizeName(val))
    .pipe(z.string().min(1, 'El nombre completo es obligatorio')),
  team: z.string().trim().min(1, 'El equipo es obligatorio'),
  year_label: z.string().trim().optional(),
  career: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  email: z.string().trim().email('Correo electrónico inválido').optional().or(z.literal('')),
});

export type ImportRow = z.infer<typeof importRowSchema>;

/**
 * Puntuación individual (número entero entre 1 y 5).
 */
const scoreSchema = z
  .number({
    error: (issue) =>
      issue.input === undefined
        ? 'El puntaje es obligatorio'
        : 'El puntaje debe ser un número',
  })
  .int('El puntaje debe ser un número entero')
  .min(1, 'El puntaje mínimo es 1')
  .max(5, 'El puntaje máximo es 5');

/**
 * Esquema de entrada para registrar una evaluación 360°.
 */
export const evaluationInputSchema = z
  .object({
    evaluator_id: z.string().uuid('ID de evaluador inválido'),
    evaluated_id: z.string().uuid('ID de evaluado inválido'),
    team_id: z.string().uuid('ID de equipo inválido'),
    score_1: scoreSchema,
    score_2: scoreSchema,
    score_3: scoreSchema,
    score_4: scoreSchema,
    score_5: scoreSchema,
    score_6: scoreSchema,
  })
  .refine((data) => data.evaluator_id !== data.evaluated_id, {
    message: 'No está permitida la autoevaluación',
    path: ['evaluated_id'],
  });

export type EvaluationInput = z.infer<typeof evaluationInputSchema>;

/**
 * Validación de nueva contraseña según PLAN.md §C y §E:
 * Mínimo 8 caracteres, al menos una letra y al menos un dígito.
 */
export const newPasswordSchema = z
  .string()
  .min(8, 'La nueva contraseña debe contener al menos 8 caracteres')
  .regex(/[A-Za-z]/, 'La contraseña debe contener al menos una letra')
  .regex(/[0-9]/, 'La contraseña debe contener al menos un dígito');

/**
 * Genera el esquema de cambio de contraseña, validando coincidencia con confirmación
 * y asegurando que no sea idéntica a la contraseña temporal actual.
 */
export function changePasswordSchema(currentTempPassword?: string) {
  return z
    .object({
      newPassword: newPasswordSchema,
      confirmPassword: z.string().min(1, 'Debes confirmar la contraseña'),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: 'Las contraseñas no coinciden',
      path: ['confirmPassword'],
    })
    .refine((data) => !currentTempPassword || data.newPassword !== currentTempPassword, {
      message: 'La nueva contraseña debe ser distinta de la contraseña temporal',
      path: ['newPassword'],
    });
}

export type ChangePasswordInput = z.infer<ReturnType<typeof changePasswordSchema>>;
