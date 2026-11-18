import { describe, it, expect } from 'vitest';
import { normalizeName, tempPassword, carnetToEmail, isCarnet } from './credentials';

describe('credentials module', () => {
  describe('normalizeName', () => {
    it('elimina espacios en blanco iniciales, finales y colapsa espacios internos', () => {
      expect(normalizeName('  Alex  Fernando   Flores  ')).toBe('Alex Fernando Flores');
      expect(normalizeName('Alejandro Enrique Salazar Avila ')).toBe(
        'Alejandro Enrique Salazar Avila'
      );
    });
  });

  describe('tempPassword', () => {
    it('genera la contraseña temporal con CARNET + 2 letras del primer nombre (Aa)', () => {
      // Casos de aceptación literales de PLAN.md §A y §H (Fase 2)
      expect(tempPassword('20245138', 'Armando José Salgado')).toBe('20245138Ar');
      expect(tempPassword('20255610', 'Josué Gabriel Méndez Benítez')).toBe('20255610Jo');
      expect(tempPassword('20255120', 'Alejandro Enrique Salazar Avila ')).toBe('20255120Al');
    });

    it('elimina diacríticos (tildes) del primer nombre', () => {
      expect(tempPassword('20265448', 'Ángel Gómez')).toBe('20265448An');
      expect(tempPassword('20255610', 'Édgar Martínez')).toBe('20255610Ed');
      expect(tempPassword('20255611', 'Ítalo Ramos')).toBe('20255611It');
      expect(tempPassword('20255612', 'Óscar Castro')).toBe('20255612Os');
      expect(tempPassword('20255613', 'Úrsula Valencia')).toBe('20255613Ur');
    });

    it('falla si el primer nombre tiene menos de 2 letras', () => {
      expect(() => tempPassword('20255610', 'J')).toThrowError(
        'El primer nombre debe tener al menos 2 letras'
      );
      expect(() => tempPassword('20255610', '   ')).toThrowError();
    });

    it('falla si el carnet no tiene 8 dígitos', () => {
      expect(() => tempPassword('123', 'Armando Salgado')).toThrowError('Carnet inválido');
      expect(() => tempPassword('2025abcd', 'Armando Salgado')).toThrowError('Carnet inválido');
    });
  });

  describe('carnetToEmail', () => {
    it('convierte un carnet de 8 dígitos al email sintético con dominio por defecto', () => {
      expect(carnetToEmail('20245138')).toBe('20245138@eval360.invalid');
    });

    it('permite especificar un dominio personalizado', () => {
      expect(carnetToEmail('20245138', 'auth.esen.edu.sv')).toBe('20245138@auth.esen.edu.sv');
    });

    it('falla si el carnet no tiene 8 dígitos', () => {
      expect(() => carnetToEmail('2024513')).toThrowError('Carnet inválido');
      expect(() => carnetToEmail('202451389')).toThrowError('Carnet inválido');
    });
  });

  describe('isCarnet', () => {
    it('valida strings de exactamente 8 dígitos', () => {
      expect(isCarnet('20245138')).toBe(true);
      expect(isCarnet('20265448')).toBe(true);
      expect(isCarnet('2024513')).toBe(false);
      expect(isCarnet('202451388')).toBe(false);
      expect(isCarnet('abcdefgh')).toBe(false);
      expect(isCarnet('2024513a')).toBe(false);
    });
  });
});
