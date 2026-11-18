import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import {
  RequireAdmin,
  RequireAuth,
  RequireParticipant,
  RequirePasswordChanged,
} from './auth/guards';
import Login from './pages/Login';
import ChangePassword from './pages/ChangePassword';
import Teammates from './pages/participant/Teammates';
import EvaluationForm from './pages/participant/EvaluationForm';
import AdminLayout from './components/admin/AdminLayout';
import Dashboard from './pages/admin/Dashboard';
import Teams from './pages/admin/Teams';
import Participants from './pages/admin/Participants';
import Import from './pages/admin/Import';
import Results from './pages/admin/Results';
import ResultDetail from './pages/admin/ResultDetail';

function HomeRedirect() {
  const { user, loading, role, mustChangePassword } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">
        <span>Cargando...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (mustChangePassword) {
    return <Navigate to="/cambiar-contrasena" replace />;
  }

  if (role === 'admin') {
    return <Navigate to="/admin" replace />;
  }

  return <Navigate to="/equipo" replace />;
}

export interface AppProps {
  client?: SupabaseClient;
  initialEntries?: string[];
}

export default function App({ client, initialEntries }: AppProps) {
  const content = (
    <AuthProvider client={client}>
      <Routes>
        <Route path="/login" element={<Login />} />

        {/* Rutas que exigen autenticación */}
        <Route element={<RequireAuth />}>
          <Route path="/cambiar-contrasena" element={<ChangePassword />} />

          {/* Rutas que exigen no tener contraseña temporal pendiente */}
          <Route element={<RequirePasswordChanged />}>
            <Route element={<RequireParticipant />}>
              <Route path="/equipo" element={<Teammates />} />
              <Route path="/evaluar/:id" element={<EvaluationForm />} />
            </Route>

            <Route element={<RequireAdmin />}>
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Dashboard />} />
                <Route path="equipos" element={<Teams />} />
                <Route path="participantes" element={<Participants />} />
                <Route path="importar" element={<Import />} />
                <Route path="resultados" element={<Results />} />
                <Route path="resultados/:id" element={<ResultDetail />} />
              </Route>
            </Route>
          </Route>
        </Route>

        {/* Redirección por defecto */}
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </AuthProvider>
  );

  if (initialEntries) {
    return <MemoryRouter initialEntries={initialEntries}>{content}</MemoryRouter>;
  }

  return <BrowserRouter>{content}</BrowserRouter>;
}
