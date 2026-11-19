import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { newPasswordSchema } from '@app360/shared';
import { useAuth } from '../auth/AuthProvider';
import { changePassword } from '../lib/api';

export default function ChangePassword() {
  const { session, user, role, login, logout } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validación de coincidencia
    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden. Verifíquelas.');
      return;
    }

    // Validación de requisitos con zod
    const validation = newPasswordSchema.safeParse(password);
    if (!validation.success) {
      const issue = validation.error.issues[0];
      setError(issue ? issue.message : 'La contraseña no cumple los requisitos mínimos.');
      return;
    }

    if (!session?.access_token) {
      setError('No hay sesión activa. Por favor inicie sesión nuevamente.');
      return;
    }

    setIsSubmitting(true);
    try {
      await changePassword(password, session.access_token);

      // La API cambia la contraseña con la service role de Supabase, y eso
      // revoca TODAS las sesiones del usuario: el refresh token deja de ser
      // válido y el access token pasa a responder `session_not_found`. Por eso
      // `refreshSession()` no sirve aquí; hay que reautenticar para obtener una
      // sesión nueva y válida, ya con must_change_password=false.
      const { error: reauthError } = await login(user?.email ?? '', password);
      if (reauthError) {
        // La contraseña ya cambió y la sesión quedó invalidada: forzamos re-login.
        await logout();
        navigate('/login', { replace: true });
        return;
      }

      if (role === 'admin') {
        navigate('/admin', { replace: true });
      } else {
        navigate('/equipo', { replace: true });
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Ocurrió un error al actualizar la contraseña.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 sm:px-6">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-md border border-slate-100 sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-white font-bold text-xl shadow-sm">
            🔒
          </div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight sm:text-2xl">
            Cambio de Contraseña Obligatorio
          </h1>
          <p className="mt-2 text-sm text-slate-600 text-left bg-amber-50 border border-amber-200 rounded-lg p-3">
            Por motivos de seguridad, debes sustituir tu contraseña temporal inicial antes de
            ingresar a la plataforma de evaluación 360°.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 border border-red-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="new-password" className="block text-sm font-medium text-slate-700 mb-1">
              Nueva Contraseña
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 8 caracteres, letras y números"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
            />
            <p className="mt-1 text-xs text-slate-500">
              Debe contener al menos 8 caracteres, con al menos una letra y un dígito.
            </p>
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Confirmar Contraseña
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Vuelve a escribir tu contraseña"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-lg bg-indigo-600 py-2.5 px-4 text-sm font-medium text-white shadow hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 transition-colors"
          >
            {isSubmitting ? 'Actualizando...' : 'Actualizar Contraseña'}
          </button>
        </form>
      </div>
    </div>
  );
}
