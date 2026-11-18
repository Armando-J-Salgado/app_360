import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import type { SupabaseClient, User, Session } from '@supabase/supabase-js';

vi.mock('./lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'token-123' } } }),
    },
  },
}));

vi.mock('./lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/api')>();
  return { ...actual, importParticipantsFile: vi.fn(), resetParticipantPassword: vi.fn() };
});

vi.mock('./lib/admin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./lib/admin')>();
  return {
    ...actual,
    listTeams: vi.fn().mockResolvedValue([]),
    listParticipants: vi.fn().mockResolvedValue([]),
  };
});

vi.mock('./lib/participant', () => ({
  getMyParticipant: vi.fn().mockResolvedValue({ id: 'p1', team_id: 't1', full_name: 'Yo' }),
  getMyTeammates: vi
    .fn()
    .mockResolvedValue([{ id: 'abc', full_name: 'Compañero Test', already_evaluated: false }]),
  submitEvaluation: vi.fn(),
}));

function createMockSupabase(initialUser: User | null = null) {
  let currentUser = initialUser;
  const listeners: Array<(event: string, session: Session | null) => void> = [];

  return {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: {
          session: currentUser
            ? ({ user: currentUser, access_token: 'fake-token' } as Session)
            : null,
        },
        error: null,
      }),
      onAuthStateChange: vi.fn((cb) => {
        listeners.push(cb);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                const idx = listeners.indexOf(cb);
                if (idx >= 0) listeners.splice(idx, 1);
              },
            },
          },
        };
      }),
      signInWithPassword: vi.fn().mockImplementation(async ({ email }) => {
        const role = email.startsWith('admin') ? 'admin' : 'participant';
        const mustChange = !email.startsWith('admin');
        const user: User = {
          id: 'u1',
          email,
          app_metadata: { role, must_change_password: mustChange },
          user_metadata: {},
          aud: 'authenticated',
          created_at: new Date().toISOString(),
        };
        currentUser = user;
        const session = { user, access_token: 'fake-token' } as Session;
        listeners.forEach((l) => l('SIGNED_IN', session));
        return { data: { user, session }, error: null };
      }),
      signOut: vi.fn().mockImplementation(async () => {
        currentUser = null;
        listeners.forEach((l) => l('SIGNED_OUT', null));
        return { error: null };
      }),
      refreshSession: vi
        .fn()
        .mockResolvedValue({ data: { user: currentUser, session: null }, error: null }),
    },
  } as unknown as SupabaseClient;
}

describe('App routing and auth integration', () => {
  it('usuario no autenticado es redirigido a /login', async () => {
    const mockSupabase = createMockSupabase(null);
    render(<App client={mockSupabase} initialEntries={['/']} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /iniciar sesión/i })).toBeInTheDocument();
    });
  });

  it('participante autenticado con must_change_password=false llega a /equipo', async () => {
    const participant: User = {
      id: 'p1',
      email: '20245138@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(participant);
    render(<App client={mockSupabase} initialEntries={['/equipo']} />);

    await waitFor(() => {
      expect(screen.getByText(/vista de equipo/i)).toBeInTheDocument();
    });
  });

  it('participante autenticado con must_change_password=true es redirigido a /cambiar-contrasena', async () => {
    const participant: User = {
      id: 'p1',
      email: '20245138@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: true },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(participant);
    render(<App client={mockSupabase} initialEntries={['/equipo']} />);

    await waitFor(() => {
      expect(screen.getByText(/cambio de contraseña/i)).toBeInTheDocument();
    });
  });

  it('admin autenticado llega a /admin', async () => {
    const admin: User = {
      id: 'a1',
      email: 'admin@eval360.invalid',
      app_metadata: { role: 'admin', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(admin);
    render(<App client={mockSupabase} initialEntries={['/admin']} />);

    await waitFor(() => {
      expect(screen.getByText(/panel de administración/i)).toBeInTheDocument();
    });
  });

  it('participante en /admin es redirigido a /equipo', async () => {
    const participant: User = {
      id: 'p1',
      email: '20245138@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(participant);
    render(<App client={mockSupabase} initialEntries={['/admin']} />);

    await waitFor(() => {
      expect(screen.getByText(/vista de equipo/i)).toBeInTheDocument();
      expect(screen.queryByText(/panel de administración/i)).not.toBeInTheDocument();
    });
  });

  it('admin autenticado en /admin/equipos ve la sección de equipos', async () => {
    const admin: User = {
      id: 'a1',
      email: 'admin@eval360.invalid',
      app_metadata: { role: 'admin', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(admin);
    render(<App client={mockSupabase} initialEntries={['/admin/equipos']} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^equipos$/i })).toBeInTheDocument();
    });
  });

  it('admin autenticado en /admin/importar ve la sección de importación', async () => {
    const admin: User = {
      id: 'a1',
      email: 'admin@eval360.invalid',
      app_metadata: { role: 'admin', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(admin);
    render(<App client={mockSupabase} initialEntries={['/admin/importar']} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /importar participantes/i })).toBeInTheDocument();
    });
  });

  it('admin autenticado en /admin/participantes ve la sección de participantes', async () => {
    const admin: User = {
      id: 'a1',
      email: 'admin@eval360.invalid',
      app_metadata: { role: 'admin', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(admin);
    render(<App client={mockSupabase} initialEntries={['/admin/participantes']} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /^participantes$/i })).toBeInTheDocument();
    });
  });

  it('participante en /admin/equipos es redirigido a /equipo', async () => {
    const participant: User = {
      id: 'p1',
      email: '20245138@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(participant);
    render(<App client={mockSupabase} initialEntries={['/admin/equipos']} />);

    await waitFor(() => {
      expect(screen.getByText(/vista de equipo/i)).toBeInTheDocument();
    });
  });

  it('participante en /evaluar/:id ve el formulario de evaluación', async () => {
    const participant: User = {
      id: 'p1',
      email: '20245138@eval360.invalid',
      app_metadata: { role: 'participant', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(participant);
    render(<App client={mockSupabase} initialEntries={['/evaluar/abc']} />);

    await waitFor(() => {
      expect(screen.getByText('Colaboración y trabajo en equipo')).toBeInTheDocument();
    });
  });

  it('admin en /evaluar/:id es redirigido a /admin', async () => {
    const admin: User = {
      id: 'a1',
      email: 'admin@eval360.invalid',
      app_metadata: { role: 'admin', must_change_password: false },
      user_metadata: {},
      aud: 'authenticated',
      created_at: new Date().toISOString(),
    };
    const mockSupabase = createMockSupabase(admin);
    render(<App client={mockSupabase} initialEntries={['/evaluar/abc']} />);

    await waitFor(() => {
      expect(screen.getByText(/panel de administración/i)).toBeInTheDocument();
      expect(screen.queryByText('Colaboración y trabajo en equipo')).not.toBeInTheDocument();
    });
  });
});
