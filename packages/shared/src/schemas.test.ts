import { describe, it, expect } from 'vitest';
import {
  carnetSchema,
  importRowSchema,
  evaluationInputSchema,
  newPasswordSchema,
  changePasswordSchema,
} from './schemas';

describe('schemas module (Zod)', () => {
  describe('carnetSchema', () => {
    it('acepta un string de 8 dígitos', () => {
      const res = carnetSchema.safeParse('20245138');
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data).toBe('20245138');
      }
    });

    it('rechaza carnets con menos o más de 8 dígitos o caracteres alfanuméricos', () => {
      expect(carnetSchema.safeParse('1234567').success).toBe(false);
      expect(carnetSchema.safeParse('123456789').success).toBe(false);
      expect(carnetSchema.safeParse('2024abcd').success).toBe(false);
      expect(carnetSchema.safeParse('').success).toBe(false);
    });
  });

  describe('importRowSchema', () => {
    it('valida una fila correcta con campos obligatorios y opcionales', () => {
      const row = {
        carnet: '20245138',
        full_name: 'Armando José Salgado',
        team: '1',
        year_label: 'Primer año',
        career: 'Ing. Software y Negocios Digitales',
        phone: '76111786',
        email: 'armando@example.com',
      };
      const res = importRowSchema.safeParse(row);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.carnet).toBe('20245138');
        expect(res.data.full_name).toBe('Armando José Salgado');
      }
    });

    it('normaliza y acepta una fila solo con los obligatorios (carnet, full_name, team)', () => {
      const row = {
        carnet: '20255610',
        full_name: '  Josué Gabriel Méndez Benítez  ',
        team: ' 2 ',
      };
      const res = importRowSchema.safeParse(row);
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.full_name).toBe('Josué Gabriel Méndez Benítez');
        expect(res.data.team).toBe('2');
      }
    });

    it('falla si falta carnet, full_name o team', () => {
      expect(importRowSchema.safeParse({ full_name: 'A B', team: '1' }).success).toBe(false);
      expect(importRowSchema.safeParse({ carnet: '20245138', team: '1' }).success).toBe(false);
      expect(importRowSchema.safeParse({ carnet: '20245138', full_name: 'A B' }).success).toBe(
        false
      );
      expect(
        importRowSchema.safeParse({ carnet: '20245138', full_name: '   ', team: '1' }).success
      ).toBe(false);
    });
  });

  describe('evaluationInputSchema', () => {
    const valid = {
      evaluator_id: '11111111-1111-4111-8111-111111111111',
      evaluated_id: '22222222-2222-4222-8222-222222222222',
      team_id: '33333333-3333-4333-8333-333333333333',
      score_1: 5,
      score_2: 4,
      score_3: 3,
      score_4: 2,
      score_5: 1,
      score_6: 5,
    };

    it('acepta una evaluación con los 6 puntajes entre 1 y 5', () => {
      const res = evaluationInputSchema.safeParse(valid);
      expect(res.success).toBe(true);
    });

    it('rechaza si algún puntaje está fuera de rango (< 1 o > 5) o no es entero', () => {
      expect(evaluationInputSchema.safeParse({ ...valid, score_1: 0 }).success).toBe(false);
      expect(evaluationInputSchema.safeParse({ ...valid, score_2: 6 }).success).toBe(false);
      expect(evaluationInputSchema.safeParse({ ...valid, score_3: 3.5 }).success).toBe(false);
    });

    it('rechaza autoevaluación (evaluator_id === evaluated_id)', () => {
      const selfEval = { ...valid, evaluated_id: valid.evaluator_id };
      const res = evaluationInputSchema.safeParse(selfEval);
      expect(res.success).toBe(false);
    });

    it('rechaza si falta algún score o no es UUID válido', () => {
      const missingScore = { ...valid } as Partial<typeof valid>;
      delete missingScore.score_6;
      expect(evaluationInputSchema.safeParse(missingScore).success).toBe(false);
      expect(
        evaluationInputSchema.safeParse({ ...valid, evaluator_id: 'not-a-uuid' }).success
      ).toBe(false);
    });
  });

  describe('newPasswordSchema', () => {
    it('acepta contraseñas válidas de al menos 8 caracteres con letra y dígito', () => {
      expect(newPasswordSchema.safeParse('MiClave123').success).toBe(true);
      expect(newPasswordSchema.safeParse('segura2026').success).toBe(true);
    });

    it('rechaza contraseñas con menos de 8 caracteres', () => {
      const res = newPasswordSchema.safeParse('Clave1');
      expect(res.success).toBe(false);
    });

    it('rechaza contraseñas sin letras o sin dígitos', () => {
      expect(newPasswordSchema.safeParse('12345678').success).toBe(false);
      expect(newPasswordSchema.safeParse('abcdefgh').success).toBe(false);
    });
  });

  describe('changePasswordSchema', () => {
    it('valida nueva contraseña coincidente con confirmación y distinta de la temporal', () => {
      const schema = changePasswordSchema('20245138Ar');
      const res = schema.safeParse({
        newPassword: 'NuevaPassword123',
        confirmPassword: 'NuevaPassword123',
      });
      expect(res.success).toBe(true);
    });

    it('falla si la confirmación no coincide', () => {
      const schema = changePasswordSchema('20245138Ar');
      const res = schema.safeParse({
        newPassword: 'NuevaPassword123',
        confirmPassword: 'OtraPassword123',
      });
      expect(res.success).toBe(false);
    });

    it('falla si la nueva contraseña es idéntica a la temporal', () => {
      const schema = changePasswordSchema('20245138Ar');
      const res = schema.safeParse({
        newPassword: '20245138Ar',
        confirmPassword: '20245138Ar',
      });
      expect(res.success).toBe(false);
    });
  });
});
