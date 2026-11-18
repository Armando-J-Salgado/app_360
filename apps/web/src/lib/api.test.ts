import { describe, expect, it, vi, beforeEach } from 'vitest';
import { changePassword } from './api';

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
      body: JSON.stringify({ password: 'NuevaPass123!' }),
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
});
