import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { getMyTeammates } from '../../lib/participant';
import Teammates from './Teammates';

vi.mock('../../lib/participant', () => ({
  getMyTeammates: vi.fn(),
}));

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ user: { email: '20245138@eval360.invalid' }, logout: vi.fn() }),
}));

const TEAMMATES = [
  { id: 't1', full_name: 'Ana Pérez', already_evaluated: false },
  { id: 't2', full_name: 'Beto López', already_evaluated: true },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <Teammates />
    </MemoryRouter>
  );
}

describe('Teammates', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra el contador "X de N evaluaciones enviadas"', async () => {
    (getMyTeammates as Mock).mockResolvedValue(TEAMMATES);
    renderPage();

    expect(await screen.findByText('1 de 2 evaluaciones enviadas')).toBeInTheDocument();
  });

  it('muestra "Enviada ✓" y deshabilita a los compañeros ya evaluados', async () => {
    (getMyTeammates as Mock).mockResolvedValue(TEAMMATES);
    renderPage();

    expect(await screen.findByText('Enviada ✓')).toBeInTheDocument();
    expect(screen.getByText('Pendiente')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Evaluar a Beto López/ })).toBeDisabled();
  });

  it('ofrece un enlace "Evaluar" que navega a /evaluar/:id para los pendientes', async () => {
    (getMyTeammates as Mock).mockResolvedValue(TEAMMATES);
    renderPage();

    const link = await screen.findByRole('link', { name: /Evaluar a Ana Pérez/ });
    expect(link).toHaveAttribute('href', '/evaluar/t1');
  });

  it('muestra un mensaje de error si falla la carga de compañeros', async () => {
    (getMyTeammates as Mock).mockRejectedValue(new Error('No fue posible cargar los compañeros.'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No fue posible cargar los compañeros.'
    );
  });

  it('mantiene el botón de Cerrar Sesión', async () => {
    (getMyTeammates as Mock).mockResolvedValue(TEAMMATES);
    renderPage();

    expect(screen.getByRole('button', { name: /cerrar sesión/i })).toBeInTheDocument();
  });
});
