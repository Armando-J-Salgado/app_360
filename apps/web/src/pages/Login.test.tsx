import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Login from './Login';
import { AuthContext, type AuthContextType } from '../auth/AuthProvider';
import type { User } from '@supabase/supabase-js';

function renderLogin(authOverrides: Partial<AuthContextType> = {}) {
  const authValues: AuthContextType = {
    user: null,
    session: null,
    loading: false,
    role: null,
    mustChangePassword: false,
    login: vi.fn().mockResolvedValue({ error: null }),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    ...authOverrides,
  };

  const utils = render(
    <AuthContext.Provider value={authValues}>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/cambiar-contrasena" element={<div>Ruta Cambiar Contraseña</div>} />
          <Route path="/admin" element={<div>Ruta Admin</div>} />
          <Route path="/equipo" element={<div>Ruta Equipo</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

  return { ...utils, authValues };
}

describe('Login Page', () => {
  it('renderiza el formulario con campos de identificador, contraseña y botón', () => {
    renderLogin();

    expect(screen.getByLabelText(/carnet o correo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/contraseña/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /iniciar sesión/i })).toBeInTheDocument();
  });

  it('muestra mensaje de error si el login falla', async () => {
    const loginMock = vi.fn().mockResolvedValue({ error: new Error('Invalid login credentials') });
    renderLogin({ login: loginMock });

    fireEvent.change(screen.getByLabelText(/carnet o correo/i), {
      target: { value: '20245138' },
    });
    fireEvent.change(screen.getByLabelText(/contraseña/i), {
      target: { value: 'WrongPass' },
    });
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith('20245138', 'WrongPass');
      expect(screen.getByText(/credenciales inválidas/i)).toBeInTheDocument();
    });
  });

  it('redirige a /cambiar-contrasena si must_change_password es true tras login', async () => {
    let contextMustChange = false;
    let contextUser: User | null = null;

    const loginMock = vi.fn().mockImplementation(async () => {
      contextMustChange = true;
      contextUser = {
        id: 'user-1',
        email: '20245138@eval360.invalid',
        app_metadata: { role: 'participant', must_change_password: true },
      } as unknown as User;
      return { error: null };
    });

    const { rerender } = renderLogin({
      login: loginMock,
      get mustChangePassword() {
        return contextMustChange;
      },
      get user() {
        return contextUser;
      },
    });

    fireEvent.change(screen.getByLabelText(/carnet o correo/i), {
      target: { value: '20245138' },
    });
    fireEvent.change(screen.getByLabelText(/contraseña/i), {
      target: { value: '20245138Ar' },
    });
    fireEvent.click(screen.getByRole('button', { name: /iniciar sesión/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalled();
    });

    // Re-render con nuevo contexto simulado
    rerender(
      <AuthContext.Provider
        value={{
          user: contextUser,
          session: null,
          loading: false,
          role: 'participant',
          mustChangePassword: true,
          login: loginMock,
          logout: vi.fn(),
          refreshSession: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/cambiar-contrasena" element={<div>Ruta Cambiar Contraseña</div>} />
            <Route path="/equipo" element={<div>Ruta Equipo</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );

    await waitFor(() => {
      expect(screen.getByText('Ruta Cambiar Contraseña')).toBeInTheDocument();
    });
  });
});
