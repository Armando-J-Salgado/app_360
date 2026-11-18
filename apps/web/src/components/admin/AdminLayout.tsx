import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';

const navItems = [
  { to: '/admin', label: 'Resumen', end: true },
  { to: '/admin/equipos', label: 'Equipos', end: false },
  { to: '/admin/participantes', label: 'Participantes', end: false },
  { to: '/admin/importar', label: 'Importar', end: false },
  { to: '/admin/resultados', label: 'Resultados', end: false },
];

/**
 * Shell del panel de administración: encabezado, navegación y contenido.
 * Responsive desde 360 px (la navegación se desplaza horizontalmente).
 */
export default function AdminLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-slate-800 sm:text-xl">
              Panel de Administración
            </h1>
            <p className="truncate text-xs text-slate-500 sm:text-sm">Sesión: {user?.email}</p>
          </div>
          <button
            onClick={() => void logout()}
            className="shrink-0 rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-300"
          >
            Cerrar Sesión
          </button>
        </div>
        <nav
          aria-label="Navegación de administración"
          className="mx-auto max-w-5xl overflow-x-auto px-2 pb-2 sm:px-6"
        >
          <ul className="flex items-center gap-1">
            {navItems.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-800'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
