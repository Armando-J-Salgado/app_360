import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthProvider';
import type { SupabaseClient, User, Session } from '@supabase/supabase-js';

function TestConsumer() {
  const { user, role, mustChangePassword, login, logout } = useAuth();
  return (
    <div>
      <div data-testid="user">{user ? user.email : 'anon'}</div>
      <div data-testid="role">{role ?? 'none'}</div>
      <div data-testid="must-change">{mustChangePassword ? 'yes' : 'no'}</div>
      <button onClick={() => login('20245138', 'Pass123!')}>Login Carnet</button>
      <button onClick={() => login('admin@eval360.invalid', 'AdminPass123!')}>Login Email</button>
      <button onClick={() => logout()}>Logout</button>
    </div>
  );
}

function createMockSupabase(initialUser?: User | null) {
  let currentUser = initialUser ?? null;
  const authStateListeners: Array<(event: string, session: Session | null) => void> = [];

  const mockClient = {
    auth: {
      getSession: vi.fn().mockResolvedValue({
        data: {
          session: currentUser
            ? ({ user: currentUser, access_token: 'fake-token' } as Session)
            : null,
        },
        error: null,
      }),
      onAuthStateChange: vi.fn((callback) => {
        authStateListeners.push(callback);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                const idx = authStateListeners.indexOf(callback);
                if (idx >= 0) authStateListeners.splice(idx, 1);
              },
            },
          },
        };
      }),
      signInWithPassword: vi.fn().mockImplementation(async ({ email, password }) => {
        if (password === 'wrong') {
          return { data: { user: null, session: null }, error: new Error('Invalid credentials') };
        }
        const user: User = {
          id: 'user-1',
          email,
          app_metadata: {
            role: email.startsWith('admin') ? 'admin' : 'participant',
            must_change_password: !email.startsWith('admin'),
          },
          user_metadata: {},
          aud: 'authenticated',
          created_at: new Date().toISOString(),
        };
        currentUser = user;
        const session = { user, access_token: 'valid-token' } as Session;
        authStateListeners.forEach((l) => l('SIGNED_IN', session));
        return { data: { user, session }, error: null };
      }),
      signOut: vi.fn().mockImplementation(async () => {
        currentUser = null;
        authStateListeners.forEach((l) => l('SIGNED_OUT', null));
        return { error: null };
      }),
      refreshSession: vi.fn().mockImplementation(async () => {
        if (!currentUser) return { data: { user: null, session: null }, error: null };
        currentUser = {
          ...currentUser,
          app_metadata: { ...currentUser.app_metadata, must_change_password: false },
        };
        const session = { user: currentUser, access_token: 'new-token' } as Session;
        authStateListeners.forEach((l) => l('TOKEN_REFRESHED', session));
        return { data: { user: currentUser, session }, error: null };
      }),
    },
  };

  return mockClient as unknown as SupabaseClient;
}

describe('AuthProvider', () => {
  it('convierte carnet sin @ a email sintético ({carnet}@eval360.invalid) al llamar a login', async () => {
    const mockSupabase = createMockSupabase();
    render(
      <AuthProvider client={mockSupabase}>
        <TestConsumer />
      </AuthProvider>
    );

    screen.getByText('Login Carnet').click();

    await waitFor(() => {
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: '20245138@eval360.invalid',
        password: 'Pass123!',
      });
      expect(screen.getByTestId('user')).toHaveTextContent('20245138@eval360.invalid');
      expect(screen.getByTestId('role')).toHaveTextContent('participant');
      expect(screen.getByTestId('must-change')).toHaveTextContent('yes');
    });
  });

  it('mantiene email intacto si el identificador contiene @', async () => {
    const mockSupabase = createMockSupabase();
    render(
      <AuthProvider client={mockSupabase}>
        <TestConsumer />
      </AuthProvider>
    );

    screen.getByText('Login Email').click();

    await waitFor(() => {
      expect(mockSupabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: 'admin@eval360.invalid',
        password: 'AdminPass123!',
      });
      expect(screen.getByTestId('user')).toHaveTextContent('admin@eval360.invalid');
      expect(screen.getByTestId('role')).toHaveTextContent('admin');
      expect(screen.getByTestId('must-change')).toHaveTextContent('no');
    });
  });

  it('logout desconecta la sesión y vuelve el estado a anon', async () => {
    const mockSupabase = createMockSupabase();
    render(
      <AuthProvider client={mockSupabase}>
        <TestConsumer />
      </AuthProvider>
    );

    screen.getByText('Login Carnet').click();
    await waitFor(() => expect(screen.getByTestId('user')).not.toHaveTextContent('anon'));

    screen.getByText('Logout').click();
    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('anon');
      expect(screen.getByTestId('role')).toHaveTextContent('none');
    });
  });

  it('logout limpia el estado local aunque signOut falle (sesión ya invalidada)', async () => {
    const mockSupabase = createMockSupabase();
    render(
      <AuthProvider client={mockSupabase}>
        <TestConsumer />
      </AuthProvider>
    );

    screen.getByText('Login Carnet').click();
    await waitFor(() => expect(screen.getByTestId('user')).not.toHaveTextContent('anon'));

    vi.mocked(mockSupabase.auth.signOut).mockRejectedValueOnce(new Error('session not found'));
    screen.getByText('Logout').click();

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('anon');
      expect(screen.getByTestId('role')).toHaveTextContent('none');
    });
  });
});
