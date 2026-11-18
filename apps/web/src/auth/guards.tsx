import { type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';

interface GuardProps {
  children?: ReactNode;
}

/**
 * Exige que el usuario tenga una sesión activa.
 * Muestra indicador de carga mientras verifica la sesión.
 * Redirige a /login si no está autenticado.
 */
export function RequireAuth({ children }: GuardProps) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        <div className="flex items-center space-x-2">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          <span>Cargando sesión...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Exige que el usuario haya cambiado su contraseña temporal obligatoria.
 * Si mustChangePassword es true, redirige a /cambiar-contrasena.
 */
export function RequirePasswordChanged({ children }: GuardProps) {
  const { mustChangePassword } = useAuth();

  if (mustChangePassword) {
    return <Navigate to="/cambiar-contrasena" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Exige que el usuario autenticado tenga el rol "admin".
 * Si no es admin, lo redirige a /equipo.
 */
export function RequireAdmin({ children }: GuardProps) {
  const { role } = useAuth();

  if (role !== 'admin') {
    return <Navigate to="/equipo" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Permite el acceso únicamente a usuarios no-admin (participantes).
 * Si es admin, lo redirige al panel de administración /admin.
 */
export function RequireParticipant({ children }: GuardProps) {
  const { role } = useAuth();

  if (role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
