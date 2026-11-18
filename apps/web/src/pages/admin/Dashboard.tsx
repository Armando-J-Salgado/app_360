import { useAuth } from '../../auth/AuthProvider';

export default function Dashboard() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <header className="mx-auto max-w-4xl flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Panel de Administración</h1>
          <p className="text-sm text-slate-500">Sesión de administrador: {user?.email}</p>
        </div>
        <button
          onClick={() => logout()}
          className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-300 transition-colors"
        >
          Cerrar Sesión
        </button>
      </header>
      <main className="mx-auto max-w-4xl bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
        <p className="text-slate-600">
          Bienvenido al módulo administrativo. Las opciones de importación, equipos y resultados se
          habilitarán en la Fase 6.
        </p>
      </main>
    </div>
  );
}
