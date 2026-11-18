import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RequireAuth, RequireAdmin, RequireParticipant, RequirePasswordChanged } from './guards';
import { AuthContext, type AuthContextType } from './AuthProvider';
import type { User } from '@supabase/supabase-js';

function renderWithAuth(
  ui: React.ReactNode,
  authValues: Partial<AuthContextType>,
  initialEntries = ['/protected']
) {
  const defaultValues: AuthContextType = {
    user: null,
    session: null,
    loading: false,
    role: null,
    mustChangePassword: false,
    login: async () => ({ error: null }),
    logout: async () => {},
    refreshSession: async () => {},
    ...authValues,
  };

  return render(
    <AuthContext.Provider value={defaultValues}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('Auth Guards', () => {
  describe('RequireAuth', () => {
    it('muestra estado de carga mientras loading es true', () => {
      renderWithAuth(
        <Routes>
          <Route element={<RequireAuth />}>
            <Route path="/protected" element={<div>Contenido Protegido</div>} />
          </Route>
        </Routes>,
        { loading: true, user: null }
      );
      expect(screen.getByText(/cargando sesión/i)).toBeInTheDocument();
      expect(screen.queryByText('Contenido Protegido')).not.toBeInTheDocument();
    });

    it('redirige a /login si no hay usuario autenticado', () => {
      renderWithAuth(
        <Routes>
          <Route path="/login" element={<div>Página de Login</div>} />
          <Route element={<RequireAuth />}>
            <Route path="/protected" element={<div>Contenido Protegido</div>} />
          </Route>
        </Routes>,
        { loading: false, user: null }
      );
      expect(screen.getByText('Página de Login')).toBeInTheDocument();
      expect(screen.queryByText('Contenido Protegido')).not.toBeInTheDocument();
    });

    it('permite el acceso si el usuario está autenticado', () => {
      renderWithAuth(
        <Routes>
          <Route element={<RequireAuth />}>
            <Route path="/protected" element={<div>Contenido Protegido</div>} />
          </Route>
        </Routes>,
        { loading: false, user: { id: 'u1' } as User }
      );
      expect(screen.getByText('Contenido Protegido')).toBeInTheDocument();
    });
  });

  describe('RequirePasswordChanged', () => {
    it('redirige a /cambiar-contrasena si mustChangePassword es true', () => {
      renderWithAuth(
        <Routes>
          <Route path="/cambiar-contrasena" element={<div>Cambio Obligatorio</div>} />
          <Route element={<RequirePasswordChanged />}>
            <Route path="/protected" element={<div>Contenido Protegido</div>} />
          </Route>
        </Routes>,
        { loading: false, user: { id: 'u1' } as User, mustChangePassword: true }
      );
      expect(screen.getByText('Cambio Obligatorio')).toBeInTheDocument();
      expect(screen.queryByText('Contenido Protegido')).not.toBeInTheDocument();
    });

    it('permite acceso si mustChangePassword es false', () => {
      renderWithAuth(
        <Routes>
          <Route element={<RequirePasswordChanged />}>
            <Route path="/protected" element={<div>Contenido Protegido</div>} />
          </Route>
        </Routes>,
        { loading: false, user: { id: 'u1' } as User, mustChangePassword: false }
      );
      expect(screen.getByText('Contenido Protegido')).toBeInTheDocument();
    });
  });

  describe('RequireAdmin', () => {
    it('redirige a /equipo si el rol no es admin', () => {
      renderWithAuth(
        <Routes>
          <Route path="/equipo" element={<div>Vista de Equipo</div>} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<div>Panel Admin</div>} />
          </Route>
        </Routes>,
        { loading: false, user: { id: 'u1' } as User, role: 'participant' },
        ['/admin']
      );
      expect(screen.getByText('Vista de Equipo')).toBeInTheDocument();
      expect(screen.queryByText('Panel Admin')).not.toBeInTheDocument();
    });

    it('permite acceso a /admin si el rol es admin', () => {
      renderWithAuth(
        <Routes>
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<div>Panel Admin</div>} />
          </Route>
        </Routes>,
        { loading: false, user: { id: 'admin1' } as User, role: 'admin' },
        ['/admin']
      );
      expect(screen.getByText('Panel Admin')).toBeInTheDocument();
    });
  });

  describe('RequireParticipant', () => {
    it('redirige a /admin si el rol es admin intentando entrar a ruta de participante', () => {
      renderWithAuth(
        <Routes>
          <Route path="/admin" element={<div>Panel Admin</div>} />
          <Route element={<RequireParticipant />}>
            <Route path="/equipo" element={<div>Vista de Participante</div>} />
          </Route>
        </Routes>,
        { loading: false, user: { id: 'admin1' } as User, role: 'admin' },
        ['/equipo']
      );
      expect(screen.getByText('Panel Admin')).toBeInTheDocument();
      expect(screen.queryByText('Vista de Participante')).not.toBeInTheDocument();
    });
  });
});
