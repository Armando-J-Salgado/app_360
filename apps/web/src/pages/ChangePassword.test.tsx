import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ChangePassword from './ChangePassword';
import { AuthContext, type AuthContextType } from '../auth/AuthProvider';
import * as api from '../lib/api';
import type { User, Session } from '@supabase/supabase-js';

vi.mock('../lib/api', () => ({
  changePassword: vi.fn(),
}));

function renderChangePassword(authOverrides: Partial<AuthContextType> = {}) {
  const authValues: AuthContextType = {
    user: {
      id: 'u1',
      email: '20245138@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: true },
    } as unknown as User,
    session: { access_token: 'fake-jwt' } as Session,
    loading: false,
    role: 'participant',
    mustChangePassword: true,
    login: vi.fn().mockResolvedValue({ error: null }),
    logout: vi.fn().mockResolvedValue(undefined),
    refreshSession: vi.fn().mockResolvedValue(undefined),
    ...authOverrides,
  };

  return render(
    <AuthContext.Provider value={authValues}>
      <MemoryRouter initialEntries={['/cambiar-contrasena']}>
        <Routes>
          <Route path="/cambiar-contrasena" element={<ChangePassword />} />
          <Route path="/equipo" element={<div>Ruta Equipo</div>} />
          <Route path="/admin" element={<div>Ruta Admin</div>} />
          <Route path="/login" element={<div>Ruta Login</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('ChangePassword Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra errores de validación si la contraseña no cumple requisitos mínimos', async () => {
    renderChangePassword();

    // Contraseña menor a 8 caracteres
    fireEvent.change(screen.getByLabelText(/^nueva contraseña/i), {
      target: { value: 'short' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar/i), {
      target: { value: 'short' },
    });
    fireEvent.click(screen.getByRole('button', { name: /actualizar contraseña/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/al menos 8 caracteres/i);
    });
  });

  it('muestra error si la confirmación no coincide con la nueva contraseña', async () => {
    renderChangePassword();

    fireEvent.change(screen.getByLabelText(/^nueva contraseña/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar/i), {
      target: { value: 'DifferentPassword123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /actualizar contraseña/i }));

    await waitFor(() => {
      expect(screen.getByText(/las contraseñas no coinciden/i)).toBeInTheDocument();
    });
  });

  it('muestra mensaje de error si la API rechaza la contraseña (ej. idéntica a la temporal)', async () => {
    vi.mocked(api.changePassword).mockRejectedValueOnce(
      new Error('La nueva contraseña no puede ser idéntica a la contraseña temporal')
    );

    renderChangePassword();

    fireEvent.change(screen.getByLabelText(/^nueva contraseña/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar/i), {
      target: { value: 'Password123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /actualizar contraseña/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/la nueva contraseña no puede ser idéntica a la contraseña temporal/i)
      ).toBeInTheDocument();
    });
  });

  it('actualiza con éxito, reautentica con la nueva contraseña y redirige según el rol', async () => {
    vi.mocked(api.changePassword).mockResolvedValueOnce({ message: 'Ok' });
    const loginMock = vi.fn().mockResolvedValue({ error: null });

    renderChangePassword({ login: loginMock, role: 'participant' });

    fireEvent.change(screen.getByLabelText(/^nueva contraseña/i), {
      target: { value: 'MiNuevaPassSegura2026!' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar/i), {
      target: { value: 'MiNuevaPassSegura2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /actualizar contraseña/i }));

    await waitFor(() => {
      expect(api.changePassword).toHaveBeenCalledWith('MiNuevaPassSegura2026!', 'fake-jwt');
      // La API revoca las sesiones al cambiar la contraseña, así que hay que
      // reautenticar (no basta con refreshSession).
      expect(loginMock).toHaveBeenCalledWith('20245138@eval360.invalid', 'MiNuevaPassSegura2026!');
      expect(screen.getByText('Ruta Equipo')).toBeInTheDocument();
    });
  });

  it('si la reautenticación falla, cierra la sesión y envía a /login', async () => {
    vi.mocked(api.changePassword).mockResolvedValueOnce({ message: 'Ok' });
    const loginMock = vi.fn().mockResolvedValue({ error: new Error('sesión revocada') });
    const logoutMock = vi.fn().mockResolvedValue(undefined);

    renderChangePassword({ login: loginMock, logout: logoutMock });

    fireEvent.change(screen.getByLabelText(/^nueva contraseña/i), {
      target: { value: 'MiNuevaPassSegura2026!' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar/i), {
      target: { value: 'MiNuevaPassSegura2026!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /actualizar contraseña/i }));

    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalled();
      expect(screen.getByText('Ruta Login')).toBeInTheDocument();
    });
  });
});
