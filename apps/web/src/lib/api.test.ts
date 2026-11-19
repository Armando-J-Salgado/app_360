import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  changePassword,
  importParticipantsFile,
  resetParticipantPassword,
  type ImportReport,
} from './api';

const sampleReport: ImportReport = {
  summary: {
    total: 2,
    new: 1,
    update: 0,
    unchanged: 1,
    errors: 0,
    teams: 1,
    accountsCreated: 1,
  },
  rows: [
    { row: 2, carnet: '20245138', name: 'Armando Salgado', team: '1', status: 'new', messages: [] },
    {
      row: 3,
      carnet: '20255610',
      name: 'Josué Méndez',
      team: '1',
      status: 'unchanged',
      messages: [],
    },
  ],
};

describe('lib/api', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('changePassword envía petición POST /api/me/password con token en Authorization', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: 'Contraseña actualizada' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await changePassword('NuevaPass123!', 'test-jwt', 'http://localhost:3000');

    expect(fetchMock).toHaveBeenCalledWith('http://localhost:3000/api/me/password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-jwt',
      },
      body: JSON.stringify({ newPassword: 'NuevaPass123!' }),
    });
    expect(res).toEqual({ message: 'Contraseña actualizada' });
  });

  it('changePassword lanza error con el mensaje retornado por el servidor ante respuesta !ok', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({
        error: { message: 'La nueva contraseña no puede ser idéntica a la contraseña temporal' },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(changePassword('20245138Ar', 'test-jwt', 'http://localhost:3000')).rejects.toThrow(
      'La nueva contraseña no puede ser idéntica a la contraseña temporal'
    );
  });

  describe('importParticipantsFile', () => {
    it('envía multipart con Authorization y dryRun=1 en la vista previa', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => sampleReport,
      });
      vi.stubGlobal('fetch', fetchMock);

      const file = new File(['contenido'], 'participantes.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const res = await importParticipantsFile(file, 'test-jwt', {
        dryRun: true,
        apiUrl: 'http://localhost:3000',
      });

      expect(fetchMock).toHaveBeenCalledTimes(1);
      const [url, options] = fetchMock.mock.calls[0]!;
      expect(url).toBe('http://localhost:3000/api/admin/import?dryRun=1');
      expect(options.method).toBe('POST');
      expect(options.headers).toEqual({ Authorization: 'Bearer test-jwt' });
      expect(options.body).toBeInstanceOf(FormData);
      expect((options.body as FormData).get('file')).toBe(file);
      expect(res).toEqual(sampleReport);
    });

    it('omite el query dryRun en la importación real', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => sampleReport,
      });
      vi.stubGlobal('fetch', fetchMock);

      const file = new File(['contenido'], 'participantes.xlsx');
      await importParticipantsFile(file, 'test-jwt', {
        dryRun: false,
        apiUrl: 'http://localhost:3000',
      });

      const [url] = fetchMock.mock.calls[0]!;
      expect(url).toBe('http://localhost:3000/api/admin/import');
    });

    it('propaga el mensaje 422 con las columnas faltantes', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({
          error: 'Faltan columnas obligatorias: carnet',
          missingColumns: ['carnet'],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const file = new File(['contenido'], 'participantes.xlsx');

      await expect(
        importParticipantsFile(file, 'test-jwt', { dryRun: true, apiUrl: 'http://localhost:3000' })
      ).rejects.toThrow('Faltan columnas obligatorias: carnet');
    });
  });

  describe('resetParticipantPassword', () => {
    it('hace POST al endpoint del participante y retorna el mensaje', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ message: 'Contraseña restablecida exitosamente' }),
      });
      vi.stubGlobal('fetch', fetchMock);

      const res = await resetParticipantPassword('p-123', 'test-jwt', 'http://localhost:3000');

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3000/api/admin/participants/p-123/reset-password',
        {
          method: 'POST',
          headers: { Authorization: 'Bearer test-jwt' },
        }
      );
      expect(res).toEqual({ message: 'Contraseña restablecida exitosamente' });
    });

    it('propaga el mensaje de error de la API', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: 'Participante no encontrado' }),
      });
      vi.stubGlobal('fetch', fetchMock);

      await expect(
        resetParticipantPassword('p-404', 'test-jwt', 'http://localhost:3000')
      ).rejects.toThrow('Participante no encontrado');
    });
  });
});
